package com.itic.paris.platform.company.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lot 15.2 : autocomplétion du nom de l'entreprise (SIRET, effectif, code NAF, IDCC). Appel côté serveur, avec un cache
 * de 24 h et une limite par adresse IP. L'API ne répond pas ou ne trouve rien : liste vide, la saisie reste manuelle.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CompanyLookupService {

    public record CompanyMatch(String name, String siret, String city, String headcount, String nafCode, String idcc) {
    }

    /** Tranches d'effectif salarié de l'INSEE (codes de l'API). */
    static final Map<String, String> HEADCOUNT = Map.ofEntries(
            Map.entry("NN", "Pas de salarié"), Map.entry("00", "0 salarié"), Map.entry("01", "1 ou 2 salariés"),
            Map.entry("02", "3 à 5 salariés"), Map.entry("03", "6 à 9 salariés"), Map.entry("11", "10 à 19 salariés"),
            Map.entry("12", "20 à 49 salariés"), Map.entry("21", "50 à 99 salariés"), Map.entry("22", "100 à 199 salariés"),
            Map.entry("31", "200 à 249 salariés"), Map.entry("32", "250 à 499 salariés"), Map.entry("41", "500 à 999 salariés"),
            Map.entry("42", "1 000 à 1 999 salariés"), Map.entry("51", "2 000 à 4 999 salariés"),
            Map.entry("52", "5 000 à 9 999 salariés"), Map.entry("53", "10 000 salariés et plus"));

    static final Duration CACHE_TTL = Duration.ofHours(24);
    /** API en panne : plus aucun appel pendant une minute (chaque frappe ne bloque pas un fil du serveur 3 s). */
    static final Duration FAILURE_PAUSE = Duration.ofMinutes(1);
    private static final int CACHE_MAX = 500;

    private record Cached(List<CompanyMatch> matches, Instant expiresAt) {
    }

    private final CompanyLookupClient client;
    private final FixedWindowRateLimiter rateLimiter;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();
    private volatile Instant pausedUntil = Instant.EPOCH;

    @Value("${app.company-space.lookup.rate-limit.per-ip:60}")
    private int lookupsPerIp;

    public List<CompanyMatch> search(String query, String clientIp) {
        String q = query == null ? "" : query.trim().replaceAll("\\s+", " ");
        if (q.length() < 3 || q.length() > 100) {
            return List.of();
        }
        if (!rateLimiter.tryAcquire("company-space-lookup:ip:" + clientIp, lookupsPerIp, Duration.ofMinutes(15))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String key = q.toLowerCase(Locale.ROOT);
        Instant now = Instant.now();
        Cached cached = cache.get(key);
        if (cached != null && cached.expiresAt().isAfter(now)) {
            return cached.matches();
        }
        if (now.isBefore(pausedUntil)) {
            return List.of();
        }
        List<CompanyMatch> matches;
        try {
            matches = map(client.search(q));
        } catch (RuntimeException e) {
            // API absente, lente ou réponse inattendue : saisie manuelle, nouvel essai dans une minute.
            pausedUntil = now.plus(FAILURE_PAUSE);
            log.info("Recherche d'entreprises indisponible : {}", e.getClass().getSimpleName());
            return List.of();
        }
        if (cache.size() >= CACHE_MAX) {
            cache.entrySet().removeIf(e -> !e.getValue().expiresAt().isAfter(now));
            if (cache.size() >= CACHE_MAX) {
                cache.clear();
            }
        }
        cache.put(key, new Cached(matches, now.plus(CACHE_TTL)));
        return matches;
    }

    static List<CompanyMatch> map(JsonNode body) {
        List<CompanyMatch> result = new ArrayList<>();
        if (body == null || !body.path("results").isArray()) {
            return result;
        }
        for (JsonNode r : body.path("results")) {
            JsonNode siege = r.path("siege");
            String name = text(r, "nom_complet");
            if (name == null) {
                name = text(r, "nom_raison_sociale");
            }
            if (name == null) {
                continue;
            }
            String tranche = text(r, "tranche_effectif_salarie");
            Set<String> idcc = new LinkedHashSet<>();
            r.path("complements").path("liste_idcc").forEach(n -> idcc.add(n.asText()));
            siege.path("liste_idcc").forEach(n -> idcc.add(n.asText()));
            String idccText = String.join(", ", idcc);
            result.add(new CompanyMatch(
                    cut(name, 150),
                    digits(text(siege, "siret"), 14),
                    cut(text(siege, "libelle_commune"), 80),
                    tranche == null ? null : HEADCOUNT.get(tranche),
                    cut(text(r, "activite_principale"), 10),
                    idccText.isEmpty() ? null : cut(idccText, 60)));
        }
        return result;
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        return v.isMissingNode() || v.isNull() || v.asText().isBlank() ? null : v.asText().trim();
    }

    private static String cut(String value, int max) {
        return value == null ? null : value.length() > max ? value.substring(0, max) : value;
    }

    private static String digits(String value, int length) {
        return value != null && value.matches("\\d{" + length + "}") ? value : null;
    }
}
