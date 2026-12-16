package com.itic.paris.platform.matching;

import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Mots du CV validé d'un étudiant (texte du PDF, assistant ou dépôt), pour le score de rapprochement. Gardés en mémoire
 * tant que le CV ne change pas ; jamais stockés en base ni renvoyés par l'API.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CvTextService {

    private static final int MAX_CACHE = 2000;

    private record Entry(Instant version, Set<String> words) {
    }

    /** Ce qu'il faut pour lire un CV hors de la transaction qui l'a chargé (préchargement en arrière-plan). */
    private record Ref(UUID id, String filePath, Instant version) {
    }

    private final ICloudStorage cloudStorage;
    private final Map<UUID, Entry> cache = new ConcurrentHashMap<>();
    /** Lot 15.8 : CV en cours de lecture en arrière-plan (jamais deux fois le même). */
    private final Set<UUID> loading = ConcurrentHashMap.newKeySet();
    private final ExecutorService loader = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "cv-text-loader");
        t.setDaemon(true);
        return t;
    });

    public Set<String> words(CV cv) {
        if (cv == null || cv.getFilePath() == null) {
            return Set.of();
        }
        Ref ref = ref(cv);
        Entry cached = cache.get(ref.id());
        if (cached != null && Objects.equals(cached.version(), ref.version())) {
            return cached.words();
        }
        return load(ref);
    }

    /**
     * Lot 15.8 (recherche « Je cherche… ») : mots du CV seulement s'ils sont déjà en mémoire pour cette version du CV.
     * La recherche ne télécharge jamais un PDF pendant que l'entreprise attend : elle appelle {@link #warm} pour les
     * CV manquants, qui seront cherchés dès la recherche suivante.
     */
    public Optional<Set<String>> cachedWords(CV cv) {
        if (cv == null || cv.getFilePath() == null) {
            return Optional.of(Set.of());
        }
        Ref ref = ref(cv);
        Entry cached = cache.get(ref.id());
        return cached != null && Objects.equals(cached.version(), ref.version()) ? Optional.of(cached.words()) : Optional.empty();
    }

    /** Lit en arrière-plan les CV qui ne sont pas encore en mémoire (un seul fil, sans bloquer l'appelant). */
    public void warm(Collection<CV> cvs) {
        for (CV cv : cvs) {
            if (cv == null || cv.getFilePath() == null || cachedWords(cv).isPresent()) {
                continue;
            }
            Ref ref = ref(cv);
            if (loading.add(ref.id())) {
                loader.submit(() -> {
                    try {
                        load(ref);
                    } finally {
                        loading.remove(ref.id());
                    }
                });
            }
        }
    }

    private static Ref ref(CV cv) {
        return new Ref(cv.getId(), cv.getFilePath(), Objects.requireNonNullElse(cv.getUpdatedAt(), cv.getUploadedAt()));
    }

    private Set<String> load(Ref ref) {
        Set<String> words = new HashSet<>();
        try (InputStream in = cloudStorage.downloadFile(ref.filePath());
             PDDocument document = Loader.loadPDF(in.readAllBytes())) {
            words.addAll(OfferMatchingService.words(new PDFTextStripper().getText(document)));
        } catch (Exception e) {
            log.debug("CV {} illisible pour le rapprochement : {}", ref.id(), e.getMessage());
        }
        if (cache.size() >= MAX_CACHE) {
            cache.clear();
        }
        cache.put(ref.id(), new Entry(ref.version(), words));
        return words;
    }
}
