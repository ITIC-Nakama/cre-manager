package com.itic.paris.platform.company.service;

import com.itic.paris.platform.alerts.service.OfferAlertService;
import com.itic.paris.platform.alerts.service.OfferProgramService;
import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceOfferValidator;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferValidatorRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.company.repository.CompanySpaceSettingsRepository;
import com.itic.paris.platform.gdpr.dto.GdprDataExportDto;
import com.itic.paris.platform.jobboard.model.ContractType;
import com.itic.paris.platform.jobboard.model.JobOffer;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.matching.OfferMatchingService;
import com.itic.paris.platform.messaging.service.ConversationService;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Lot 15.3 : offres déposées par les entreprises, toujours validées par l'équipe.
 * <ul>
 *   <li>Deux entrées : le choix « J'ai un poste à pourvoir » du formulaire d'accès (offre confirmée à l'ouverture du
 *   lien), et « Proposer une offre à ce candidat » pour une entreprise qui a un accès (offre liée à l'étudiant).</li>
 *   <li>En attente → validée ou refusée. Rien n'est publié ni envoyé à un étudiant avant la validation.</li>
 *   <li>Validée : publiée dans « Offres d'emploi » (offre ITIC, étiquette « Espace entreprise »), rattachée à la formation
 *   visée (alerte du soir de ses étudiants) ; si elle vise un candidat, elle arrive dans sa messagerie avec un e-mail.
 *   E-mail de confirmation à l'entreprise.</li>
 *   <li>Refusée : jamais publiée ; e-mail à l'entreprise, motif facultatif.</li>
 *   <li>Chaque décision, modification et changement de réglage va au journal d'audit.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class CompanyOfferService {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final DateTimeFormatter FR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRANCE);
    private static final String AUDIT_TARGET = "COMPANY_SPACE";
    /** Offres validées ou refusées listées au back-office (les plus récentes). */
    private static final int DECIDED_PAGE = 200;
    private static final int MAX_TITLE = 150;
    private static final int MAX_LOCATION = 150;
    private static final int MAX_DESCRIPTION = 3000;
    private static final int MAX_REASON = 1000;
    private static final int MAX_JOB_TITLE = 100;
    private static final int MAX_CAP = 50;
    /** Lot 15.6 : formations visées par offre (au plus), rythme, textes longs du poste. */
    static final int MAX_PROGRAMS = 5;
    private static final int MAX_RHYTHM = 300;
    private static final int MAX_SALARY = 150;
    private static final int MAX_LONG_TEXT = 3000;
    private static final Set<String> REMOTE_VALUES = Set.of("ONSITE", "HYBRID", "REMOTE");
    /** Contrats proposés en premier au dépôt d'offre (Jules, 22/12) ; les autres suivent par ordre alphabétique. */
    private static final List<String> FIRST_CONTRACTS = List.of("alternance", "stage");
    /** Type technique de la synchronisation des offres externes (V16) : jamais proposé à une entreprise. */
    private static final String UNKNOWN_CONTRACT = "inconnu";

    public record AdminOffer(UUID id, String status, String title, String description, String location, LocalDate startDate,
                             UUID programId, String programName, UUID companyId, String companyName, String contactName,
                             String email, String phone, UUID studentId, String studentName, String studentPromotion,
                             Instant createdAt, Instant decidedAt, String decidedBy, String refusalReason, UUID jobOfferId,
                             List<UUID> programIds, List<String> programNames, boolean programsUnknown,
                             UUID contractTypeId, String contractTypeLabel, String rhythm, String remoteWork,
                             String missions, String candidateProfile, String salary, String applyEmail, Instant filledAt,
                             String candidateRouting) {
    }

    /** File du back-office : les offres d'un statut, et si la personne connectée peut décider. */
    /** schoolEmail : adresse d'ITIC Paris proposée à la publication quand l'école présélectionne les candidats. */
    public record Queue(List<AdminOffer> content, long pendingCount, boolean canDecide, String schoolEmail) {
    }

    public record EditForm(String title, String description, String location, String startDate, UUID programId,
                           List<UUID> programIds, UUID contractTypeId, String rhythm, String remoteWork,
                           String missions, String candidateProfile, String salary) {
    }

    public record ApproveForm(String title, String description, String location, String startDate, UUID programId,
                              UUID contractTypeId, String applyEmail, List<UUID> programIds, String rhythm,
                              String remoteWork, String missions, String candidateProfile, String salary) {
    }

    /**
     * Lot 15.6 : dépôt d'offre direct par une entreprise qui a un accès valable (aucune info entreprise redemandée).
     * programSlugs : formations visées (1 à {@link #MAX_PROGRAMS}) ; programsUnknown : « Je ne sais pas, l'équipe
     * choisira » (l'équipe devra choisir au moins une formation avant la publication).
     */
    public record DepositForm(String title, List<String> programSlugs, Boolean programsUnknown, UUID contractTypeId,
                              String rhythm, String startDate, String location, String remoteWork, String missions,
                              String candidateProfile, String salary, String applyEmail, String candidateRouting) {
    }

    /** Suggestion de formation (mots-clés §19, sans IA externe) : au plus 3, la plus pertinente d'abord. */
    public record ProgramSuggestion(String slug, String name, int score) {
    }

    public record SuggestForm(String title, String text) {
    }

    public record RefuseForm(String reason) {
    }

    /** « Proposer une offre à ce candidat » (entreprise avec un accès). */
    public record ProposeForm(String slug, UUID studentId, String title, String startDate, String location,
                              String description) {
    }

    public record StaffMember(UUID id, String name, String role, String jobTitle) {
    }

    public record OfferSettings(List<String> roles, List<String> jobTitles, List<UUID> validatorIds, int dailyCap,
                                List<StaffMember> staff, List<String> knownJobTitles, List<StaffMember> validators) {
    }

    public record OfferSettingsForm(List<String> roles, List<String> jobTitles, List<UUID> validatorIds, Integer dailyCap) {
    }

    private final CompanySpaceOfferRepository offerRepository;
    private final CompanySpaceRequestRepository requestRepository;
    private final CompanySpaceProgramRepository programRepository;
    private final CompanySpaceOfferValidatorRepository validatorRepository;
    private final CompanySpaceSettingsRepository settingsRepository;
    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceService companySpaceService;
    private final CompanyOfferValidators validators;
    private final UserRepository userRepository;
    private final JobOfferRepository jobOfferRepository;
    private final ContractTypeRepository contractTypeRepository;
    private final OfferProgramService offerProgramService;
    private final OfferMatchingService matchingService;
    private final OfferAlertService offerAlertService;
    private final ConversationService conversationService;
    private final NotificationEmailService notificationEmailService;
    private final AuditLogService auditLogService;
    private final FixedWindowRateLimiter rateLimiter;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    @Value("${app.company-space.offer-rate-limit.per-ip:20}")
    private int proposalsPerIp;

    // ─── Entreprise : « Proposer une offre à ce candidat » ────────────────────────────

    /**
     * Offre liée à un candidat, par une entreprise qui a un accès valable : l'e-mail est déjà prouvé, l'offre entre
     * directement dans la file et les valideurs sont prévenus. Candidat absent de cette formation : 404.
     */
    @Transactional
    public void propose(CompanySpaceCompany company, ProposeForm form, String clientIp) {
        if (!rateLimiter.tryAcquire("company-space-offer:ip:" + clientIp, proposalsPerIp, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        CompanySpaceProgram program = form.slug() == null ? null
                : programRepository.findBySlug(form.slug().trim()).filter(CompanySpaceProgram::isVisible).orElse(null);
        Student student = companySpaceService.visibleCandidate(program, form.studentId())
                .orElseThrow(CompanySpaceSettingsService::notFound);
        String title = text(form.title(), MAX_TITLE, true);
        String location = text(form.location(), MAX_LOCATION, true);
        String description = text(form.description(), MAX_DESCRIPTION, false);
        LocalDate start = startDate(form.startDate());
        if (title == null || location == null || start == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        validators.checkDailyCap(company);

        Instant now = Instant.now();
        CompanySpaceOffer offer = new CompanySpaceOffer();
        offer.setCompany(company);
        offer.setProgram(program);
        offer.setStudent(student);
        offer.setTitle(title);
        offer.setDescription(description);
        offer.setStartDate(start);
        offer.setLocation(location);
        offer.setCreatedAt(now);
        offer.setConfirmedAt(now);
        offerRepository.save(offer);
        validators.alert(offer);
    }

    // ─── Lot 15.6 : dépôt d'offre direct (accès valable) ──────────────────────────────

    /**
     * Dépôt d'offre complet par une entreprise qui a un accès valable : l'e-mail est déjà prouvé, l'offre entre
     * directement dans la file « Offres à valider » (circuit §28 inchangé : rien n'est publié avant la validation).
     * E-mail de confirmation à l'entreprise, avec le délai de relecture annoncé.
     */
    @Transactional
    public void deposit(CompanySpaceCompany company, DepositForm form, String clientIp) {
        if (!rateLimiter.tryAcquire("company-space-offer:ip:" + clientIp, proposalsPerIp, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String title = text(form.title(), MAX_TITLE, true);
        String location = text(form.location(), MAX_LOCATION, true);
        String rhythm = text(form.rhythm(), MAX_RHYTHM, true);
        String missions = text(form.missions(), MAX_LONG_TEXT, false);
        String candidateProfile = text(form.candidateProfile(), MAX_LONG_TEXT, false);
        String salary = text(form.salary(), MAX_SALARY, false);
        LocalDate start = startDate(form.startDate());
        String remote = form.remoteWork() == null ? null : form.remoteWork().trim().toUpperCase(Locale.ROOT);
        ContractType contractType = form.contractTypeId() == null ? null
                : contractTypeRepository.findById(form.contractTypeId())
                        .filter(t -> Boolean.TRUE.equals(t.getActive())).orElse(null);
        boolean unknown = Boolean.TRUE.equals(form.programsUnknown());
        List<CompanySpaceProgram> programs = resolvePrograms(form.programSlugs());
        if (title == null || title.length() < 5 || location == null || rhythm == null || missions == null
                || candidateProfile == null || start == null || contractType == null
                || remote == null || !REMOTE_VALUES.contains(remote) || (programs.isEmpty() && !unknown)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        // Corrections du 22/12 : adresse de candidature obligatoire (plus de repli muet sur l'adresse du contact).
        String applyEmail = form.applyEmail() == null ? "" : form.applyEmail().trim().toLowerCase(Locale.ROOT);
        if (applyEmail.length() > 320 || !EMAIL.matcher(applyEmail).matches()) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        String routing = routing(form.candidateRouting());
        validators.checkDailyCap(company);

        Instant now = Instant.now();
        CompanySpaceOffer offer = new CompanySpaceOffer();
        offer.setCompany(company);
        offer.setTitle(title);
        offer.setStartDate(start);
        offer.setLocation(location);
        offer.setRhythm(rhythm);
        offer.setRemoteWork(remote);
        offer.setMissions(missions);
        offer.setCandidateProfile(candidateProfile);
        offer.setSalary(salary);
        offer.setApplyEmail(applyEmail);
        offer.setCandidateRouting(routing);
        offer.setContractType(contractType);
        offer.setProgramsUnknown(unknown && programs.isEmpty());
        offer.getPrograms().addAll(programs);
        offer.setProgram(programs.isEmpty() ? null : programs.get(0));
        offer.setCreatedAt(now);
        offer.setConfirmedAt(now);
        offerRepository.save(offer);
        validators.alert(offer);

        String delay = settingsService.getOrCreate().reviewDelay();
        notificationEmailService.sendCompanySpaceOfferMail(company.getEmail(),
                "Votre offre est bien reçue : " + offer.getTitle(),
                new OfferMail(CompanyOfferValidators.KICKER, "Votre offre est bien reçue", company.getContactName(),
                        List.of("Merci ! Votre offre est entre les mains de l'équipe du Pôle Entreprises d'ITIC Paris, "
                                        + "qui la relit avant toute publication.",
                                "Délai de relecture annoncé : " + delay + "."),
                        CompanyOfferValidators.details(offer), null, null, null));
    }

    /** Qui reçoit les candidatures : SCHOOL ou DIRECT ; absent = null (traité comme direct) ; autre valeur : 400. */
    static String routing(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String v = value.trim().toUpperCase(Locale.ROOT);
        if (!CompanySpaceOffer.ROUTING_SCHOOL.equals(v) && !CompanySpaceOffer.ROUTING_DIRECT.equals(v)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        return v;
    }

    /** Formations visées : slugs visibles, dédoublonnés, au plus {@link #MAX_PROGRAMS} (slug inconnu : ignoré). */
    private List<CompanySpaceProgram> resolvePrograms(List<String> slugs) {
        if (slugs == null) {
            return List.of();
        }
        if (slugs.size() > 20) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        LinkedHashSet<CompanySpaceProgram> programs = new LinkedHashSet<>();
        for (String slug : slugs) {
            if (slug == null || slug.isBlank()) continue;
            programRepository.findBySlug(slug.trim()).filter(CompanySpaceProgram::isVisible).ifPresent(programs::add);
            if (programs.size() == MAX_PROGRAMS) break;
        }
        return List.copyOf(programs);
    }

    private static int contractRank(ContractType type) {
        int i = FIRST_CONTRACTS.indexOf(type.getLabel().trim().toLowerCase(Locale.ROOT));
        return i < 0 ? FIRST_CONTRACTS.size() : i;
    }

    /** Lot 15.6 : types de contrat actifs, proposés au formulaire de dépôt (jamais en dur côté site). */
    public record ContractTypeOption(UUID id, String label, String code) {
    }

    @Transactional(readOnly = true)
    public List<ContractTypeOption> activeContractTypes() {
        return contractTypeRepository.findByActive(true).stream()
                .filter(t -> !UNKNOWN_CONTRACT.equals(t.getLabel().trim().toLowerCase(Locale.ROOT)))
                .sorted(java.util.Comparator.comparingInt(CompanyOfferService::contractRank)
                        .thenComparing(ContractType::getLabel, String.CASE_INSENSITIVE_ORDER))
                .map(t -> new ContractTypeOption(t.getId(), t.getLabel(), t.getCode()))
                .toList();
    }

    /**
     * Suggestion de formations (§19, sans IA externe) : les mots-clés de chaque formation visible sont cherchés dans
     * l'intitulé (3 points) et le texte du poste (1 point). Au plus 3 formations, à partir de 2 points.
     */
    @Transactional(readOnly = true)
    public List<ProgramSuggestion> suggestPrograms(SuggestForm form, String clientIp) {
        if (!rateLimiter.tryAcquire("company-space-suggest:ip:" + clientIp, 120, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String title = form == null || form.title() == null ? "" : form.title();
        String text = form == null || form.text() == null ? "" : form.text();
        if (title.length() > 600 || text.length() > 10_000) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        OfferMatchingService.OfferWords words = OfferMatchingService.OfferWords.of(title, text);
        return programRepository.findAll().stream()
                .filter(CompanySpaceProgram::isVisible)
                .filter(p -> p.getOfferKeywords() != null && !p.getOfferKeywords().isBlank())
                .map(p -> new ProgramSuggestion(p.getSlug(), p.displayName(),
                        matchingService.keywordScore(words, OfferMatchingService.phrases(List.of(p))).score()))
                .filter(s -> s.score() >= OfferMatchingService.RELEVANT)
                .sorted((a, b) -> b.score() != a.score() ? Integer.compare(b.score(), a.score())
                        : a.name().compareToIgnoreCase(b.name()))
                .limit(3)
                .toList();
    }

    // ─── Lot 15.6 : page « Mes offres » (accès valable) ────────────────────────────────

    /** Une offre de l'entreprise, vue par elle : statut, motif de refus, et tout ce qu'il faut pour « Dupliquer ». */
    public record MyOffer(UUID id, String status, String title, LocalDate startDate, String location, String rhythm,
            String remoteWork, String missions, String candidateProfile, String salary, String applyEmail,
            UUID contractTypeId, String contractTypeLabel, List<String> programSlugs, List<String> programNames,
            boolean programsUnknown, Instant createdAt, Instant decidedAt, String refusalReason, Instant filledAt,
            boolean editable, boolean canMarkFilled, String candidateRouting) {
    }

    /** Une demande envoyée par l'entreprise (profil complet ou mise en relation). */
    public record MyRequest(UUID id, String programName, String studentInitials, Instant createdAt, boolean handled) {
    }

    public record MySpace(List<MyOffer> offers, List<MyRequest> requests) {
    }

    /** Offres et demandes de CETTE fiche seulement (celle du cookie) : jamais celles d'une autre entreprise. */
    @Transactional(readOnly = true)
    public MySpace mySpace(CompanySpaceCompany company) {
        List<MyOffer> offers = offerRepository.findByCompanyIdOrderByCreatedAtDesc(company.getId()).stream()
                .filter(o -> o.getConfirmedAt() != null)
                .map(CompanyOfferService::toMyOffer)
                .toList();
        List<MyRequest> requests = requestRepository.findByCompanyAccountIdOrderByCreatedAtDesc(company.getId()).stream()
                .map(r -> new MyRequest(r.getId(), r.getProgram() != null ? r.getProgram().displayName() : null,
                        r.getStudent() != null ? CompanySpaceService.cardName(r.getStudent()) : null,
                        r.getCreatedAt(), r.getStatus() == CompanySpaceRequest.Status.HANDLED))
                .toList();
        return new MySpace(offers, requests);
    }

    /**
     * Modification par l'entreprise : possible tant que l'offre est en relecture (statut PENDING), sinon 409.
     * Mêmes règles de validation que le dépôt. Une offre d'une autre fiche répond 404, comme si elle n'existait pas.
     */
    @Transactional
    public MyOffer updateMyOffer(CompanySpaceCompany company, UUID id, DepositForm form) {
        CompanySpaceOffer offer = ownOffer(company, id);
        if (offer.getStatus() != CompanySpaceOffer.Status.PENDING) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_SPACE_OFFER_DECIDED);
        }
        String title = text(form.title(), MAX_TITLE, true);
        String location = text(form.location(), MAX_LOCATION, true);
        String rhythm = text(form.rhythm(), MAX_RHYTHM, true);
        String missions = text(form.missions(), MAX_LONG_TEXT, false);
        String candidateProfile = text(form.candidateProfile(), MAX_LONG_TEXT, false);
        String salary = text(form.salary(), MAX_SALARY, false);
        LocalDate start = startDate(form.startDate());
        String remote = form.remoteWork() == null ? null : form.remoteWork().trim().toUpperCase(Locale.ROOT);
        ContractType contractType = form.contractTypeId() == null ? null
                : contractTypeRepository.findById(form.contractTypeId())
                        .filter(t -> Boolean.TRUE.equals(t.getActive())).orElse(null);
        boolean unknown = Boolean.TRUE.equals(form.programsUnknown());
        List<CompanySpaceProgram> programs = resolvePrograms(form.programSlugs());
        if (title == null || title.length() < 5 || location == null || rhythm == null || missions == null
                || candidateProfile == null || start == null || contractType == null
                || remote == null || !REMOTE_VALUES.contains(remote) || (programs.isEmpty() && !unknown)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        // Corrections du 22/12 : adresse de candidature obligatoire (plus de repli muet sur l'adresse du contact).
        String applyEmail = form.applyEmail() == null ? "" : form.applyEmail().trim().toLowerCase(Locale.ROOT);
        if (applyEmail.length() > 320 || !EMAIL.matcher(applyEmail).matches()) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        String routing = routing(form.candidateRouting());
        offer.setTitle(title);
        offer.setStartDate(start);
        offer.setLocation(location);
        offer.setRhythm(rhythm);
        offer.setRemoteWork(remote);
        offer.setMissions(missions);
        offer.setCandidateProfile(candidateProfile);
        offer.setSalary(salary);
        offer.setApplyEmail(applyEmail);
        offer.setCandidateRouting(routing);
        offer.setContractType(contractType);
        offer.setProgramsUnknown(unknown && programs.isEmpty());
        offer.getPrograms().clear();
        offer.getPrograms().addAll(programs);
        offer.setProgram(programs.isEmpty() ? null : programs.get(0));
        offer.setUpdatedAt(Instant.now());
        return toMyOffer(offer);
    }

    /**
     * « Poste pourvu » : l'entreprise retire elle-même son offre publiée des « Offres d'emploi ». Possible une seule
     * fois, sur une offre validée et publiée seulement, sinon 409. Journal d'audit (ligne visible au back-office).
     */
    @Transactional
    public MyOffer markFilled(CompanySpaceCompany company, UUID id) {
        CompanySpaceOffer offer = ownOffer(company, id);
        if (offer.getStatus() != CompanySpaceOffer.Status.APPROVED || offer.getJobOffer() == null
                || offer.getFilledAt() != null) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_SPACE_OFFER_DECIDED);
        }
        Instant now = Instant.now();
        offer.getJobOffer().setActive(false);
        offer.setFilledAt(now);
        offer.setUpdatedAt(now);
        audit(null, offer, "Espace entreprise : offre « " + offer.getTitle() + " » de "
                + offer.getCompany().getCompanyName() + " marquée « Poste pourvu » par l'entreprise (offre retirée)");
        return toMyOffer(offer);
    }

    /** L'offre `id` si et seulement si elle appartient à cette fiche et que son e-mail est prouvé, sinon 404. */
    private CompanySpaceOffer ownOffer(CompanySpaceCompany company, UUID id) {
        return offerRepository.findById(id)
                .filter(o -> o.getConfirmedAt() != null && o.getCompany().getId().equals(company.getId()))
                .orElseThrow(CompanySpaceSettingsService::notFound);
    }

    private static MyOffer toMyOffer(CompanySpaceOffer o) {
        List<CompanySpaceProgram> programs = o.getPrograms().isEmpty() && o.getProgram() != null
                ? List.of(o.getProgram()) : List.copyOf(o.getPrograms());
        return new MyOffer(o.getId(), o.getStatus().name(), o.getTitle(), o.getStartDate(), o.getLocation(),
                o.getRhythm(), o.getRemoteWork(), o.getMissions(), o.getCandidateProfile(), o.getSalary(),
                o.getApplyEmail(), o.getContractType() != null ? o.getContractType().getId() : null,
                o.getContractType() != null ? o.getContractType().getLabel() : null,
                programs.stream().map(CompanySpaceProgram::getSlug).toList(),
                programs.stream().map(CompanySpaceProgram::displayName).toList(), o.isProgramsUnknown(),
                o.getCreatedAt(), o.getDecidedAt(), o.getRefusalReason(), o.getFilledAt(),
                o.getStatus() == CompanySpaceOffer.Status.PENDING,
                o.getStatus() == CompanySpaceOffer.Status.APPROVED && o.getJobOffer() != null && o.getFilledAt() == null,
                o.getCandidateRouting());
    }

    // ─── Back-office : file « Offres à valider » ──────────────────────────────────────

    @Transactional(readOnly = true)
    public Queue queue(String status) {
        CompanySpaceOffer.Status s = parseStatus(status);
        List<CompanySpaceOffer> offers = offerRepository.findQueue(s, s == CompanySpaceOffer.Status.PENDING
                ? PageRequest.of(0, 1000) : PageRequest.of(0, DECIDED_PAGE));
        return new Queue(offers.stream().map(CompanyOfferService::toDto).toList(),
                offerRepository.countByStatusAndConfirmedAtIsNotNull(CompanySpaceOffer.Status.PENDING),
                validators.canDecide(currentUser()), schoolEmail(currentUser()));
    }

    /** Adresse d'ITIC Paris qui reçoit les candidatures présélectionnées : celle des Réglages, sinon celle du valideur. */
    private String schoolEmail(User user) {
        String configured = settingsService.getOrCreate().getNotificationEmail();
        return configured != null && !configured.isBlank() ? configured.trim().toLowerCase(Locale.ROOT)
                : user == null ? null : user.getEmail();
    }

    /** Pastille : offres à valider, pour les valideurs seulement (0 pour les autres). */
    @Transactional(readOnly = true)
    public long pendingCountForCurrentUser() {
        return validators.isValidator(currentUser())
                ? offerRepository.countByStatusAndConfirmedAtIsNotNull(CompanySpaceOffer.Status.PENDING) : 0;
    }

    /** Relecture : l'équipe corrige l'offre avant de décider (journal d'audit). */
    @Transactional
    public AdminOffer update(UUID id, EditForm form) {
        User actor = requireDecider();
        CompanySpaceOffer offer = pendingForDecision(id);
        applyEdits(offer, form);
        offer.setUpdatedAt(Instant.now());
        audit(actor, offer, "Espace entreprise : offre « " + offer.getTitle() + " » de " + offer.getCompany().getCompanyName()
                + " modifiée avant validation");
        return toDto(offer);
    }

    /**
     * Validation : l'offre (avec les dernières corrections) est publiée dans « Offres d'emploi » ; candidat visé :
     * message dans son fil et e-mail ; e-mail de confirmation à l'entreprise.
     */
    @Transactional
    public AdminOffer approve(UUID id, ApproveForm form) {
        User actor = requireDecider();
        CompanySpaceOffer offer = pendingForDecision(id);
        applyEdits(offer, new EditForm(form.title(), form.description(), form.location(), form.startDate(),
                form.programId(), form.programIds(), form.contractTypeId(), form.rhythm(), form.remoteWork(),
                form.missions(), form.candidateProfile(), form.salary()));
        // Type de contrat : celui du formulaire, sinon celui déjà choisi par l'entreprise (dépôt direct, lot 15.6).
        ContractType contractType = offer.getContractType();
        String applyEmail = form.applyEmail() != null && !form.applyEmail().isBlank()
                ? form.applyEmail().trim().toLowerCase(Locale.ROOT)
                : offer.isSchoolRouted() ? schoolEmail(actor)
                : offer.getApplyEmail();
        applyEmail = applyEmail == null ? "" : applyEmail;
        CompanySpaceCompany company = offer.getCompany();
        String companyName = cut(company.getCompanyName(), 100);
        if (contractType == null || applyEmail.length() > 320 || !EMAIL.matcher(applyEmail).matches()
                || offer.getTitle().length() < 5 || companyName.length() < 2) {
            throw publishInvalid();
        }
        // Lot 15.6 : « Je ne sais pas, l'équipe choisira » — au moins une formation avant la publication, sinon 400.
        List<UUID> programIds = offer.getPrograms().isEmpty()
                ? (offer.getProgram() != null ? List.of(offer.getProgram().getId()) : List.<UUID>of())
                : offer.getPrograms().stream().map(CompanySpaceProgram::getId).toList();
        if (programIds.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_PROGRAM_REQUIRED);
        }
        // Présélection par l'école : l'offre garde l'adresse de l'entreprise, à qui l'équipe enverra les profils ;
        // seule l'offre publiée porte l'adresse d'ITIC Paris.
        if (!offer.isSchoolRouted()) {
            offer.setApplyEmail(applyEmail);
        }
        Instant now = Instant.now();

        JobOffer job = new JobOffer();
        job.setTitle(offer.getTitle());
        job.setCompany(companyName);
        job.setDescription(publishedDescription(offer));
        job.setLocation(offer.getLocation());
        job.setContractType(contractType);
        job.setEmailCandidature(applyEmail);
        job.setActive(true);
        job.setDraft(false);
        job.setStaffPublishedAt(now);
        job.setCreatedBy(actor);
        // Écrite tout de suite : une contrainte non respectée échoue ici, avant tout e-mail.
        JobOffer saved = jobOfferRepository.saveAndFlush(job);
        auditLogService.log(AuditAction.JOB_OFFER_CREATED, actor, "JOB_OFFER", saved.getId(),
                saved.getTitle() + " — " + saved.getCompany() + " (Espace entreprise)");
        Set<UUID> added = offerProgramService.setManualPrograms(saved.getId(), programIds);
        offerAlertService.enqueue(saved, added);

        offer.setStatus(CompanySpaceOffer.Status.APPROVED);
        offer.setDecidedAt(now);
        offer.setDecidedBy(actor);
        offer.setJobOffer(saved);
        offer.setUpdatedAt(now);
        audit(actor, offer, "Espace entreprise : offre « " + offer.getTitle() + " » de " + company.getCompanyName()
                + " validée et publiée" + (offer.getStudent() != null ? " (proposée à un candidat)" : ""));

        offerRepository.flush();

        String offerUrl = frontendUrl + "/student/offres?offre=" + saved.getId();
        Student student = offer.getStudent();
        boolean delivered = student != null
                && conversationService.postCompanyOffer(student, actor, company, studentMessage(offer, offerUrl));
        if (delivered) {
            notificationEmailService.sendCompanySpaceOfferMail(student.getEmail(),
                    company.getCompanyName() + " vous propose une offre",
                    new OfferMail(CompanyOfferValidators.KICKER, "Une entreprise vous propose une offre", student.getFirstName(),
                            List.of(company.getCompanyName() + " a vu votre profil dans l'Espace entreprise d'ITIC Paris et vous "
                                    + "propose une offre, relue par l'équipe du Pôle Entreprises. Vous la retrouvez dans votre "
                                    + "messagerie et dans « Offres d'emploi »."),
                            CompanyOfferValidators.details(offer), null, offerUrl, "Voir l'offre →"));
        }
        notificationEmailService.sendCompanySpaceOfferMail(company.getEmail(), "Votre offre est publiée : " + offer.getTitle(),
                new OfferMail(CompanyOfferValidators.KICKER, "Votre offre est publiée", company.getContactName(),
                        List.of("L'équipe du Pôle Entreprises a validé votre offre : elle est maintenant visible des étudiants "
                                        + "d'ITIC Paris" + (offer.getProgram() != null ? " de la formation visée" : "") + ".",
                                delivered ? "Elle a aussi été transmise au candidat à qui vous l'avez proposée."
                                        : offer.isSchoolRouted()
                                        ? "L'équipe présélectionne les candidats et vous envoie les profils retenus à l'adresse "
                                                + "que vous avez indiquée."
                                        : "Les candidatures arrivent à l'adresse indiquée dans l'offre."),
                        CompanyOfferValidators.details(offer), null, null, null));
        return toDto(offer);
    }

    /** Refus : jamais publiée ; e-mail à l'entreprise, avec le motif s'il y en a un. */
    @Transactional
    public AdminOffer refuse(UUID id, RefuseForm form) {
        User actor = requireDecider();
        CompanySpaceOffer offer = pendingForDecision(id);
        String reason = text(form == null ? null : form.reason(), MAX_REASON, false);
        Instant now = Instant.now();
        offer.setStatus(CompanySpaceOffer.Status.REFUSED);
        offer.setRefusalReason(reason);
        offer.setDecidedAt(now);
        offer.setDecidedBy(actor);
        offer.setUpdatedAt(now);
        CompanySpaceCompany company = offer.getCompany();
        audit(actor, offer, "Espace entreprise : offre « " + offer.getTitle() + " » de " + company.getCompanyName() + " refusée");
        offerRepository.flush();
        notificationEmailService.sendCompanySpaceOfferMail(company.getEmail(), "Votre offre n'a pas été retenue : " + offer.getTitle(),
                new OfferMail(CompanyOfferValidators.KICKER, "Votre offre n'a pas été retenue", company.getContactName(),
                        List.of("L'équipe du Pôle Entreprises a relu votre offre et ne la publiera pas.",
                                reason != null ? "Le motif indiqué par l'équipe :" : "Pour en savoir plus, contactez le Pôle Entreprises."),
                        CompanyOfferValidators.details(offer), reason, null, null));
        return toDto(offer);
    }

    // ─── Réglages : valideurs et plafond ──────────────────────────────────────────────

    @Transactional(readOnly = true)
    public OfferSettings offerSettings() {
        CompanySpaceSettings s = settingsService.getOrCreate();
        List<User> staff = userRepository.findActiveStaff();
        Set<String> titles = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        staff.stream().filter(Advisor.class::isInstance).map(u -> ((Advisor) u).getJobTitle())
                .filter(t -> t != null && !t.isBlank()).map(String::trim).forEach(titles::add);
        return new OfferSettings(
                CompanyOfferValidators.parseRoles(s.getOfferValidatorRoles()).stream().map(Enum::name).sorted().toList(),
                s.getOfferValidatorJobTitles() == null ? List.of()
                        : s.getOfferValidatorJobTitles().lines().map(String::trim).filter(t -> !t.isEmpty()).toList(),
                validatorRepository.findAll().stream().map(CompanySpaceOfferValidator::getUserId).toList(),
                s.getOfferDailyCap(),
                staff.stream().map(CompanyOfferService::member).toList(),
                List.copyOf(titles),
                validators.validators().stream().map(CompanyOfferService::member).toList());
    }

    /** Admins seulement (contrôlé par le contrôleur). Valeurs hors bornes : 400, rien n'est enregistré. */
    @Transactional
    public OfferSettings updateOfferSettings(OfferSettingsForm f) {
        CompanySpaceSettings s = settingsService.getOrCreate();
        User actor = currentUser();
        List<String> changes = new ArrayList<>();
        if (f.roles() != null) {
            Set<RoleEnum> roles = new LinkedHashSet<>();
            for (String r : f.roles()) {
                try {
                    RoleEnum role = RoleEnum.valueOf(r == null ? "" : r.trim());
                    if (!CompanyOfferValidators.STAFF_ROLES.contains(role)) throw invalidValidators();
                    roles.add(role);
                } catch (IllegalArgumentException e) {
                    throw invalidValidators();
                }
            }
            String stored = roles.isEmpty() ? null : roles.stream().map(Enum::name).sorted().collect(Collectors.joining(","));
            if (!Objects.equals(stored, s.getOfferValidatorRoles())) {
                s.setOfferValidatorRoles(stored);
                changes.add("rôles : " + (stored == null ? "aucun" : stored));
            }
        }
        if (f.jobTitles() != null) {
            Set<String> titles = new LinkedHashSet<>();
            for (String t : f.jobTitles()) {
                String v = t == null ? "" : t.trim().replaceAll("\\s+", " ");
                if (v.length() > MAX_JOB_TITLE) throw invalidValidators();
                if (!v.isEmpty()) titles.add(v);
            }
            if (titles.size() > 30) throw invalidValidators();
            String stored = titles.isEmpty() ? null : String.join("\n", titles);
            if (!Objects.equals(stored, s.getOfferValidatorJobTitles())) {
                s.setOfferValidatorJobTitles(stored);
                changes.add("fonctions : " + (stored == null ? "aucune" : String.join(", ", titles)));
            }
        }
        if (f.validatorIds() != null) {
            Set<UUID> ids = new LinkedHashSet<>(f.validatorIds());
            ids.remove(null);
            if (ids.size() > 100) throw invalidValidators();
            for (UUID id : ids) {
                User u = userRepository.findById(id).orElseThrow(this::invalidValidators);
                if (!u.isActive() || u.getRole() == null || !CompanyOfferValidators.STAFF_ROLES.contains(u.getRole().getName())) {
                    throw invalidValidators();
                }
            }
            Set<UUID> current = validatorRepository.findAll().stream().map(CompanySpaceOfferValidator::getUserId)
                    .collect(Collectors.toSet());
            if (!current.equals(ids)) {
                validatorRepository.deleteAllInBatch();
                validatorRepository.saveAll(ids.stream().map(CompanySpaceOfferValidator::new).toList());
                changes.add(ids.size() + " personne(s) nommée(s)");
            }
        }
        if (f.dailyCap() != null && f.dailyCap() != s.getOfferDailyCap()) {
            if (f.dailyCap() < 1 || f.dailyCap() > MAX_CAP) throw invalidValidators();
            changes.add("plafond " + s.getOfferDailyCap() + " → " + f.dailyCap() + " offre(s) par jour");
            s.setOfferDailyCap(f.dailyCap());
        }
        if (!changes.isEmpty()) {
            s.setUpdatedAt(Instant.now());
            settingsRepository.save(s);
            auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, null,
                    "Espace entreprise : validation des offres modifiée (" + String.join(" ; ", changes) + ")");
        }
        return offerSettings();
    }

    // ─── RGPD de l'étudiant ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<GdprDataExportDto.CompanySpaceOfferData> exportFor(Student student) {
        return offerRepository.findByStudent(student.getId()).stream()
                .map(o -> new GdprDataExportDto.CompanySpaceOfferData(o.getCreatedAt(), o.getCompany().getCompanyName(),
                        o.getTitle(), o.getStatus().name()))
                .toList();
    }

    /** Anonymisation : les offres proposées à l'étudiant ne le désignent plus. */
    @Transactional
    public void detachStudent(Student student) {
        offerRepository.detachStudent(student.getId());
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    private User requireDecider() {
        User actor = currentUser();
        if (!validators.canDecide(actor)) {
            throw new AppException(HttpStatus.FORBIDDEN, MessageKey.COMPANY_SPACE_OFFER_NOT_VALIDATOR);
        }
        return actor;
    }

    /** Offre en attente, e-mail prouvé, verrouillée le temps de la décision (deux valideurs à la fois : un seul passe). */
    private CompanySpaceOffer pendingForDecision(UUID id) {
        CompanySpaceOffer offer = offerRepository.findForDecision(id)
                .filter(o -> o.getConfirmedAt() != null)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        if (offer.getStatus() != CompanySpaceOffer.Status.PENDING) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_SPACE_OFFER_DECIDED);
        }
        return offer;
    }

    private void applyEdits(CompanySpaceOffer offer, EditForm f) {
        if (f.title() != null) {
            String t = text(f.title(), MAX_TITLE, true);
            if (t == null || t.length() < 5) throw publishInvalid();
            offer.setTitle(t);
        }
        if (f.description() != null) {
            offer.setDescription(text(f.description(), MAX_DESCRIPTION, false));
        }
        if (f.location() != null) {
            String l = text(f.location(), MAX_LOCATION, true);
            if (l == null) throw publishInvalid();
            offer.setLocation(l);
        }
        if (f.startDate() != null) {
            LocalDate d = startDate(f.startDate());
            if (d == null) throw publishInvalid();
            offer.setStartDate(d);
        }
        if (f.programId() != null) {
            offer.setProgram(programRepository.findById(f.programId()).orElseThrow(this::publishInvalid));
        }
        // Lot 15.6 : formations (ajout/retrait au back-office) et nouveaux champs du poste.
        if (f.programIds() != null) {
            if (f.programIds().size() > MAX_PROGRAMS) throw publishInvalid();
            LinkedHashSet<CompanySpaceProgram> programs = new LinkedHashSet<>();
            for (UUID id : f.programIds()) {
                if (id == null) continue;
                programs.add(programRepository.findById(id).orElseThrow(this::publishInvalid));
            }
            offer.getPrograms().clear();
            offer.getPrograms().addAll(programs);
            offer.setProgram(programs.isEmpty() ? null : programs.iterator().next());
            if (!programs.isEmpty()) {
                offer.setProgramsUnknown(false);
            }
        }
        if (f.contractTypeId() != null) {
            offer.setContractType(contractTypeRepository.findById(f.contractTypeId()).orElseThrow(this::publishInvalid));
        }
        if (f.rhythm() != null) {
            offer.setRhythm(text(f.rhythm(), MAX_RHYTHM, false));
        }
        if (f.remoteWork() != null) {
            String r = f.remoteWork().trim().toUpperCase(Locale.ROOT);
            if (r.isEmpty()) {
                offer.setRemoteWork(null);
            } else if (REMOTE_VALUES.contains(r)) {
                offer.setRemoteWork(r);
            } else {
                throw publishInvalid();
            }
        }
        if (f.missions() != null) {
            offer.setMissions(text(f.missions(), MAX_LONG_TEXT, false));
        }
        if (f.candidateProfile() != null) {
            offer.setCandidateProfile(text(f.candidateProfile(), MAX_LONG_TEXT, false));
        }
        if (f.salary() != null) {
            offer.setSalary(text(f.salary(), MAX_SALARY, false));
        }
    }

    /**
     * Texte de l'offre publiée : missions (ou description pour les offres d'avant le lot 15.6), profil recherché,
     * rythme, télétravail, rémunération, puis la date de démarrage et les formations visées.
     */
    static String publishedDescription(CompanySpaceOffer offer) {
        StringBuilder sb = new StringBuilder();
        String body = offer.getMissions() != null && !offer.getMissions().isBlank() ? offer.getMissions().trim()
                : offer.getDescription() != null && !offer.getDescription().isBlank() ? offer.getDescription().trim() : null;
        if (body != null) {
            sb.append(body).append("\n\n");
        } else {
            sb.append("Offre déposée par ").append(offer.getCompany().getCompanyName())
                    .append(" dans l'Espace entreprise d'ITIC Paris.\n\n");
        }
        if (offer.getCandidateProfile() != null && !offer.getCandidateProfile().isBlank()) {
            sb.append("Profil recherché :\n").append(offer.getCandidateProfile().trim()).append("\n\n");
        }
        if (offer.getRhythm() != null && !offer.getRhythm().isBlank()) {
            sb.append("Rythme : ").append(offer.getRhythm().trim()).append('\n');
        }
        if (offer.getRemoteWork() != null) {
            sb.append("Lieu de travail : ").append(CompanyOfferValidators.remoteLabel(offer.getRemoteWork())).append('\n');
        }
        if (offer.getSalary() != null && !offer.getSalary().isBlank()) {
            sb.append("Rémunération : ").append(offer.getSalary().trim()).append('\n');
        }
        if (offer.isSchoolRouted()) {
            sb.append("Candidatures : présélection par le Pôle Entreprises d'ITIC Paris\n");
        }
        sb.append("Démarrage : ").append(offer.getStartDate().format(FR_DATE));
        if (!offer.getPrograms().isEmpty()) {
            sb.append("\nFormation(s) visée(s) : ").append(offer.getPrograms().stream()
                    .map(CompanySpaceProgram::displayName).collect(Collectors.joining(", ")));
        } else if (offer.getProgram() != null) {
            sb.append("\nFormation visée : ").append(offer.getProgram().fullName());
        }
        return sb.toString();
    }

    /** Taille maximale du message, en octets : la colonne fait 4 000 et la base de prod (SQL_ASCII) compte des octets. */
    static final int MESSAGE_MAX_BYTES = 3900;

    /**
     * Message du fil de l'étudiant. La description est raccourcie (« … ») pour tenir dans {@link #MESSAGE_MAX_BYTES}
     * octets UTF-8 (un « é » en vaut 2, un emoji 4), sans jamais couper un caractère en deux.
     */
    static String studentMessage(CompanySpaceOffer offer, String offerUrl) {
        String head = "Offre proposée par " + offer.getCompany().getCompanyName() + " (relue par l'équipe) : "
                + offer.getTitle() + "\nDémarrage : " + offer.getStartDate().format(FR_DATE) + " · Lieu : " + offer.getLocation();
        String tail = "\n\nVoir l'offre et postuler : " + offerUrl;
        String description = offer.getDescription() == null || offer.getDescription().isBlank() ? ""
                : "\n\n" + offer.getDescription().trim();
        int room = MESSAGE_MAX_BYTES - utf8(head) - utf8(tail);
        if (utf8(description) > room) {
            description = fitUtf8(description, room - utf8("…")) + "…";
        }
        return head + description + tail;
    }

    private static int utf8(String s) {
        return s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
    }

    /** Début de `s` tenant dans `maxBytes` octets UTF-8, coupé entre deux caractères (jamais au milieu d'un emoji). */
    static String fitUtf8(String s, int maxBytes) {
        int bytes = 0;
        int i = 0;
        while (i < s.length()) {
            int cp = s.codePointAt(i);
            int n = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
            if (bytes + n > maxBytes) break;
            bytes += n;
            i += Character.charCount(cp);
        }
        return s.substring(0, i);
    }

    private static AdminOffer toDto(CompanySpaceOffer o) {
        CompanySpaceCompany c = o.getCompany();
        Student s = o.getStudent();
        User d = o.getDecidedBy();
        List<CompanySpaceProgram> programs = o.getPrograms().isEmpty() && o.getProgram() != null
                ? List.of(o.getProgram()) : List.copyOf(o.getPrograms());
        return new AdminOffer(o.getId(), o.getStatus().name(), o.getTitle(), o.getDescription(), o.getLocation(),
                o.getStartDate(), o.getProgram() != null ? o.getProgram().getId() : null,
                o.getProgram() != null ? o.getProgram().shortName() : null, c.getId(), c.getCompanyName(),
                c.getContactName(), c.getEmail(), c.getPhone(), s != null ? s.getId() : null,
                s != null ? s.getFirstName() + " " + s.getLastName() : null,
                s != null && s.getPromotion() != null ? s.getPromotion().getName() : null, o.getCreatedAt(), o.getDecidedAt(),
                d != null && !d.isAnonymized() ? d.getFirstName() + " " + d.getLastName() : (d != null ? "Compte supprimé" : null),
                o.getRefusalReason(), o.getJobOffer() != null ? o.getJobOffer().getId() : null,
                programs.stream().map(CompanySpaceProgram::getId).toList(),
                programs.stream().map(CompanySpaceProgram::displayName).toList(), o.isProgramsUnknown(),
                o.getContractType() != null ? o.getContractType().getId() : null,
                o.getContractType() != null ? o.getContractType().getLabel() : null,
                o.getRhythm(), o.getRemoteWork(), o.getMissions(), o.getCandidateProfile(), o.getSalary(),
                o.getApplyEmail(), o.getFilledAt(), o.getCandidateRouting());
    }

    private static StaffMember member(User u) {
        return new StaffMember(u.getId(), u.getFirstName() + " " + u.getLastName(),
                u.getRole() != null ? u.getRole().getName().name() : null,
                u instanceof Advisor a && a.getJobTitle() != null && !a.getJobTitle().isBlank() ? a.getJobTitle().trim() : null);
    }

    private static CompanySpaceOffer.Status parseStatus(String status) {
        try {
            return status == null || status.isBlank() ? CompanySpaceOffer.Status.PENDING
                    : CompanySpaceOffer.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
    }

    /** Date de démarrage : aujourd'hui ou plus tard, dans les deux ans (sinon null). */
    private static LocalDate startDate(String value) {
        try {
            LocalDate d = value == null ? null : LocalDate.parse(value.trim());
            LocalDate today = LocalDate.now(PARIS);
            return d == null || d.isBefore(today) || d.isAfter(today.plusYears(2)) ? null : d;
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** Texte nettoyé ; vide → null ; trop long → 400 (requis : null si vide). */
    private static String text(String value, int max, boolean required) {
        String v = value == null ? "" : value.replace("\r\n", "\n").strip();
        if (v.isEmpty()) {
            return null;
        }
        if (v.codePointCount(0, v.length()) > max) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_PUBLISH_INVALID);
        }
        return v;
    }

    private static String cut(String value, int max) {
        String v = value == null ? "" : value.trim();
        return v.length() <= max ? v : v.substring(0, max - 1) + "…";
    }

    private AppException publishInvalid() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_PUBLISH_INVALID);
    }

    private AppException invalidValidators() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_VALIDATORS_INVALID);
    }

    private User currentUser() {
        return userRepository.findById(SecurityContextHelper.currentUserId()).orElseThrow(() ->
                new AppException(HttpStatus.UNAUTHORIZED, MessageKey.ACCESS_DENIED));
    }

    private void audit(User actor, CompanySpaceOffer offer, String description) {
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, offer.getId(), description);
    }
}
