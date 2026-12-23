package com.itic.paris.platform.company.service;

import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.model.Promotion;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.repository.PromotionRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceProfileView;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.model.ProgramPublicNames;
import com.itic.paris.platform.company.repository.CompanySpaceCandidateRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CvDraft;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.repository.CvDraftRepository;
import com.itic.paris.platform.cv.repository.CvPhotoRepository;
import com.itic.paris.platform.cv.model.CvPhotoFormat;
import com.itic.paris.platform.cv.service.CvPhotoService;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.geo.DepartmentNames;
import com.itic.paris.platform.geo.PostalCodes;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Espace entreprise, côté public : annuaire (niveau → domaine → formation, nombre de CV), page d'une formation
 * (cartes des étudiants), PDF par lien signé de courte durée, demandes des entreprises.
 * Tout est recalculé à chaque requête (règle {@code CompanySpaceRepositories.ELIGIBLE}) : un CV supprimé, un contrat
 * déclaré, un compte désactivé ou le choix « ne pas apparaître » retirent l'étudiant immédiatement.
 */
@Service
@RequiredArgsConstructor
public class CompanySpaceService {

    public static final Duration CV_LINK_VALIDITY = Duration.ofMinutes(15);
    /** Lot 15.2 : longueur maximale d'une compétence clé affichée sur une carte. */
    public static final int KEY_SKILL_MAX = 40;
    /** L'envoi au conseiller enregistre le brouillon juste après avoir noté sa date d'envoi. */
    private static final java.time.Duration SUBMIT_SAVE_MARGIN = java.time.Duration.ofMinutes(1);
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern NON_WORD = Pattern.compile("[^a-z0-9]+");

    public record LevelGroup(String level, List<DomainGroup> domains) {
    }

    public record DomainGroup(String domain, List<ProgramSummary> programs) {
    }

    public record ProgramSummary(String slug, String label, String displayName, long cvCount) {
    }

    /** companyRetentionMonths (lot 15.4) : durée annoncée dans la mention d'information du formulaire d'accès. */
    public record Texts(String homeTitle, String homeIntro, String contactTitle, String contactText,
                        String address, String phone, String warningText, int companyRetentionMonths,
                        String offerReviewDelay) {
    }

    /** levelColors (lot 15.1) : couleur de chaque niveau (BTS, BACHELOR, MASTERE), réglable dans le back-office. */
    public record Directory(Texts texts, List<LevelGroup> levels, Map<String, String> levelColors) {
    }

    /**
     * Lot 15.2 : carte anonymisée, montrée à tous sans identification. Jamais de nom, de CV, de portfolio ni de contact :
     * initiales, formation, rythme, date de début possible, zone (département, jamais la ville), 3 compétences clés.
     */
    /** skillsDeclared (lot 15.4) : compétences saisies par l'étudiant (carte : « déclarées par l'étudiant »). */
    /** name (lot 15.8, point 4) : « Inès B. » — prénom et initiale du nom ; initials : « IB » (pastille). */
    /** hasGithub, hasPortfolio (lot 15.9) : indicateurs seulement — les liens restent réservés aux entreprises avec accès. */
    /**
     * hasPhoto (corrections du 22/12) : l'étudiant a choisi d'afficher sa photo sur son CV et en a une. L'image passe
     * par {@link #candidatePhoto} : réduite à quelques pixels (floue) tant que l'entreprise n'a proposé aucune offre.
     */
    public record Candidate(UUID id, String name, String initials, String formation, String rhythm, String availability,
                            String zone, List<String> skills, boolean skillsDeclared, boolean hasGithub,
                            boolean hasPortfolio, boolean hasPhoto) {
    }

    /** Image JPEG d'une carte : nette (entreprise qui a proposé une offre) ou réduite à quelques pixels. */
    public record CandidatePhoto(byte[] jpeg, boolean sharp) {
    }

    /**
     * Lot 15.2 : profil complet, seulement pour une entreprise qui a un accès valable (consultation enregistrée).
     * portfolioUrl (lot 14) : null si l'étudiant n'en a pas donné ; cvToken : lien signé de 15 minutes vers le PDF.
     */
    /** githubUrl, portfolioFile (lot 15.9) : GitHub et portfolio en PDF du talent. */
    public record FullProfile(UUID id, String firstName, String lastName, String formation, String promotion,
                              String rhythm, String availability, String zone, List<String> skills,
                              boolean skillsDeclared, String cvToken, String portfolioUrl, Instant linkExpiresAt,
                              String githubUrl, boolean portfolioFile) {
    }

    public record ProgramPage(Texts texts, String slug, String level, String domain, String label, String displayName,
                              String intro, List<Candidate> candidates) {
    }

    public record CvFile(InputStream content, String fileName) {
    }

    /** website : champ piège ; formElapsedMs : durée de saisie mesurée par le site (moins de 3 s = robot). */
    public record RequestForm(String slug, UUID candidateId, String company, String contactName, String email,
                              String phone, String message, String website, Long formElapsedMs) {
    }

    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceProgramRepository programRepository;
    private final CompanySpaceCandidateRepository candidateRepository;
    private final CompanySpaceRequestRepository requestRepository;
    private final CompanySpaceStatsService statsService;
    private final PromotionRepository promotionRepository;
    private final ICloudStorage cloudStorage;
    private final FixedWindowRateLimiter rateLimiter;
    private final NotificationEmailService notificationEmailService;
    private final CompanyAccessService accessService;
    private final CvDraftRepository cvDraftRepository;
    private final com.itic.paris.platform.matching.CvTextService cvTextService;
    private final com.itic.paris.platform.portfolio.StudentLinksService linksService;
    private final CvPhotoRepository cvPhotoRepository;
    private final CvPhotoService cvPhotoService;
    private final CompanySpaceOfferRepository offerRepository;

    @Value("${app.company-space.search-warmup.enabled:true}")
    private boolean searchWarmup;

    @Value("${security.jwt.token.secret-key}")
    private String secret;

    @Value("${app.company-space.request-rate-limit.per-ip:5}")
    private int requestsPerIp;

    @Value("${app.company-space.request-rate-limit.global:100}")
    private int requestsGlobal;

    @Value("${app.company-space.read-rate-limit.per-ip:300}")
    private int readsPerIp;

    // ─── Lecture publique ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Directory directory(String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        limitReads(clientIp);
        List<CompanySpaceProgram> programs = programRepository.findAllByOrderBySortOrderAscLabelAsc().stream()
                .filter(CompanySpaceProgram::isVisible).toList();
        Map<UUID, Long> counts = countByProgram(programs);
        // Lot 15.1 : une formation sans CV visible sort de l'annuaire, recalculé à chaque lecture (elle revient dès qu'un CV
        // apparaît) ; un domaine ou un niveau vide disparaît avec elle. L'œil du back-office (visible) reste prioritaire.
        if (settings.isHideEmptyPrograms()) {
            programs = programs.stream().filter(p -> counts.getOrDefault(p.getId(), 0L) > 0).toList();
        }
        Map<CompanySpaceProgram.Level, Map<String, List<ProgramSummary>>> grouped = new LinkedHashMap<>();
        for (CompanySpaceProgram.Level level : CompanySpaceProgram.Level.values()) {
            grouped.put(level, new LinkedHashMap<>());
        }
        for (CompanySpaceProgram p : programs) {
            grouped.get(p.getLevel()).computeIfAbsent(p.getDomain(), d -> new ArrayList<>())
                    .add(new ProgramSummary(p.getSlug(), p.getLabel(), p.displayName(), counts.getOrDefault(p.getId(), 0L)));
        }
        List<LevelGroup> levels = grouped.entrySet().stream()
                .filter(e -> !e.getValue().isEmpty())
                .map(e -> new LevelGroup(e.getKey().name(), e.getValue().entrySet().stream()
                        .map(d -> new DomainGroup(d.getKey(), d.getValue())).toList()))
                .toList();
        return new Directory(texts(settings), levels, levelColors(settings));
    }

    public static Map<String, String> levelColors(CompanySpaceSettings settings) {
        Map<String, String> colors = new LinkedHashMap<>();
        colors.put(CompanySpaceProgram.Level.BTS.name(), settings.getLevelColorBts());
        colors.put(CompanySpaceProgram.Level.BACHELOR.name(), settings.getLevelColorBachelor());
        colors.put(CompanySpaceProgram.Level.MASTERE.name(), settings.getLevelColorMastere());
        return colors;
    }

    @Transactional(readOnly = true)
    public ProgramPage programPage(String slug, String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        limitReads(clientIp);
        CompanySpaceProgram program = programRepository.findBySlug(slug)
                .filter(CompanySpaceProgram::isVisible)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        count(() -> statsService.recordPageView(program.getId()));
        return buildPage(program, settings);
    }

    /** Même page, pour l'aperçu du back-office (formation masquée comprise, aucune statistique comptée). */
    @Transactional(readOnly = true)
    public ProgramPage preview(UUID programId) {
        CompanySpaceProgram program = programRepository.findById(programId)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        return buildPage(program, settingsService.getOrCreate());
    }

    private ProgramPage buildPage(CompanySpaceProgram program, CompanySpaceSettings settings) {
        List<CV> cvs = eligibleCvs(program);
        Map<UUID, CvDraft> drafts = drafts(cvs);
        Set<UUID> photoOwners = photoOwners(cvs);
        List<Candidate> candidates = cvs.stream().map(cv -> {
            Student s = cv.getStudent();
            KeySkills skills = keySkills(cv, drafts.get(s.getId()));
            return new Candidate(s.getId(), cardName(s), initials(s), program.displayName(), program.getRhythm(),
                    program.getAvailability(), zone(s), skills.skills(), skills.declared(), hasGithub(s), hasPortfolio(s),
                    showsPhoto(cv, drafts.get(s.getId()), photoOwners));
        }).toList();
        String intro = settings.getPromotionIntro().replace("{formation}", program.levelAndName());
        return new ProgramPage(texts(settings), program.getSlug(), program.getLevel().name(), program.getDomain(),
                program.getLabel(), program.displayName(), intro, candidates);
    }

    // ─── Lot 15.6 → 15.8 : « Je cherche… » sur tout l'annuaire ───────────────────────────

    /** Un groupe de résultats : la formation et ses cartes (mêmes règles que la page de la formation). */
    public record SearchGroup(String slug, String displayName, String level, List<Candidate> candidates) {
    }

    /** Lot 15.8 : formation proposée quand rien ne correspond (domaine le plus proche de la saisie). */
    public record SearchSuggestion(String slug, String displayName, String level, String domain, long cvCount) {
    }

    public record SearchResults(String query, long total, List<SearchGroup> groups, List<SearchSuggestion> suggestions) {
    }

    /** Cartes renvoyées au plus (toutes formations confondues) : « alternance » doit pouvoir tout renvoyer. */
    private static final int SEARCH_MAX_CARDS = 400;

    /** Une carte trouvée et son score (plus de mots de la saisie = plus haut). */
    private record Hit(Candidate card, int score) {
    }

    /**
     * Recherche sur tout l'annuaire, sans identification. Lot 15.8 (corrections du 16/12, point 1) : la saisie est
     * découpée en mots (mots vides ignorés) ; un profil remonte dès qu'un mot correspond, ceux qui en contiennent le plus
     * passent en premier. On cherche dans le nom complet et l'abréviation de la formation, le niveau (BTS, Bac+2…), le
     * domaine, les compétences, le texte du CV validé, le département et la ville, avec variantes et synonymes
     * ({@link CandidateSearch}). Les cartes restent celles des pages des formations : la recherche dans le CV ne dévoile
     * rien de plus (ni extrait, ni nom de famille). Seules les formations visibles et leurs candidats affichables (§29)
     * répondent. Le texte des CV vient de la mémoire ({@link CvTextService}) : un CV pas encore lu est lu en arrière-plan,
     * la recherche n'attend jamais un téléchargement.
     */
    @Transactional(readOnly = true)
    public SearchResults search(String query, String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        limitReads(clientIp);
        if (!rateLimiter.tryAcquire("company-space-search:ip:" + clientIp, 60, Duration.ofMinutes(15))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String cleaned = query == null ? "" : query.trim();
        if (cleaned.length() > 120) {
            cleaned = cleaned.substring(0, 120);
        }
        CandidateSearch.Query parsed = CandidateSearch.parse(cleaned, settings.getSearchSynonyms());
        if (parsed.isEmpty()) {
            return new SearchResults(cleaned, 0, List.of(), List.of());
        }
        record Group(CompanySpaceProgram program, List<Hit> hits) {
            int best() {
                return hits.stream().mapToInt(Hit::score).max().orElse(0);
            }
        }
        List<Group> found = new ArrayList<>();
        List<CompanySpaceProgram> visible = programRepository.findAllByOrderBySortOrderAscLabelAsc().stream()
                .filter(CompanySpaceProgram::isVisible).sorted(order()).toList();
        List<CV> notYetRead = new ArrayList<>();
        Map<UUID, Integer> cvCounts = new HashMap<>();
        for (CompanySpaceProgram program : visible) {
            List<CV> cvs = eligibleCvs(program);
            cvCounts.put(program.getId(), cvs.size());
            Map<UUID, CvDraft> drafts = drafts(cvs);
            Set<UUID> photoOwners = photoOwners(cvs);
            List<String> programTexts = programTexts(program);
            List<Hit> hits = new ArrayList<>();
            for (CV cv : cvs) {
                Student s = cv.getStudent();
                KeySkills skills = keySkills(cv, drafts.get(s.getId()));
                Candidate card = new Candidate(s.getId(), cardName(s), initials(s), program.displayName(), program.getRhythm(),
                        program.getAvailability(), zone(s), skills.skills(), skills.declared(), hasGithub(s), hasPortfolio(s),
                        showsPhoto(cv, drafts.get(s.getId()), photoOwners));
                List<String> cardTexts = new ArrayList<>(programTexts);
                cardTexts.add(card.rhythm() == null ? "" : card.rhythm());
                cardTexts.add(card.availability() == null ? "" : card.availability());
                cardTexts.add(card.zone() == null ? "" : card.zone());
                cardTexts.addAll(card.skills());
                List<String> other = new ArrayList<>();
                other.add(s.getCity() == null ? "" : s.getCity());
                other.add(s.getDepartment() == null ? "" : s.getDepartment());
                other.add(s.getPostalCode() == null ? "" : s.getPostalCode());
                other.addAll(splitSkills(s.getKeySkills()));
                Optional<Set<String>> cvWords = cvTextService.cachedWords(cv);
                if (cvWords.isPresent()) {
                    other.addAll(cvWords.get());
                } else {
                    notYetRead.add(cv);
                }
                int score = CandidateSearch.score(parsed, new CandidateSearch.Document(cardTexts, other));
                if (score > 0) {
                    hits.add(new Hit(card, score));
                }
            }
            if (!hits.isEmpty()) {
                hits.sort(Comparator.comparingInt(Hit::score).reversed());
                found.add(new Group(program, hits));
            }
        }
        if (!notYetRead.isEmpty()) {
            cvTextService.warm(notYetRead);
        }
        // Les formations qui ont les meilleures cartes d'abord ; à égalité, l'ordre de l'annuaire.
        List<Group> ordered = new ArrayList<>(found);
        ordered.sort(Comparator.comparingInt(Group::best).reversed());
        List<SearchGroup> groups = new ArrayList<>();
        long total = 0;
        for (Group g : ordered) {
            if (total >= SEARCH_MAX_CARDS) {
                break;
            }
            List<Candidate> cards = g.hits().stream().limit(SEARCH_MAX_CARDS - total).map(Hit::card).toList();
            total += cards.size();
            groups.add(new SearchGroup(g.program().getSlug(), g.program().displayName(), g.program().getLevel().name(), cards));
        }
        List<SearchSuggestion> suggestions = total > 0 ? List.of() : suggestions(parsed, visible, cvCounts);
        return new SearchResults(cleaned, total, groups, suggestions);
    }

    /** Ce qui décrit la formation sur la carte : nom complet, abréviation, niveau, domaine (et le mot « alternance »). */
    private static List<String> programTexts(CompanySpaceProgram program) {
        return List.of(program.displayName(), program.shortName(), program.getLabel(),
                ProgramPublicNames.levelName(program.getLevel()), program.getLevel().name(), program.getDomain(),
                "alternance alternant");
    }

    /**
     * Aucun profil : les formations (avec des CV) du domaine le plus proche de la saisie, pour ne jamais finir sur une
     * page vide. Domaine le plus proche = celui de la formation dont le nom ou le domaine contient le plus de mots.
     */
    private static List<SearchSuggestion> suggestions(CandidateSearch.Query query, List<CompanySpaceProgram> programs,
                                                      Map<UUID, Integer> cvCounts) {
        String bestDomain = null;
        int best = 0;
        for (CompanySpaceProgram p : programs) {
            if (cvCounts.getOrDefault(p.getId(), 0) == 0) {
                continue;
            }
            int score = CandidateSearch.score(query, new CandidateSearch.Document(programTexts(p).subList(0, 6), List.of()));
            if (score > best) {
                best = score;
                bestDomain = p.getDomain();
            }
        }
        if (bestDomain == null) {
            return List.of();
        }
        String domain = bestDomain;
        return programs.stream().filter(p -> domain.equals(p.getDomain()) && cvCounts.getOrDefault(p.getId(), 0) > 0)
                .map(p -> new SearchSuggestion(p.getSlug(), p.displayName(), p.getLevel().name(), p.getDomain(),
                        cvCounts.getOrDefault(p.getId(), 0)))
                .toList();
    }

    /**
     * Préchargement du texte des CV affichables (au démarrage puis toutes les 30 minutes) : la recherche dans les CV
     * est prête avant la première recherche d'une entreprise.
     */
    @org.springframework.scheduling.annotation.Scheduled(
            initialDelayString = "${app.company-space.search-warmup.initial-delay-ms:60000}",
            fixedDelayString = "${app.company-space.search-warmup.delay-ms:1800000}")
    @Transactional(readOnly = true)
    public void warmSearch() {
        if (!searchWarmup) {
            return;
        }
        List<CV> all = new ArrayList<>();
        for (CompanySpaceProgram program : programRepository.findAllByOrderBySortOrderAscLabelAsc()) {
            if (program.isVisible()) {
                all.addAll(eligibleCvs(program));
            }
        }
        cvTextService.warm(all);
    }

    /**
     * Lot 15.2 : profil complet d'un étudiant de cette formation, pour une entreprise qui a un accès valable (sinon 403).
     * L'étudiant doit être affichable en ce moment dans cette formation (sinon 404). La consultation est enregistrée.
     */
    @Transactional
    public FullProfile fullProfile(String slug, UUID studentId, String key, String clientIp, String accessToken) {
        settingsService.requireAccess(key);
        limitReads(clientIp);
        CompanySpaceCompany company = accessService.require(accessToken);
        CompanySpaceProgram program = programRepository.findBySlug(slug)
                .filter(CompanySpaceProgram::isVisible)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        CV cv = eligibleCvs(program).stream().filter(c -> c.getStudent().getId().equals(studentId)).findFirst()
                .orElseThrow(CompanySpaceSettingsService::notFound);
        Student s = cv.getStudent();
        accessService.recordView(company, s, CompanySpaceProfileView.Kind.PROFILE);
        Instant expiresAt = Instant.now().plus(CV_LINK_VALIDITY);
        CvDraft draft = cvDraftRepository.findByStudentId(s.getId()).orElse(null);
        KeySkills skills = keySkills(cv, draft);
        return new FullProfile(s.getId(), s.getFirstName(), s.getLastName(), program.displayName(),
                s.getPromotion() != null ? s.getPromotion().getName() : null, program.getRhythm(), program.getAvailability(),
                zone(s), skills.skills(), skills.declared(), cvToken(s.getId(), cv.getId(), program.getId(), expiresAt),
                safePortfolio(s.getPortfolioUrl()), expiresAt, safePortfolio(s.getGithubUrl()), s.getPortfolioFilePath() != null);
    }

    /**
     * Le PDF d'un lien signé : accès entreprise valable (lot 15.2, sinon 403), jeton valide, non expiré, et étudiant
     * toujours affichable avec ce même CV. L'ouverture est enregistrée.
     */
    @Transactional
    public CvFile openCv(String token, String key, String clientIp, String accessToken) {
        settingsService.requireAccess(key);
        limitReads(clientIp);
        CompanySpaceCompany company = accessService.require(accessToken);
        String[] fields = verify(token);
        UUID studentId = UUID.fromString(fields[0]);
        UUID cvId = UUID.fromString(fields[1]);
        UUID programId = UUID.fromString(fields[2]);
        CV cv = candidateRepository.findEligibleCv(studentId, contractRule())
                .filter(c -> c.getId().equals(cvId))
                .orElseThrow(CompanySpaceSettingsService::notFound);
        count(() -> statsService.recordCvView(programId));
        accessService.recordView(company, cv.getStudent(), CompanySpaceProfileView.Kind.CV);
        try {
            Student s = cv.getStudent();
            return new CvFile(cloudStorage.downloadFile(cv.getFilePath()), fileName(s));
        } catch (IOException e) {
            throw CompanySpaceSettingsService.notFound();
        }
    }

    // ─── Demandes des entreprises ─────────────────────────────────────────────────────

    /** Enregistre la demande, prévient l'adresse configurée. Champ piège rempli : ignorée sans erreur (robot). */
    @Transactional
    public void submitRequest(RequestForm form, String key, String clientIp, String accessToken) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        // Corrections du 12/12 : pour une entreprise avec un accès valable, le formulaire arrive prérempli
        // (entreprise, contact, message) : l'envoyer en moins de 3 s est un geste humain normal. Le critère de
        // durée ne vaut donc que pour les envois anonymes ; le champ piège, lui, s'applique toujours.
        Optional<CompanySpaceCompany> current = accessService.current(accessToken);
        if (RobotTrap.isRobot(form.website(), current.isPresent() ? null : form.formElapsedMs(),
                "formulaire « Ce profil m'intéresse »")) {
            return;
        }
        if (!rateLimiter.tryAcquire("company-space-request:ip:" + clientIp, requestsPerIp, Duration.ofHours(1))
                || !rateLimiter.tryAcquire("company-space-request:global", requestsGlobal, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String company = required(form.company(), 150);
        String contactName = required(form.contactName(), 150);
        String email = required(form.email(), 254).toLowerCase(Locale.ROOT);
        String message = required(form.message(), 2000);
        String phone = optional(form.phone(), 30);
        if (!EMAIL.matcher(email).matches()) {
            throw invalidRequest();
        }
        CompanySpaceProgram program = form.slug() == null || form.slug().isBlank() ? null
                : programRepository.findBySlug(form.slug()).filter(CompanySpaceProgram::isVisible).orElse(null);
        Student student = form.candidateId() == null ? null
                : candidateRepository.findEligibleCv(form.candidateId(), contractRule()).map(CV::getStudent).orElse(null);

        CompanySpaceRequest r = new CompanySpaceRequest();
        r.setProgram(program);
        r.setStudent(student);
        r.setCompany(company);
        r.setContactName(contactName);
        r.setEmail(email);
        r.setPhone(phone);
        r.setMessage(message);
        r.setCreatedAt(Instant.now());
        // Lot 15.2 : demande rattachée à la fiche de l'entreprise quand elle a un accès valable.
        current.ifPresent(r::setCompanyAccount);
        requestRepository.save(r);

        if (settings.getNotificationEmail() != null && !settings.getNotificationEmail().isBlank()) {
            notificationEmailService.sendCompanySpaceRequest(settings.getNotificationEmail(), company, contactName, email,
                    phone, message, student != null ? student.getFirstName() + " " + student.getLastName() : null,
                    program != null ? program.fullName() : null);
        }
    }

    // ─── Rattachement des promotions ──────────────────────────────────────────────────

    /** Promotions d'une formation : celles choisies à la main, sinon celles dont le nom contient les mots-clés. */
    public Set<UUID> resolvePromotionIds(CompanySpaceProgram program, List<Promotion> allPromotions) {
        if (!program.getPromotions().isEmpty()) {
            return program.getPromotions().stream().map(Promotion::getId).collect(Collectors.toSet());
        }
        return allPromotions.stream().filter(p -> matches(program.getMatchKeywords(), p.getName()))
                .map(Promotion::getId).collect(Collectors.toSet());
    }

    /** « bts sio|bts informatique » : au moins une alternative dont tous les mots sont des mots du nom. */
    static boolean matches(String keywords, String promotionName) {
        if (keywords == null || keywords.isBlank() || promotionName == null) {
            return false;
        }
        Set<String> words = new HashSet<>(Arrays.asList(NON_WORD.split(normalize(promotionName))));
        for (String alternative : keywords.split("\\|")) {
            List<String> required = Arrays.stream(NON_WORD.split(normalize(alternative))).filter(w -> !w.isEmpty()).toList();
            if (!required.isEmpty() && words.containsAll(required)) {
                return true;
            }
        }
        return false;
    }

    static String normalize(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    /** Nombre de CV affichés par formation (une requête groupée pour tout l'annuaire). */
    public Map<UUID, Long> countByProgram(List<CompanySpaceProgram> programs) {
        List<Promotion> allPromotions = promotionRepository.findAll();
        Map<UUID, Map<Integer, Long>> byPromotion = new HashMap<>();
        for (Object[] row : candidateRepository.countEligibleByPromotionAndYear(contractRule())) {
            byPromotion.computeIfAbsent((UUID) row[0], k -> new HashMap<>())
                    .merge(row[1] == null ? -1 : (Integer) row[1], (Long) row[2], Long::sum);
        }
        Map<UUID, Long> result = new HashMap<>();
        for (CompanySpaceProgram p : programs) {
            long total = 0;
            for (UUID promotionId : resolvePromotionIds(p, allPromotions)) {
                Map<Integer, Long> years = byPromotion.getOrDefault(promotionId, Map.of());
                total += p.getStudyYear() == null
                        ? years.values().stream().mapToLong(Long::longValue).sum()
                        : years.getOrDefault(p.getStudyYear(), 0L);
            }
            result.put(p.getId(), total);
        }
        return result;
    }

    /**
     * Lot 15.3 : étudiant affichable en ce moment dans cette formation (formation visible, CV validé, accord, compte actif,
     * pas de contrat en cours), pour « Proposer une offre à ce candidat ».
     */
    @Transactional(readOnly = true)
    public Optional<Student> visibleCandidate(CompanySpaceProgram program, UUID studentId) {
        if (program == null || !program.isVisible() || studentId == null) {
            return Optional.empty();
        }
        return eligibleCvs(program).stream().map(CV::getStudent).filter(st -> st.getId().equals(studentId)).findFirst();
    }

    private List<CV> eligibleCvs(CompanySpaceProgram program) {
        Set<UUID> ids = resolvePromotionIds(program, promotionRepository.findAll());
        if (ids.isEmpty()) {
            return List.of();
        }
        return candidateRepository.findEligibleCvs(ids, program.getStudyYear() == null,
                program.getStudyYear() == null ? 0 : program.getStudyYear(), contractRule());
    }

    /** Lot 15.4 : critère de contrat des candidats visibles, réglé dans le back-office. */
    private String contractRule() {
        return settingsService.getOrCreate().contractRule().name();
    }

    // ─── Liens signés des PDF ─────────────────────────────────────────────────────────

    /** Lien signé d'un CV (public pour les tests : jeton expiré). */
    public String cvToken(UUID studentId, UUID cvId, UUID programId, Instant expiresAt) {
        String payload = studentId + ":" + cvId + ":" + programId + ":" + expiresAt.getEpochSecond();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(payload.getBytes(StandardCharsets.UTF_8)) + "." + sign(payload);
    }

    private String[] verify(String token) {
        String[] parts = token == null ? new String[0] : token.split("\\.");
        if (parts.length != 2) {
            throw CompanySpaceSettingsService.notFound();
        }
        String payload;
        try {
            payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw CompanySpaceSettingsService.notFound();
        }
        if (!MessageDigest.isEqual(sign(payload).getBytes(StandardCharsets.UTF_8), parts[1].getBytes(StandardCharsets.UTF_8))) {
            throw CompanySpaceSettingsService.notFound();
        }
        String[] fields = payload.split(":");
        if (fields.length != 4) {
            throw CompanySpaceSettingsService.notFound();
        }
        long expires;
        try {
            expires = Long.parseLong(fields[3]);
            UUID.fromString(fields[0]);
            UUID.fromString(fields[1]);
            UUID.fromString(fields[2]);
        } catch (IllegalArgumentException e) {
            throw CompanySpaceSettingsService.notFound();
        }
        if (Instant.now().getEpochSecond() > expires) {
            throw new AppException(HttpStatus.GONE, MessageKey.COMPANY_SPACE_LINK_EXPIRED);
        }
        return fields;
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(("company-space-cv:" + secret).getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC indisponible", e);
        }
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    /** Un compteur raté (base occupée…) ne doit jamais empêcher l'affichage. */
    private static void count(Runnable increment) {
        try {
            increment.run();
        } catch (RuntimeException ignored) {
            // compteur perdu, sans conséquence
        }
    }

    static Texts texts(CompanySpaceSettings s) {
        return new Texts(s.getHomeTitle(), s.getHomeIntro(), s.getContactTitle(), s.getContactText(),
                s.getAddress(), s.getPhone(), s.getWarningText(), s.getCompanyRetentionMonths(), s.reviewDelay());
    }

    private void limitReads(String clientIp) {
        if (!rateLimiter.tryAcquire("company-space-read:ip:" + clientIp, readsPerIp, Duration.ofMinutes(15))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
    }

    static String fileName(Student s) {
        String base = ("CV " + Optional.ofNullable(s.getFirstName()).orElse("") + " " + Optional.ofNullable(s.getLastName()).orElse(""))
                .trim();
        String ascii = normalize(base).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        return (ascii.isEmpty() ? "cv" : ascii) + ".pdf";
    }

    private static String required(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty() || v.length() > max) {
            throw invalidRequest();
        }
        return v;
    }

    private static String optional(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.length() > max) {
            throw invalidRequest();
        }
        return v.isEmpty() ? null : v;
    }

    private static AppException invalidRequest() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
    }

    static Comparator<CompanySpaceProgram> order() {
        return Comparator.comparing(CompanySpaceProgram::getLevel).thenComparingInt(CompanySpaceProgram::getSortOrder);
    }

    // ─── Cartes anonymisées (lot 15.2) ────────────────────────────────────────────────

    /** « IB » : initiales, pour la pastille de la carte. */
    static String initials(Student s) {
        return (initial(s.getFirstName()) + initial(s.getLastName())).replace(".", "");
    }

    /**
     * Lot 15.8 (corrections du 16/12, point 4) : « Inès B. » — prénom entier et initiale du nom. Le nom complet et le CV
     * restent réservés aux entreprises qui ont un accès.
     */
    static String cardName(Student s) {
        String first = s.getFirstName() == null ? "" : s.getFirstName().trim();
        String last = initial(s.getLastName());
        return (first + " " + last).trim();
    }

    private static String initial(String name) {
        if (name == null || name.isBlank()) {
            return "";
        }
        return name.trim().substring(0, name.trim().offsetByCodePoints(0, 1)).toUpperCase(Locale.ROOT) + ".";
    }

    /** Département du profil, sinon déduit du code postal : « Paris (75) ». Jamais la ville. */
    static String zone(Student s) {
        String department = s.getDepartment() != null && DepartmentNames.NAMES.containsKey(s.getDepartment())
                ? s.getDepartment() : PostalCodes.department(s.getPostalCode()).orElse(null);
        return department == null ? null : DepartmentNames.NAMES.get(department) + " (" + department + ")";
    }

    /**
     * 3 compétences clés : les 3 premières compétences techniques du CV fait sur la plateforme, telles qu'envoyées à la
     * validation (jamais le brouillon modifié depuis) ; sinon (CV déposé, ou CV de la plateforme sans compétence
     * technique) celles que l'étudiant a choisies dans son profil.
     */
    /** Compétences clés et leur origine : declared = saisies par l'étudiant dans son profil (non relues). */
    public record KeySkills(List<String> skills, boolean declared) {
    }

    static KeySkills keySkills(CV cv, CvDraft draft) {
        if (cv.getSource() == CvSource.BUILDER && draft != null) {
            List<String> fromCv = cleanSkills(splitSkills(draft.getSubmittedSkills()));
            if (draft.getSubmittedSkills() == null && draft.getData() != null && draft.getData().getCompetences() != null
                    && draft.getLastSubmittedAt() != null && draft.getUpdatedAt() != null
                    && !draft.getUpdatedAt().isAfter(draft.getLastSubmittedAt().plus(SUBMIT_SAVE_MARGIN))) {
                // CV envoyé avant ce lot : le brouillon n'a pas bougé depuis l'envoi (l'envoi lui-même réécrit la date
                // de mise à jour juste après), c'est donc ce qui a été validé.
                fromCv = cleanSkills(draft.getData().getCompetences().getTechniques());
            }
            if (!fromCv.isEmpty()) {
                return new KeySkills(fromCv, false);
            }
        }
        List<String> declared = cleanSkills(splitSkills(cv.getStudent().getKeySkills()));
        return new KeySkills(declared, !declared.isEmpty());
    }

    /** 3 premières compétences, une par ligne (null si aucune). */
    public static String joinSkills(List<String> skills) {
        List<String> clean = cleanSkills(skills);
        return clean.isEmpty() ? null : String.join("\n", clean);
    }

    public static List<String> splitSkills(String stored) {
        return stored == null || stored.isBlank() ? List.of() : Arrays.asList(stored.split("\n"));
    }

    private static List<String> cleanSkills(List<String> skills) {
        if (skills == null) {
            return List.of();
        }
        return skills.stream().filter(java.util.Objects::nonNull).map(String::trim).filter(v -> !v.isEmpty())
                .map(v -> v.length() > KEY_SKILL_MAX ? v.substring(0, KEY_SKILL_MAX) : v).limit(3).toList();
    }

    private Map<UUID, CvDraft> drafts(List<CV> cvs) {
        List<UUID> builderStudents = cvs.stream().filter(cv -> cv.getSource() == CvSource.BUILDER)
                .map(cv -> cv.getStudent().getId()).toList();
        if (builderStudents.isEmpty()) {
            return Map.of();
        }
        return cvDraftRepository.findByStudentIdIn(builderStudents).stream()
                .collect(Collectors.toMap(d -> d.getStudent().getId(), d -> d, (a, b) -> a));
    }

    // ─── Corrections du 22/12 : photo des cartes ────────────────────────────────────────

    /** Côté de la photo nette (px) et de la version floue envoyée aux entreprises sans offre proposée. */
    static final int SHARP_SIDE = 192;
    static final int BLURRED_SIDE = 8;

    /** Étudiants du lot qui ont une photo propre au CV (une requête pour toute la page). */
    private Set<UUID> photoOwners(List<CV> cvs) {
        List<UUID> ids = cvs.stream().map(cv -> cv.getStudent().getId()).toList();
        if (ids.isEmpty()) {
            return Set.of();
        }
        return cvPhotoRepository.findAllById(ids).stream().map(p -> p.getStudentId()).collect(Collectors.toSet());
    }

    /**
     * La photo n'apparaît que si l'étudiant l'a décidé et en a une (photo du CV ou photo de profil). Son choix du profil
     * (« Montrer ma photo aux entreprises », V78) l'emporte et vaut aussi pour un CV déposé en PDF ; sans ce choix, la
     * case « Afficher ma photo » du générateur de CV décide.
     */
    static boolean showsPhoto(CV cv, CvDraft draft, Set<UUID> photoOwners) {
        Student s = cv.getStudent();
        if (!photoChosen(s, cv, draft)) {
            return false;
        }
        return photoOwners.contains(s.getId()) || (s.getProfilePicture() != null && !s.getProfilePicture().isBlank());
    }

    /** L'étudiant accepte-t-il de montrer sa photo aux entreprises ? (qu'il en ait une ou non) */
    static boolean photoChosen(Student s, CV cv, CvDraft draft) {
        if (s.getCompanySpacePhoto() != null) {
            return s.getCompanySpacePhoto();
        }
        return cv != null && cv.getSource() == CvSource.BUILDER && draft != null && draft.getData() != null
                && draft.getData().getIdentite() != null
                && Boolean.TRUE.equals(draft.getData().getIdentite().getAfficherPhoto());
    }

    /** Une entreprise voit les photos nettes dès qu'elle a proposé au moins une offre (e-mail prouvé). */
    public boolean seesSharpPhotos(Optional<CompanySpaceCompany> company) {
        return company.map(c -> offerRepository.existsByCompanyIdAndConfirmedAtIsNotNull(c.getId())).orElse(false);
    }

    /**
     * Photo d'une carte. Floue : l'image est réduite côté serveur à {@value #BLURRED_SIDE} pixels de côté, le visage
     * ne peut donc pas être retrouvé depuis le navigateur. 404 si la photo n'est pas montrée (voir {@link #showsPhoto}).
     */
    @Transactional(readOnly = true)
    public CandidatePhoto candidatePhoto(String slug, UUID studentId, String key, String clientIp, String accessToken) {
        settingsService.requireAccess(key);
        if (!rateLimiter.tryAcquire("company-space-photo:ip:" + clientIp, readsPerIp * 4, Duration.ofMinutes(15))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        CompanySpaceProgram program = programRepository.findBySlug(slug)
                .filter(CompanySpaceProgram::isVisible)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        CV cv = eligibleCvs(program).stream().filter(c -> c.getStudent().getId().equals(studentId)).findFirst()
                .orElseThrow(CompanySpaceSettingsService::notFound);
        Student s = cv.getStudent();
        CvDraft draft = cvDraftRepository.findByStudentId(s.getId()).orElse(null);
        if (!showsPhoto(cv, draft, cvPhotoRepository.existsById(s.getId()) ? Set.of(s.getId()) : Set.of())) {
            throw CompanySpaceSettingsService.notFound();
        }
        byte[] rendered = cvPhotoService.render(s, CvPhotoFormat.SQUARE);
        if (rendered == null) {
            throw CompanySpaceSettingsService.notFound();
        }
        boolean sharp = seesSharpPhotos(accessService.current(accessToken));
        return new CandidatePhoto(CandidatePhotos.square(rendered, sharp ? SHARP_SIDE : BLURRED_SIDE), sharp);
    }

    private static boolean hasGithub(Student s) {
        return safePortfolio(s.getGithubUrl()) != null;
    }

    private static boolean hasPortfolio(Student s) {
        return safePortfolio(s.getPortfolioUrl()) != null || s.getPortfolioFilePath() != null;
    }

    // ─── Lot 15.9 : liens du talent (GitHub, portfolio), accès requis, ouvertures enregistrées ──────

    /** Ce qu'il faut ouvrir : une adresse, ou (portfolio sans lien) le PDF du portfolio. */
    public record LinkTarget(String url, boolean portfolioFile) {
    }

    /**
     * Une entreprise avec un accès ouvre le GitHub ou le portfolio d'un talent affichable de cette formation :
     * l'ouverture est enregistrée (comme les CV), puis l'adresse est renvoyée. Sans accès 403, talent absent 404.
     */
    @Transactional
    public LinkTarget openLink(String slug, UUID studentId, String kind, String key, String clientIp, String accessToken) {
        settingsService.requireAccess(key);
        limitReads(clientIp);
        CompanySpaceCompany company = accessService.require(accessToken);
        Student s = visibleCandidate(programRepository.findBySlug(slug == null ? "" : slug.trim()).orElse(null), studentId)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        boolean github = "GITHUB".equalsIgnoreCase(kind);
        String url = safePortfolio(github ? s.getGithubUrl() : s.getPortfolioUrl());
        boolean file = !github && url == null && s.getPortfolioFilePath() != null;
        if (url == null && !file) {
            throw CompanySpaceSettingsService.notFound();
        }
        if (!file) {
            accessService.recordView(company, s, github ? CompanySpaceProfileView.Kind.GITHUB : CompanySpaceProfileView.Kind.PORTFOLIO);
        }
        return new LinkTarget(url, file);
    }

    /** Le portfolio en PDF d'un talent affichable (accès requis) ; l'ouverture est enregistrée. */
    @Transactional
    public com.itic.paris.platform.portfolio.StudentLinksService.PortfolioFile openPortfolioFile(
            String slug, UUID studentId, String key, String clientIp, String accessToken) {
        settingsService.requireAccess(key);
        limitReads(clientIp);
        CompanySpaceCompany company = accessService.require(accessToken);
        Student s = visibleCandidate(programRepository.findBySlug(slug == null ? "" : slug.trim()).orElse(null), studentId)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        com.itic.paris.platform.portfolio.StudentLinksService.PortfolioFile f = linksService.portfolioFile(s);
        accessService.recordView(company, s, CompanySpaceProfileView.Kind.PORTFOLIO);
        return f;
    }

    /** Lot 14 : le lien n'est transmis aux entreprises que s'il respecte encore les règles (http ou https, vrai domaine). */
    static String safePortfolio(String url) {
        try {
            return com.itic.paris.platform.portfolio.PortfolioUrl.normalize(url).orElse(null);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
