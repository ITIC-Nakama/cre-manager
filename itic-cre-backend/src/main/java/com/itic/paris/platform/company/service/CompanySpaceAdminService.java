package com.itic.paris.platform.company.service;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Promotion;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.model.mapper.UserMapper;
import com.itic.paris.platform.auth.repository.PromotionRepository;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceAccessTokenRepository;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProfileViewRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.company.repository.CompanySpaceSettingsRepository;
import com.itic.paris.platform.company.repository.CompanySpaceStatsRepository;
import com.itic.paris.platform.gdpr.dto.GdprDataExportDto;
import com.itic.paris.platform.shared.local.MessageKey;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Back-office de l'Espace entreprise : formations (rattachement, textes, visibilité), demandes des entreprises,
 * statistiques sans donnée sur les visiteurs, réglages (adresse prévenue, accès par lien privé), choix de l'étudiant.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CompanySpaceAdminService {

    /** Les coordonnées laissées par les entreprises sont effacées après ce délai. */
    public static final Duration REQUEST_RETENTION = Duration.ofDays(365);
    private static final java.util.regex.Pattern SLUG = java.util.regex.Pattern.compile("^[a-z0-9]+(-[a-z0-9]+)*$");
    private static final java.util.regex.Pattern EMAIL = java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final String AUDIT_TARGET = "COMPANY_SPACE";
    private static final java.util.regex.Pattern COLOR = java.util.regex.Pattern.compile("^#[0-9a-fA-F]{6}$");

    public record PromotionRef(UUID id, String name) {
    }

    /** publicName (lot 15.8) : nom réglé à la main (null = nom par défaut, visible dans displayName). */
    public record AdminProgram(UUID id, String level, String domain, String label, String displayName, String publicName,
                               String slug,
                               boolean slugConfirmed, String legacyUrl, String matchKeywords, Integer studyYear,
                               String romeCodes, String offerKeywords, String pedagogyUrl,
                               String rhythm, String availability, boolean visible, int sortOrder,
                               List<PromotionRef> manualPromotions, List<PromotionRef> linkedPromotions,
                               long cvCount, long pageViews30d, long cvViews30d, long requests30d) {
    }

    /**
     * Formulaire d'une formation. Champ absent (null) : inchangé. Lot 12 : contrôles de forme ici (Bean Validation, messages
     * en français), contrôles métier dans {@link #apply} (champs obligatoires, adresse unique et verrouillée, réglages
     * avancés réservés aux admins). confirmSlugChange : l'admin a confirmé le changement d'adresse de la page.
     */
    public record ProgramForm(
            String level,
            @Size(max = 80, message = "Domaine : 80 caractères au maximum.") String domain,
            @Size(max = 80, message = "Nom de la formation : 80 caractères au maximum.") String label,
            @Size(max = 150, message = "Nom affiché aux entreprises : 150 caractères au maximum.") String publicName,
            @Size(max = 60, message = "Adresse de la page : 60 caractères au maximum.")
            @Pattern(regexp = "^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$|^$",
                    message = "Adresse de la page : seulement des minuscules sans accent, des chiffres et des tirets (ex. bts-sio-1a).")
            String slug,
            Boolean slugConfirmed,
            @Size(max = 255, message = "Rattachement automatique : 255 caractères au maximum.") String matchKeywords,
            @Min(value = 0, message = "Année d'étude : de 1 à 5, ou « Toutes ».")
            @Max(value = 5, message = "Année d'étude : de 1 à 5, ou « Toutes ».") Integer studyYear,
            @Size(max = 255, message = "Métiers visés : 255 caractères au maximum.") String romeCodes,
            @Size(max = 1000, message = "Mots-clés pour trier les offres : 1 000 caractères au maximum.") String offerKeywords,
            @Size(max = 500, message = "Lien vers la fiche : 500 caractères au maximum.") String pedagogyUrl,
            @Size(max = 120, message = "Rythme de l'alternance : 120 caractères au maximum.") String rhythm,
            @Size(max = 120, message = "Disponible à partir de : 120 caractères au maximum.") String availability,
            Boolean visible, Integer sortOrder, List<UUID> promotionIds, Boolean confirmSlugChange) {
    }

    /** Lot 12 : une promotion, son nombre d'étudiants actifs et les formations qui l'affichent (bandeau, liste à cocher). */
    public record PromotionOverview(UUID id, String name, long activeStudents, List<UUID> programIds) {
    }

    /** kind, meetingFormat, meetingSlots, confirmedSlot : lot 15.8 (demandes de rendez-vous). */
    public record AdminRequest(UUID id, String status, Instant createdAt, String company, String contactName,
                               String email, String phone, String message, UUID studentId, String studentName,
                               String programName, String programSlug, String handledBy, Instant handledAt,
                               String kind, String meetingFormat, List<MeetingSlot> meetingSlots, String confirmedSlot) {
    }

    /** Un créneau proposé : sa valeur (« 2027-01-06 10:00-12:00 ») et son libellé (« mer. 06/01/2027, 10:00 – 12:00 »). */
    public record MeetingSlot(String value, String label) {
    }

    public record RequestPage(List<AdminRequest> content, long totalElements, int totalPages, long newCount) {
    }

    public record Stats(long cvCount, long pageViews30d, long cvViews30d, long requests30d, long newRequests,
                        long hiddenStudents) {
    }

    public record AdminSettings(String homeTitle, String homeIntro, String contactTitle, String contactText,
                                String address, String phone, String promotionIntro, String warningText,
                                String notificationEmail, boolean privateAccess, String accessKey,
                                boolean hideEmptyPrograms, String levelColorBts, String levelColorBachelor,
                                String levelColorMastere, int accessLinkDays, boolean accessApprovalRequired,
                                String candidateContractRule, int companyRetentionMonths, String offerReviewDelayText,
                                String offerReviewDelay, String searchSynonyms) {
    }

    public record SettingsForm(String homeTitle, String homeIntro, String contactTitle, String contactText,
                               String address, String phone, String promotionIntro, String warningText,
                               String notificationEmail, Boolean privateAccess,
                               Boolean hideEmptyPrograms, String levelColorBts, String levelColorBachelor,
                               String levelColorMastere, Integer accessLinkDays, Boolean accessApprovalRequired,
                               String candidateContractRule, Integer companyRetentionMonths,
                               String offerReviewDelayText, String searchSynonyms) {
    }

    /** keySkills (lot 15.2) : 3 compétences clés au plus, montrées sur la carte anonymisée si le CV vient d'un dépôt. */
    /**
     * photoVisible : photo montrée aux entreprises (V78) ; hasPhoto : il a une photo de profil ou de CV ; photoAsked :
     * il a déjà répondu (oui ou non) — sinon son tableau de bord lui pose la question.
     */
    public record StudentPreference(boolean visible, List<String> keySkills, boolean photoVisible, boolean hasPhoto,
                                    boolean photoAsked) {
    }

    private final CompanySpaceService companySpaceService;
    private final CompanyAccessService accessService;
    private final CompanyOfferService offerService;
    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceSettingsRepository settingsRepository;
    private final CompanySpaceProgramRepository programRepository;
    private final CompanySpaceRequestRepository requestRepository;
    private final com.itic.paris.platform.company.repository.CompanySpaceForumRegistrationRepository forumRegistrationRepository;
    private final CompanySpaceCompanyRepository companyRepository;
    private final CompanySpaceProfileViewRepository viewRepository;
    private final CompanySpaceAccessTokenRepository tokenRepository;
    private final CompanySpaceStatsRepository statsRepository;
    private final PromotionRepository promotionRepository;
    private final StudentRepository studentRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final CompanyContactService contactService;
    private final com.itic.paris.platform.cv.repository.CVRepository cvRepository;
    private final com.itic.paris.platform.cv.repository.CvDraftRepository cvDraftRepository;
    private final com.itic.paris.platform.cv.service.CvPhotoService cvPhotoService;
    private final com.itic.paris.platform.shared.notification.NotificationEmailService notificationEmailService;

    // ─── Formations ───────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AdminProgram> programs() {
        List<CompanySpaceProgram> programs = programRepository.findAllByOrderBySortOrderAscLabelAsc().stream()
                .sorted(CompanySpaceService.order()).toList();
        List<Promotion> allPromotions = promotionRepository.findAll();
        Map<UUID, String> promotionNames = new HashMap<>();
        allPromotions.forEach(p -> promotionNames.put(p.getId(), p.getName()));
        Map<UUID, Long> counts = companySpaceService.countByProgram(programs);
        Map<UUID, long[]> views = new HashMap<>();
        for (Object[] row : statsRepository.totalsSince(LocalDate.now(CompanySpaceStatsService.PARIS).minusDays(29))) {
            views.put((UUID) row[0], new long[]{((Number) row[1]).longValue(), ((Number) row[2]).longValue()});
        }
        Map<UUID, Long> requests = new HashMap<>();
        for (Object[] row : requestRepository.countByProgramSince(Instant.now().minus(Duration.ofDays(30)))) {
            requests.put((UUID) row[0], (Long) row[1]);
        }
        return programs.stream().map(p -> {
            List<PromotionRef> manual = p.getPromotions().stream().map(pr -> new PromotionRef(pr.getId(), pr.getName()))
                    .sorted(Comparator.comparing(PromotionRef::name)).toList();
            List<PromotionRef> linked = companySpaceService.resolvePromotionIds(p, allPromotions).stream()
                    .map(id -> new PromotionRef(id, promotionNames.get(id)))
                    .sorted(Comparator.comparing(PromotionRef::name)).toList();
            long[] v = views.getOrDefault(p.getId(), new long[]{0, 0});
            return new AdminProgram(p.getId(), p.getLevel().name(), p.getDomain(), p.getLabel(), p.displayName(),
                    p.getPublicName(), p.getSlug(),
                    p.isSlugConfirmed(), p.getLegacyUrl(), p.getMatchKeywords(), p.getStudyYear(), p.getRomeCodes(),
                    p.getOfferKeywords(), p.getPedagogyUrl(), p.getRhythm(),
                    p.getAvailability(), p.isVisible(), p.getSortOrder(), manual, linked, counts.getOrDefault(p.getId(), 0L),
                    v[0], v[1], requests.getOrDefault(p.getId(), 0L));
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<PromotionOverview> promotionOverview() {
        List<Promotion> allPromotions = promotionRepository.findAll();
        Map<UUID, Long> students = new HashMap<>();
        for (Object[] row : studentRepository.countActiveByPromotion()) {
            students.put((UUID) row[0], (Long) row[1]);
        }
        Map<UUID, List<UUID>> programsByPromotion = new HashMap<>();
        // Formations affichées seulement : une promotion rattachée à une formation masquée reste « orpheline ».
        for (CompanySpaceProgram p : programRepository.findAllByOrderBySortOrderAscLabelAsc().stream()
                .filter(CompanySpaceProgram::isVisible).sorted(CompanySpaceService.order()).toList()) {
            for (UUID promotionId : companySpaceService.resolvePromotionIds(p, allPromotions)) {
                programsByPromotion.computeIfAbsent(promotionId, k -> new java.util.ArrayList<>()).add(p.getId());
            }
        }
        return allPromotions.stream()
                .map(p -> new PromotionOverview(p.getId(), p.getName(), students.getOrDefault(p.getId(), 0L),
                        programsByPromotion.getOrDefault(p.getId(), List.of())))
                .sorted(Comparator.comparing(PromotionOverview::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public void createProgram(ProgramForm form) {
        CompanySpaceProgram p = new CompanySpaceProgram();
        p.setId(UUID.randomUUID());
        p.setCreatedAt(Instant.now());
        p.setSortOrder((int) programRepository.count());
        apply(p, form, true, currentUserIsAdmin());
        programRepository.save(p);
        audit("Formation ajoutée à l'Espace entreprise : " + p.shortName() + " (" + p.getSlug() + ")", p.getId());
    }

    @Transactional
    public void updateProgram(UUID id, ProgramForm form) {
        CompanySpaceProgram p = programRepository.findById(id).orElseThrow(CompanySpaceSettingsService::notFound);
        apply(p, form, false, currentUserIsAdmin());
        programRepository.save(p);
        audit("Formation de l'Espace entreprise modifiée : " + p.shortName() + " (" + p.getSlug() + ")", p.getId());
    }

    @Transactional
    public void deleteProgram(UUID id) {
        CompanySpaceProgram p = programRepository.findById(id).orElseThrow(CompanySpaceSettingsService::notFound);
        programRepository.delete(p);
        audit("Formation retirée de l'Espace entreprise : " + p.shortName() + " (" + p.getSlug() + ")", id);
    }

    private void apply(CompanySpaceProgram p, ProgramForm f, boolean creating, boolean admin) {
        if (creating || f.level() != null) {
            if (f.level() == null || f.level().isBlank()) {
                throw missing("niveau", "level");
            }
            CompanySpaceProgram.Level level;
            try {
                level = CompanySpaceProgram.Level.valueOf(f.level());
            } catch (RuntimeException e) {
                throw invalidProgram();
            }
            // Le niveau change l'adresse proposée et le regroupement de l'annuaire : admin seulement (grisé à l'écran).
            if (!creating && !admin && level != p.getLevel()) {
                throw adminOnly("level");
            }
            p.setLevel(level);
        }
        if (creating || f.domain() != null) {
            p.setDomain(required(f.domain(), 80, "domaine", "domain"));
        }
        if (creating || f.label() != null) {
            p.setLabel(required(f.label(), 80, "nom de la formation", "label"));
        }
        if (f.publicName() != null) {
            // Lot 15.8 (point 2) : vide, ou identique au nom par défaut = nom par défaut (suit ses corrections).
            String v = f.publicName().trim();
            if (v.length() > 150) {
                throw invalidProgram();
            }
            boolean isDefault = v.isEmpty() || com.itic.paris.platform.company.model.ProgramPublicNames
                    .defaultFor(p.getLevel(), p.getLabel()).map(v::equals).orElse(false);
            p.setPublicName(isDefault ? null : v);
        }
        if (creating || f.slug() != null) {
            String slug = required(f.slug(), 60, "adresse de la page", "slug").toLowerCase();
            boolean changed = creating || !slug.equals(p.getSlug());
            if (changed) {
                // Lot 12 : adresse verrouillée après la création ; seul un admin la change, après confirmation.
                if (!creating && !admin) {
                    throw adminOnly("slug");
                }
                if (!creating && !Boolean.TRUE.equals(f.confirmSlugChange())) {
                    throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_SPACE_SLUG_LOCKED, Map.of("field", "slug"));
                }
                if (!SLUG.matcher(slug).matches()) {
                    throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SLUG_FORMAT, Map.of("field", "slug"));
                }
                programRepository.findBySlug(slug).filter(other -> !other.getId().equals(p.getId())).ifPresent(other -> {
                    throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SLUG_TAKEN,
                            Map.of("field", "slug", "program", other.shortName()), other.shortName());
                });
                p.setSlug(slug);
            }
        }
        if (f.slugConfirmed() != null) {
            p.setSlugConfirmed(f.slugConfirmed());
        }
        if (creating || f.matchKeywords() != null) {
            String keywords = optional(f.matchKeywords(), 255);
            guardAdvanced(admin, creating, p.getMatchKeywords(), keywords, "matchKeywords");
            p.setMatchKeywords(keywords);
        }
        if (creating || f.studyYear() != null) {
            Integer year = f.studyYear() == null || f.studyYear() == 0 ? null : f.studyYear();
            if (year != null && (year < 1 || year > 5)) {
                throw invalidProgram();
            }
            p.setStudyYear(year);
        }
        if (creating || f.romeCodes() != null) {
            String rome = optional(f.romeCodes(), 255);
            if (rome != null) {
                rome = rome.toUpperCase().replaceAll("\\s", "");
                if (!rome.matches("^[A-Z]\\d{4}(,[A-Z]\\d{4})*$")) {
                    throw invalidProgram();
                }
            }
            guardAdvanced(admin, creating, p.getRomeCodes(), rome, "romeCodes");
            p.setRomeCodes(rome);
        }
        if (creating || f.offerKeywords() != null) {
            String keywords = optional(f.offerKeywords(), 1000);
            guardAdvanced(admin, creating, p.getOfferKeywords(), keywords, "offerKeywords");
            p.setOfferKeywords(keywords);
        }
        if (creating || f.pedagogyUrl() != null) {
            String url = optional(f.pedagogyUrl(), 500);
            if (url != null && !url.matches("^https://[^\\s]+$")) {
                throw invalidProgram();
            }
            guardAdvanced(admin, creating, p.getPedagogyUrl(), url, "pedagogyUrl");
            p.setPedagogyUrl(url);
        }
        if (creating || f.rhythm() != null) {
            p.setRhythm(optional(f.rhythm(), 120));
        }
        if (creating || f.availability() != null) {
            p.setAvailability(optional(f.availability(), 120));
        }
        if (f.visible() != null) {
            p.setVisible(f.visible());
        }
        if (f.sortOrder() != null) {
            p.setSortOrder(f.sortOrder());
        }
        if (f.promotionIds() != null) {
            Set<Promotion> promotions = new HashSet<>(promotionRepository.findAllById(f.promotionIds()));
            if (promotions.size() != new HashSet<>(f.promotionIds()).size()) {
                throw invalidProgram();
            }
            p.getPromotions().clear();
            p.getPromotions().addAll(promotions);
        }
        p.setUpdatedAt(Instant.now());
    }

    /**
     * Lot 12 : réglages avancés (rattachement automatique, métiers visés, mots-clés des offres, lien de la fiche) réservés
     * aux admins. Une valeur identique à l'actuelle est acceptée : un ancien écran qui renvoie tout le formulaire passe.
     */
    private static void guardAdvanced(boolean admin, boolean creating, String current, String next, String field) {
        if (!admin && !creating && !java.util.Objects.equals(current, next)) {
            throw adminOnly(field);
        }
    }

    private boolean currentUserIsAdmin() {
        return userRepository.findById(SecurityContextHelper.currentUserId())
                .map(u -> UserMapper.roleOf(u) == RoleEnum.ADMIN).orElse(false);
    }

    private static AppException adminOnly(String field) {
        return new AppException(HttpStatus.FORBIDDEN, MessageKey.COMPANY_SPACE_ADMIN_ONLY, Map.of("field", field));
    }

    private static AppException missing(String label, String field) {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_PROGRAM_REQUIRED, Map.of("field", field), label);
    }

    private static String required(String value, int max, String label, String field) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty()) {
            throw missing(label, field);
        }
        if (v.length() > max) {
            throw invalidProgram();
        }
        return v;
    }

    // ─── Demandes ─────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public RequestPage requests(String status, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        Page<CompanySpaceRequest> result;
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) {
            result = requestRepository.findAllByOrderByCreatedAtDesc(pageable);
        } else {
            CompanySpaceRequest.Status s;
            try {
                s = CompanySpaceRequest.Status.valueOf(status.toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
            }
            result = requestRepository.findByStatusOrderByCreatedAtDesc(s, pageable);
        }
        return new RequestPage(result.getContent().stream().map(CompanySpaceAdminService::toDto).toList(),
                result.getTotalElements(), result.getTotalPages(), newRequestCount());
    }

    @Transactional(readOnly = true)
    public long newRequestCount() {
        return requestRepository.countByStatus(CompanySpaceRequest.Status.NEW);
    }

    @Transactional
    public AdminRequest setHandled(UUID id, boolean handled) {
        CompanySpaceRequest r = requestRepository.findById(id).orElseThrow(CompanySpaceSettingsService::notFound);
        if (handled) {
            r.setStatus(CompanySpaceRequest.Status.HANDLED);
            r.setHandledAt(Instant.now());
            r.setHandledBy(userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null));
        } else {
            r.setStatus(CompanySpaceRequest.Status.NEW);
            r.setHandledAt(null);
            r.setHandledBy(null);
        }
        return toDto(requestRepository.save(r));
    }

    private static AdminRequest toDto(CompanySpaceRequest r) {
        Student s = r.getStudent();
        User h = r.getHandledBy();
        return new AdminRequest(r.getId(), r.getStatus().name(), r.getCreatedAt(), r.getCompany(), r.getContactName(),
                r.getEmail(), r.getPhone(), r.getMessage(), s != null ? s.getId() : null,
                s != null ? s.getFirstName() + " " + s.getLastName() : null,
                r.getProgram() != null ? r.getProgram().shortName() : null,
                r.getProgram() != null ? r.getProgram().getSlug() : null,
                h != null ? h.getFirstName() + " " + h.getLastName() : null, r.getHandledAt(),
                r.getKind() == null ? CompanySpaceRequest.Kind.INTEREST.name() : r.getKind().name(),
                r.getMeetingFormat() != null ? r.getMeetingFormat().name() : null,
                r.getMeetingSlots() == null ? List.of() : java.util.Arrays.stream(r.getMeetingSlots().split("\n"))
                        .filter(v -> !v.isBlank()).map(v -> new MeetingSlot(v, CompanyContactService.slotLabel(v))).toList(),
                r.getConfirmedSlot());
    }

    /**
     * Lot 15.8 : le Pôle Entreprises confirme un des créneaux proposés (l'entreprise et le talent reçoivent le créneau
     * par e-mail), annule la demande, ou la rouvre.
     */
    @Transactional
    public AdminRequest meetingAction(UUID id, String action, String slot) {
        CompanySpaceRequest r = requestRepository.findById(id).orElseThrow(CompanySpaceSettingsService::notFound);
        if (r.getKind() != CompanySpaceRequest.Kind.MEETING) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
        }
        User actor = userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null);
        String a = action == null ? "" : action.trim().toUpperCase(java.util.Locale.ROOT);
        switch (a) {
            case "CONFIRM" -> {
                List<String> proposed = r.getMeetingSlots() == null ? List.of() : List.of(r.getMeetingSlots().split("\n"));
                if (slot == null || !proposed.contains(slot.trim())) {
                    throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
                }
                r.setStatus(CompanySpaceRequest.Status.CONFIRMED);
                r.setConfirmedSlot(slot.trim());
                r.setHandledAt(Instant.now());
                r.setHandledBy(actor);
                notifyConfirmed(r);
            }
            case "CANCEL" -> {
                r.setStatus(CompanySpaceRequest.Status.CANCELLED);
                r.setHandledAt(Instant.now());
                r.setHandledBy(actor);
            }
            case "REOPEN" -> {
                r.setStatus(CompanySpaceRequest.Status.NEW);
                r.setConfirmedSlot(null);
                r.setHandledAt(null);
                r.setHandledBy(null);
            }
            default -> throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
        }
        return toDto(requestRepository.save(r));
    }

    private void notifyConfirmed(CompanySpaceRequest r) {
        String when = CompanyContactService.slotLabel(r.getConfirmedSlot());
        String format = r.getMeetingFormat() == CompanySpaceRequest.MeetingFormat.VISIO ? "visio" : "en présentiel";
        Student s = r.getStudent();
        String talent = s != null ? CompanySpaceService.cardName(s) : "le talent";
        notificationEmailService.sendCompanySpaceOfferMail(r.getEmail(), "Votre rendez-vous est confirmé",
                new com.itic.paris.platform.shared.notification.OfferMail(CompanyOfferValidators.KICKER,
                        "Rendez-vous confirmé", r.getContactName(),
                        List.of("Le Pôle Entreprises d'ITIC Paris confirme votre rendez-vous avec " + talent + "."),
                        List.of("Créneau : " + when, "Format : " + format), null, null, null));
        if (s != null && s.getEmail() != null) {
            notificationEmailService.sendCompanySpaceOfferMail(s.getEmail(), "Rendez-vous avec " + r.getCompany(),
                    new com.itic.paris.platform.shared.notification.OfferMail(CompanyOfferValidators.KICKER,
                            "Un rendez-vous avec une entreprise", s.getFirstName(),
                            List.of(r.getCompany() + " souhaite vous rencontrer. Le Pôle Entreprises a fixé le rendez-vous.",
                                    "Préparez votre CV et quelques questions sur le poste. Pour toute question, écrivez à "
                                            + "l'équipe depuis vos Messages."),
                            List.of("Créneau : " + when, "Format : " + format), null, null, null));
        }
    }

    /**
     * Coordonnées des entreprises (chaque nuit, 3 h 30) : demandes effacées un an après leur envoi ; lot 15.2, fiches
     * entreprises (avec leurs liens, consultations et offres) effacées après un an sans visite ni nouveau formulaire,
     * comme l'annonce le formulaire d'accès ; consultations et liens expirés de plus d'un an effacés.
     */
    @Scheduled(cron = "${app.company-space.purge.cron:0 30 3 * * *}", zone = "Europe/Paris")
    @Transactional
    public void purgeOldRequests() {
        Instant before = Instant.now().minus(REQUEST_RETENTION);
        int deleted = requestRepository.deleteOlderThan(before);
        if (deleted > 0) {
            log.info("Espace entreprise : {} demande(s) de plus d'un an supprimée(s)", deleted);
        }
        // Lot 15.7 : les inscriptions au Forum alternance suivent la même rétention d'un an que les demandes.
        int forum = forumRegistrationRepository.deleteOlderThan(before);
        if (forum > 0) {
            log.info("Espace entreprise : {} inscription(s) au forum de plus d'un an supprimée(s)", forum);
        }
        // Lot 15.4 : durée réglable (12 mois par défaut) ; une entreprise bloquée garde sa fiche (le blocage doit durer).
        int months = settingsService.getOrCreate().getCompanyRetentionMonths();
        Instant companiesBefore = java.time.ZonedDateTime.now(java.time.ZoneId.of("Europe/Paris")).minusMonths(months).toInstant();
        int companies = accessService.purgeInactiveSince(companiesBefore);
        if (companies > 0) {
            log.info("Espace entreprise : {} fiche(s) entreprise sans visite depuis {} mois supprimée(s)", companies, months);
        }
        // Entreprises encore actives : consultations et liens expirés de plus d'un an (durée fixe, celle annoncée aux
        // étudiants pour leurs consultations, quel que soit le réglage des fiches).
        int views = viewRepository.deleteOlderThan(before);
        int tokens = tokenRepository.deleteExpiredBefore(before);
        if (views + tokens > 0) {
            log.info("Espace entreprise : {} consultation(s) et {} lien(s) de plus d'un an supprimé(s)", views, tokens);
        }
    }

    // ─── Statistiques ─────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Stats stats() {
        List<AdminProgram> programs = programs();
        long cvCount = programs.stream().filter(AdminProgram::visible).mapToLong(AdminProgram::cvCount).sum();
        long pages = programs.stream().mapToLong(AdminProgram::pageViews30d).sum();
        long cvs = programs.stream().mapToLong(AdminProgram::cvViews30d).sum();
        long requests = requestRepository.countByProgramSince(Instant.now().minus(Duration.ofDays(30))).stream()
                .mapToLong(r -> (Long) r[1]).sum();
        return new Stats(cvCount, pages, cvs, requests, newRequestCount(), studentRepository.countByCompanySpaceVisibleFalse());
    }

    // ─── Réglages ─────────────────────────────────────────────────────────────────────

    @Transactional
    public AdminSettings settings() {
        return toDto(settingsService.getOrCreate());
    }

    @Transactional
    public AdminSettings updateSettings(SettingsForm f) {
        CompanySpaceSettings s = settingsService.getOrCreate();
        if (f.homeTitle() != null) s.setHomeTitle(required(f.homeTitle(), 150));
        if (f.homeIntro() != null) s.setHomeIntro(optional(f.homeIntro(), 2000));
        if (f.contactTitle() != null) s.setContactTitle(required(f.contactTitle(), 150));
        if (f.contactText() != null) s.setContactText(optional(f.contactText(), 2000));
        if (f.address() != null) s.setAddress(optional(f.address(), 300));
        if (f.phone() != null) s.setPhone(optional(f.phone(), 40));
        if (f.promotionIntro() != null) s.setPromotionIntro(required(f.promotionIntro(), 500));
        if (f.warningText() != null) s.setWarningText(optional(f.warningText(), 500));
        if (f.notificationEmail() != null) {
            String email = optional(f.notificationEmail(), 254);
            if (email != null && !EMAIL.matcher(email).matches()) {
                throw invalidProgram();
            }
            s.setNotificationEmail(email);
        }
        if (f.privateAccess() != null && f.privateAccess() != s.isPrivateAccess()) {
            s.setPrivateAccess(f.privateAccess());
            audit("Espace entreprise : accès par lien privé " + (f.privateAccess() ? "activé" : "désactivé"), null);
        }
        // Lot 15.1 : annuaire (masquage automatique des formations sans CV, couleurs des niveaux).
        if (f.hideEmptyPrograms() != null && f.hideEmptyPrograms() != s.isHideEmptyPrograms()) {
            s.setHideEmptyPrograms(f.hideEmptyPrograms());
            audit("Espace entreprise : masquage automatique des formations sans CV " + (f.hideEmptyPrograms() ? "activé" : "désactivé"), null);
        }
        java.util.List<String> colors = new java.util.ArrayList<>();
        if (f.levelColorBts() != null && !color(f.levelColorBts()).equals(s.getLevelColorBts())) {
            s.setLevelColorBts(color(f.levelColorBts()));
            colors.add("BTS " + s.getLevelColorBts());
        }
        if (f.levelColorBachelor() != null && !color(f.levelColorBachelor()).equals(s.getLevelColorBachelor())) {
            s.setLevelColorBachelor(color(f.levelColorBachelor()));
            colors.add("Bachelor " + s.getLevelColorBachelor());
        }
        if (f.levelColorMastere() != null && !color(f.levelColorMastere()).equals(s.getLevelColorMastere())) {
            s.setLevelColorMastere(color(f.levelColorMastere()));
            colors.add("Mastère " + s.getLevelColorMastere());
        }
        // Lot 15.2 : durée du lien d'accès envoyé aux entreprises (les liens déjà envoyés gardent leur date).
        if (f.accessLinkDays() != null && f.accessLinkDays() != s.getAccessLinkDays()) {
            if (f.accessLinkDays() < 1 || f.accessLinkDays() > 365) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_ACCESS_DAYS_INVALID);
            }
            audit("Espace entreprise : durée du lien d'accès des entreprises " + s.getAccessLinkDays() + " → "
                    + f.accessLinkDays() + " jours", null);
            s.setAccessLinkDays(f.accessLinkDays());
        }
        // Lot 15.4 : demandes d'accès, critère de contrat des candidats visibles, conservation des fiches entreprises.
        if (f.accessApprovalRequired() != null && f.accessApprovalRequired() != s.isAccessApprovalRequired()) {
            s.setAccessApprovalRequired(f.accessApprovalRequired());
            audit("Espace entreprise : nouvelles demandes d'accès " + (f.accessApprovalRequired()
                    ? "accordées après validation par ITIC" : "accordées automatiquement"), null);
        }
        if (f.candidateContractRule() != null) {
            CompanySpaceSettings.ContractRule rule;
            try {
                rule = CompanySpaceSettings.ContractRule.valueOf(f.candidateContractRule().trim());
            } catch (IllegalArgumentException e) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SETTINGS_INVALID);
            }
            if (rule != s.contractRule()) {
                audit("Espace entreprise : critère de contrat des candidats visibles " + s.contractRule() + " → " + rule, null);
                s.setCandidateContractRule(rule.name());
            }
        }
        if (f.companyRetentionMonths() != null && f.companyRetentionMonths() != s.getCompanyRetentionMonths()) {
            if (f.companyRetentionMonths() < 1 || f.companyRetentionMonths() > 36) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SETTINGS_INVALID);
            }
            audit("Espace entreprise : conservation des fiches entreprises " + s.getCompanyRetentionMonths() + " → "
                    + f.companyRetentionMonths() + " mois", null);
            s.setCompanyRetentionMonths(f.companyRetentionMonths());
        }
        // Lot 15.6 : délai de relecture annoncé aux entreprises (vide : retour au défaut).
        if (f.offerReviewDelayText() != null) {
            String v = f.offerReviewDelayText().trim();
            if (v.length() > 150) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SETTINGS_INVALID);
            }
            String stored = v.isEmpty() ? null : v;
            if (!java.util.Objects.equals(stored, s.getOfferReviewDelayText())) {
                s.setOfferReviewDelayText(stored);
                audit("Espace entreprise : délai de relecture annoncé → " + s.reviewDelay(), null);
            }
        }
        // Lot 15.8 (point 1) : synonymes de la recherche (vide, ou liste par défaut : retour au défaut).
        if (f.searchSynonyms() != null) {
            String v = f.searchSynonyms().replace("\r\n", "\n").trim();
            if (v.length() > 10_000) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SETTINGS_INVALID);
            }
            String stored = v.isEmpty() || v.equals(CandidateSearch.DEFAULT_SYNONYMS.trim()) ? null : v;
            if (!java.util.Objects.equals(stored, s.getSearchSynonyms())) {
                s.setSearchSynonyms(stored);
                audit("Espace entreprise : synonymes de la recherche modifiés", null);
            }
        }
        if (!colors.isEmpty()) {
            audit("Espace entreprise : couleurs des niveaux modifiées (" + String.join(", ", colors) + ")", null);
        }
        s.setUpdatedAt(Instant.now());
        settingsRepository.save(s);
        audit("Réglages de l'Espace entreprise modifiés", null);
        return toDto(s);
    }

    /** Nouvelle clé : les anciens liens privés cessent de fonctionner. */
    @Transactional
    public AdminSettings regenerateKey() {
        CompanySpaceSettings s = settingsService.getOrCreate();
        s.setAccessKey(CompanySpaceSettingsService.newKey());
        s.setUpdatedAt(Instant.now());
        settingsRepository.save(s);
        audit("Espace entreprise : nouvelle clé de lien privé (les anciens liens ne marchent plus)", null);
        return toDto(s);
    }

    private static AdminSettings toDto(CompanySpaceSettings s) {
        return new AdminSettings(s.getHomeTitle(), s.getHomeIntro(), s.getContactTitle(), s.getContactText(), s.getAddress(),
                s.getPhone(), s.getPromotionIntro(), s.getWarningText(), s.getNotificationEmail(), s.isPrivateAccess(),
                s.getAccessKey(), s.isHideEmptyPrograms(), s.getLevelColorBts(), s.getLevelColorBachelor(),
                s.getLevelColorMastere(), s.getAccessLinkDays(), s.isAccessApprovalRequired(), s.contractRule().name(),
                s.getCompanyRetentionMonths(), s.getOfferReviewDelayText(), s.reviewDelay(),
                CandidateSearch.synonymsText(s.getSearchSynonyms()));
    }

    /** Couleur #rrggbb, en minuscules ; autre chose : 400 company-space-color-invalid. */
    private static String color(String value) {
        String v = value.trim();
        if (!COLOR.matcher(v).matches()) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_COLOR_INVALID);
        }
        return v.toLowerCase(java.util.Locale.ROOT);
    }

    // ─── Choix de l'étudiant et RGPD ──────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public StudentPreference preference(UUID studentId) {
        return preference(student(studentId));
    }

    private StudentPreference preference(Student s) {
        boolean photoVisible = CompanySpaceService.photoChosen(s, cvRepository.findByStudentId(s.getId()).orElse(null),
                cvDraftRepository.findByStudentId(s.getId()).orElse(null));
        return new StudentPreference(s.isCompanySpaceVisible(), CompanySpaceService.splitSkills(s.getKeySkills()),
                photoVisible, cvPhotoService.hasPhoto(s), photoVisible || s.getCompanySpacePhoto() != null);
    }

    /** visible, photoVisible null : inchangés ; keySkills null : inchangées (liste vide : effacées). */
    @Transactional
    public StudentPreference updatePreference(UUID studentId, Boolean visible, List<String> keySkills, Boolean photoVisible) {
        Student s = student(studentId);
        if (photoVisible != null) {
            s.setCompanySpacePhoto(photoVisible);
        }
        if (visible != null) {
            s.setCompanySpaceVisible(visible);
        }
        if (keySkills != null) {
            s.setKeySkills(keySkills(keySkills));
        }
        studentRepository.save(s);
        return preference(s);
    }

    /** 3 au plus, 40 caractères chacune, sans retour à la ligne ; vides ignorées ; doublons retirés. */
    static String keySkills(List<String> skills) {
        List<String> clean = skills.stream().filter(java.util.Objects::nonNull)
                .map(v -> v.replaceAll("\\s+", " ").trim()).filter(v -> !v.isEmpty()).distinct().toList();
        if (clean.size() > 3 || clean.stream().anyMatch(v -> v.length() > CompanySpaceService.KEY_SKILL_MAX)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_KEY_SKILLS_INVALID);
        }
        return clean.isEmpty() ? null : String.join("\n", clean);
    }

    /** Export RGPD : choix d'apparition et demandes d'entreprises reçues pour cet étudiant (sans les coordonnées des entreprises). */
    @Transactional(readOnly = true)
    public GdprDataExportDto.CompanySpaceData exportFor(Student student) {
        List<GdprDataExportDto.CompanySpaceRequestData> requests = requestRepository.findByStudentIdOrderByCreatedAtDesc(student.getId())
                .stream().map(r -> GdprDataExportDto.CompanySpaceRequestData.builder()
                        .date(r.getCreatedAt())
                        .company(r.getCompany())
                        .formation(r.getProgram() != null ? r.getProgram().shortName() : null)
                        .status(r.getStatus().name())
                        .build()).toList();
        return GdprDataExportDto.CompanySpaceData.builder()
                .visible(student.isCompanySpaceVisible())
                .photoVisible(student.getCompanySpacePhoto())
                .requests(requests)
                .consultations(accessService.exportFor(student))
                .offers(offerService.exportFor(student))
                .build();
    }

    /** Anonymisation : l'étudiant disparaît de l'Espace entreprise, ses demandes d'entreprises sont supprimées. */
    @Transactional
    public void deleteAllFor(Student student) {
        student.setCompanySpaceVisible(false);
        student.setCompanySpacePhoto(null);
        student.setKeySkills(null);
        requestRepository.deleteByStudentId(student.getId());
        contactService.deleteFor(student);
        accessService.deleteViewsOf(student);
        offerService.detachStudent(student);
    }

    private Student student(UUID id) {
        return studentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.STUDENT_NOT_FOUND));
    }

    private void audit(String description, UUID targetId) {
        User actor = userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null);
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, targetId, description);
    }

    private static String required(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty() || v.length() > max) {
            throw invalidProgram();
        }
        return v;
    }

    private static String optional(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.length() > max) {
            throw invalidProgram();
        }
        return v.isEmpty() ? null : v;
    }

    private static AppException invalidProgram() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_PROGRAM_INVALID);
    }
}
