package com.itic.paris.platform.company.service;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceAccessToken;
import com.itic.paris.platform.company.model.CompanySpaceBlockedIdentity;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceProfileView;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceAccessTokenRepository;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProfileViewRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.gdpr.dto.GdprDataExportDto;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Lot 15.2 : accès des entreprises aux profils complets.
 * <ul>
 *   <li>Formulaire court à deux choix (« J'ai un poste à pourvoir » / « Je veux juste voir les profils »), case
 *   d'usage des CV obligatoire, champ piège et limites de débit par adresse IP et par e-mail.</li>
 *   <li>Même e-mail = même fiche entreprise (jamais de doublon). Une fiche connue n'est mise à jour, et une offre
 *   n'est signalée à l'équipe, qu'à l'ouverture du lien : l'e-mail est alors prouvé.</li>
 *   <li>Lien magique par e-mail, valable N jours (réglable) : jeton aléatoire de 256 bits, seul son hachage SHA-256
 *   est gardé ; expirable et révocable depuis le back-office.</li>
 *   <li>Chaque ouverture d'un profil complet ou d'un CV est enregistrée (entreprise, étudiant, date).</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class CompanyAccessService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern NAF = Pattern.compile("^\\d{2}\\.\\d{2}[A-Z]$");
    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final DateTimeFormatter FR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRANCE);
    /** La dernière visite n'est réécrite qu'une fois par heure (pas d'écriture à chaque page). */
    private static final Duration VISIT_PRECISION = Duration.ofHours(1);
    private static final String AUDIT_TARGET = "COMPANY_SPACE";
    /** Une consultation par entreprise, étudiant et type au plus par heure (rechargements, retours sur l'onglet). */
    private static final Duration VIEW_DEDUP = Duration.ofHours(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    public enum Choice { OFFER, PROFILES }

    /**
     * Formulaire public. website : champ piège (rempli = robot) ; formElapsedMs : durée de saisie mesurée par le site
     * (moins de 3 s = robot, absente = ancienne version du site, acceptée). offer* : seulement pour le choix OFFER.
     */
    public record AccessForm(String choice, String company, String siret, String headcount, String nafCode, String idcc,
                             String contactName, String email, String phone, Boolean termsAccepted, String website,
                             String offerTitle, String offerProgramSlug, String offerStartDate, String offerLocation,
                             String offerDescription, Long formElapsedMs,
                             // Lot 15.6 : formulaire d'offre complet (facultatif, envoyé par le nouveau panneau).
                             List<String> offerProgramSlugs, Boolean offerProgramsUnknown, UUID offerContractTypeId,
                             String offerRhythm, String offerRemote, String offerMissions, String offerProfile,
                             String offerSalary, String offerApplyEmail,
                             // Lot 15.8 (point 5) : offre déposée depuis un profil (« J'ai un poste à pourvoir »).
                             UUID offerStudentId,
                             // Corrections du 22/12 : SCHOOL ou DIRECT (qui reçoit les candidatures).
                             String offerCandidateRouting) {
    }

    /** Ce que le navigateur sait de son accès (préremplissage de « Ce profil m'intéresse »). */
    /** photosVisible (corrections du 22/12) : l'entreprise a déjà proposé une offre, les photos des cartes sont nettes. */
    public record AccessInfo(boolean active, String companyName, String contactName, String email, String phone,
                             Instant expiresAt, boolean photosVisible) {
        static final AccessInfo NONE = new AccessInfo(false, null, null, null, null, null, false);
    }

    /** Accès ouvert : le jeton brut (pour le cookie) et ce qu'on montre à l'entreprise. */
    public record Opened(String token, AccessInfo info) {
    }

    /** Coordonnées d'un formulaire, appliquées à une fiche existante seulement à l'ouverture du lien. */
    record Details(String companyName, String contactName, String phone, String siret, String headcount, String nafCode,
                   String idcc) {
    }

    /** blocked / blockedAt / approvedAt : lot 15.4 (approvedAt null : aucune demande encore accordée). */
    public record AdminCompany(UUID id, String companyName, String contactName, String email, String phone, String siret,
                               String headcount, String nafCode, String idcc, Instant createdAt, Instant lastVisitAt,
                               Instant accessExpiresAt, long profileViews, long cvViews, long offers, boolean blocked,
                               Instant blockedAt, Instant approvedAt) {
    }

    /**
     * Lot 15.4 : demande d'accès en attente de validation par ITIC. firstRequest : l'entreprise n'a encore jamais eu
     * d'accès. Coordonnées : celles du formulaire (pour une fiche connue, elles ne s'appliquent qu'à l'ouverture du lien).
     */
    public record AccessRequest(UUID id, Instant createdAt, UUID companyId, boolean firstRequest, String companyName,
                                String contactName, String email, String phone, String siret, String headcount,
                                String nafCode, String idcc, String offerTitle) {
    }

    /** canDecide : la personne connectée peut accorder ou refuser (valideurs des Réglages, admins toujours). */
    public record AccessQueue(List<AccessRequest> content, boolean canDecide) {
    }

    public record AdminView(Instant viewedAt, String kind, UUID studentId, String studentName, String promotion) {
    }

    /** Lot 15.4 (corrections) : entreprise bloquée puis supprimée (rien d'autre que le SIRET n'est montré). */
    public record BlockedDeleted(UUID id, String siret, Instant blockedAt, Instant deletedAt) {
    }

    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceCompanyRepository companyRepository;
    private final CompanySpaceAccessTokenRepository tokenRepository;
    private final CompanySpaceProfileViewRepository viewRepository;
    private final CompanySpaceOfferRepository offerRepository;
    private final CompanySpaceProgramRepository programRepository;
    private final com.itic.paris.platform.jobboard.repository.ContractTypeRepository contractTypeRepository;
    private final FixedWindowRateLimiter rateLimiter;
    private final NotificationEmailService notificationEmailService;
    private final AuditLogService auditLogService;
    private final UserRepository userRepository;
    private final CompanyOfferValidators offerValidators;
    private final CompanySpaceRequestRepository requestRepository;
    private final com.itic.paris.platform.company.repository.CompanySpaceForumRegistrationRepository forumRegistrationRepository;
    private final com.itic.paris.platform.company.repository.CompanySpaceBlockedIdentityRepository blockedIdentityRepository;
    /** Lot 15.8 : rattachement d'une offre au profil d'origine (fourni à la demande : les deux services se servent l'un l'autre). */
    private final org.springframework.beans.factory.ObjectProvider<CompanySpaceService> companySpaceService;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    @Value("${app.company-space.access-rate-limit.per-ip:5}")
    private int formsPerIp;

    @Value("${app.company-space.access-rate-limit.per-email:3}")
    private int formsPerEmail;

    @Value("${app.company-space.access-rate-limit.global:100}")
    private int formsGlobal;

    /** Plafond par jour : protège la réputation d'envoi du serveur de mail de l'école. */
    @Value("${app.company-space.access-rate-limit.global-per-day:300}")
    private int formsGlobalPerDay;

    @Value("${app.company-space.access-rate-limit.open-per-ip:30}")
    private int opensPerIp;

    /** Lot 15.4 : alertes « demande d'accès à valider » par jour (au-delà : pastille seule, sans e-mail). */
    @Value("${app.company-space.access-alert.global-per-day:100}")
    private int accessAlertsPerDay;

    // ─── Formulaire et lien magique ───────────────────────────────────────────────────

    /**
     * Enregistre le formulaire et envoie le lien d'accès. Réponse identique que l'adresse soit connue ou non.
     * Champ piège rempli : ignoré sans erreur.
     */
    @Transactional
    public void submit(AccessForm form, String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        if (RobotTrap.isRobot(form.website(), form.formElapsedMs(), "formulaire d'accès")) {
            return;
        }
        if (!rateLimiter.tryAcquire("company-space-access:ip:" + clientIp, formsPerIp, Duration.ofHours(1))
                || !rateLimiter.tryAcquire("company-space-access:global", formsGlobal, Duration.ofHours(1))
                || !rateLimiter.tryAcquire("company-space-access:global-day", formsGlobalPerDay, Duration.ofDays(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        Choice choice = parseChoice(form.choice());
        String companyName = required(form.company(), 150);
        if (companyName.codePointCount(0, companyName.length()) < 2) {
            // « Offres d'emploi » exige au moins 2 caractères : refusé dès le formulaire plutôt qu'à la validation.
            throw invalid();
        }
        String contactName = required(form.contactName(), 150);
        String email = required(form.email(), 254).toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(email).matches()) {
            throw invalid();
        }
        String phone = optional(form.phone(), 30);
        String siret = siret(form.siret());
        if (!Boolean.TRUE.equals(form.termsAccepted())) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_TERMS_REQUIRED);
        }
        OfferDraft offer = choice == Choice.OFFER ? offer(form) : null;
        if (!rateLimiter.tryAcquire("company-space-access:email:" + email, formsPerEmail, Duration.ofDays(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }

        Instant now = Instant.now();
        String headcount = optionalCut(form.headcount(), 60);
        String naf = optionalCut(form.nafCode(), 10);
        String idcc = optionalCut(form.idcc(), 60);
        Details details = new Details(companyName, contactName, phone, siret,
                headcount != null && CompanyLookupService.HEADCOUNT.containsValue(headcount) ? headcount : null,
                naf != null && NAF.matcher(naf).matches() ? naf : null,
                idcc != null && idcc.matches("^[0-9, ]+$") ? idcc : null);

        Optional<CompanySpaceCompany> known = companyRepository.findByEmail(email);
        if ((known.isPresent() && known.get().isBlocked())
                || (details.siret() != null && companyRepository.existsBlockedSiret(details.siret()))
                || blockedIdentityRepository.existsByEmailSha256(hash(email))
                || (details.siret() != null && blockedIdentityRepository.existsBySiret(details.siret()))) {
            // Lot 15.4 : entreprise bloquée par l'équipe (même adresse, ou même SIRET avec une autre adresse), y compris
            // une entreprise bloquée dont la fiche a été supprimée depuis. Même réponse que d'habitude, mais rien n'est
            // créé ni envoyé.
            return;
        }
        // Corrections du 12/12 : une entreprise en attente de validation reste en attente, quelle que soit l'adresse
        // e-mail utilisée (même fiche, ou autre fiche jamais validée au même SIRET), même si le réglage est repassé à
        // « accordées automatiquement » entre-temps. Une entreprise déjà validée garde son accès direct (lot 15.4).
        boolean submitterUnapproved = known.isEmpty() || known.get().getApprovedAt() == null;
        boolean pendingValidation = submitterUnapproved
                && ((known.isPresent() && tokenRepository.existsAwaitingFor(known.get().getId()))
                || (details.siret() != null && tokenRepository.existsAwaitingForUnapprovedSiret(details.siret())));
        boolean needsApproval = pendingValidation
                || (settings.isAccessApprovalRequired() && submitterUnapproved);
        if (offer != null && known.isPresent()) {
            // Lot 15.3 : plafond d'offres par entreprise et par jour (réglable), vérifié avant toute écriture.
            offerValidators.checkDailyCap(known.get());
        }
        CompanySpaceCompany company;
        String pending = null;
        if (known.isPresent()) {
            // Fiche existante : rien n'est réécrit avant que le lien soit ouvert (preuve que l'e-mail est le sien).
            company = known.get();
            pending = toJson(details);
        } else {
            company = new CompanySpaceCompany();
            company.setEmail(email);
            company.setCreatedAt(now);
            apply(company, details, now);
            company = companyRepository.saveAndFlush(company);
        }
        if (!needsApproval && company.getApprovedAt() == null) {
            company.setApprovedAt(now);
        }

        String rawToken = newToken();
        CompanySpaceAccessToken token = new CompanySpaceAccessToken();
        token.setCompany(company);
        token.setTokenHash(hash(rawToken));
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(Duration.ofDays(settings.getAccessLinkDays())));
        token.setPendingDetails(pending);
        // Lot 15.4, réglage « après validation par ITIC » : le jeton n'est jamais envoyé (un nouveau le remplacera).
        token.setAwaitingApproval(needsApproval);
        tokenRepository.save(token);

        if (offer != null) {
            // En attente et non confirmée : l'équipe n'en entend parler qu'à l'ouverture du lien.
            CompanySpaceOffer o = new CompanySpaceOffer();
            o.setCompany(company);
            o.setProgram(offer.program());
            o.setTitle(offer.title());
            o.setStartDate(offer.startDate());
            o.setLocation(offer.location());
            o.setDescription(offer.description());
            o.getPrograms().addAll(offer.programs());
            o.setProgramsUnknown(offer.programsUnknown());
            o.setContractType(offer.contractType());
            o.setRhythm(offer.rhythm());
            o.setRemoteWork(offer.remote());
            o.setMissions(offer.missions());
            o.setCandidateProfile(offer.profile());
            o.setSalary(offer.salary());
            o.setApplyEmail(offer.applyEmail());
            o.setCandidateRouting(offer.routing());
            // Lot 15.8 (point 5) : l'offre garde le lien vers le profil d'origine, s'il est encore affichable dans
            // l'une des formations visées (sinon l'offre part sans lien, comme un dépôt ordinaire).
            if (form.offerStudentId() != null) {
                for (CompanySpaceProgram p : offer.programs()) {
                    Optional<Student> candidate = companySpaceService.getObject().visibleCandidate(p, form.offerStudentId());
                    if (candidate.isPresent()) {
                        o.setStudent(candidate.get());
                        break;
                    }
                }
            }
            o.setAccessToken(token);
            o.setCreatedAt(now);
            offerRepository.save(o);
        }

        if (needsApproval) {
            tokenRepository.flush();
            notificationEmailService.sendCompanySpaceOfferMail(email, "Votre demande d'accès aux profils d'ITIC Paris",
                    new OfferMail(CompanyOfferValidators.KICKER, "Demande bien reçue", contactName,
                            List.of("Merci pour votre demande d'accès aux profils des candidats d'ITIC Paris, pour "
                                    + companyName + ".", "L'équipe la relit et vous envoie votre lien d'accès par e-mail "
                                    + "dès qu'elle est accordée."
                                    + (offer != null ? " Votre offre sera relue à ce moment-là." : "")),
                            List.of(), null, null, null));
            alertAccessRequest(companyName, known.isEmpty());
            return;
        }
        notificationEmailService.sendCompanySpaceAccessLink(email, contactName, companyName, accessLink(rawToken, settings),
                LocalDate.ofInstant(token.getExpiresAt(), PARIS).format(FR_DATE), offer != null ? offer.title() : null,
                offer != null ? settings.reviewDelay() : null);
    }

    /** Lot 15.6 : formulaire « J'ai déjà un accès » — e-mail seul, plus le champ piège. */
    public record ResendForm(String email, String website, Long formElapsedMs) {
    }

    /**
     * Lot 15.6 : renvoi d'un lien d'accès à une fiche connue, validée et non bloquée. Dans tous les autres cas
     * (adresse inconnue, fiche jamais validée, fiche bloquée), rien n'est créé ni envoyé — et la réponse HTTP est
     * exactement la même, pour que le formulaire ne dise jamais si une adresse est connue.
     */
    @Transactional
    public void resend(ResendForm form, String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        if (RobotTrap.isRobot(form.website(), form.formElapsedMs(), "renvoi de lien d'accès")) {
            return;
        }
        if (!rateLimiter.tryAcquire("company-space-resend:ip:" + clientIp, 5, Duration.ofHours(1))
                || !rateLimiter.tryAcquire("company-space-resend:global-day", formsGlobalPerDay, Duration.ofDays(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String email = form.email() == null ? "" : form.email().trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty() || email.length() > 254 || !EMAIL.matcher(email).matches()) {
            throw invalid();
        }
        if (!rateLimiter.tryAcquire("company-space-resend:email:" + email, 3, Duration.ofDays(1))) {
            // Plafond par adresse atteint : même réponse neutre, rien ne part de plus.
            return;
        }
        Optional<CompanySpaceCompany> known = companyRepository.findByEmail(email);
        if (known.isEmpty() || known.get().getApprovedAt() == null || known.get().isBlocked()
                || blockedIdentityRepository.existsByEmailSha256(hash(email))) {
            return;
        }
        CompanySpaceCompany company = known.get();
        Instant now = Instant.now();
        String rawToken = newToken();
        CompanySpaceAccessToken token = new CompanySpaceAccessToken();
        token.setCompany(company);
        token.setTokenHash(hash(rawToken));
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(Duration.ofDays(settings.getAccessLinkDays())));
        token.setAwaitingApproval(false);
        tokenRepository.save(token);
        notificationEmailService.sendCompanySpaceAccessLink(email, company.getContactName(), company.getCompanyName(),
                accessLink(rawToken, settings), LocalDate.ofInstant(token.getExpiresAt(), PARIS).format(FR_DATE),
                null, null);
    }

    /** Lot 15.4 : e-mail « demande d'accès à valider » aux valideurs de l'Espace entreprise (plafonné par jour). */
    private void alertAccessRequest(String companyName, boolean newCompany) {
        if (!rateLimiter.tryAcquire("company-space-access-alert:global", accessAlertsPerDay, Duration.ofDays(1))) {
            return;
        }
        for (User v : offerValidators.validators()) {
            notificationEmailService.sendCompanySpaceOfferMail(v.getEmail(), "Demande d'accès à valider : " + companyName,
                    new OfferMail(CompanyOfferValidators.KICKER, "Demande d'accès à valider", v.getFirstName(),
                            List.of(companyName + (newCompany ? " (nouvelle entreprise)" : "")
                                    + " demande l'accès aux profils complets. Aucun lien n'est envoyé avant votre accord."),
                            List.of(), null, frontendUrl + "/supervisor/espace-entreprise?onglet=entreprises",
                            "Voir la demande →"));
        }
    }

    /** Coordonnées du formulaire sur la fiche ; une donnée de l'API absente n'efface pas celle déjà connue. */
    private static void apply(CompanySpaceCompany company, Details d, Instant now) {
        company.setCompanyName(d.companyName());
        company.setContactName(d.contactName());
        company.setPhone(d.phone());
        if (d.siret() != null) company.setSiret(d.siret());
        if (d.headcount() != null) company.setHeadcount(d.headcount());
        if (d.nafCode() != null) company.setNafCode(d.nafCode());
        if (d.idcc() != null) company.setIdcc(d.idcc());
        company.setTermsAcceptedAt(now);
        company.setUpdatedAt(now);
    }

    private static String toJson(Details d) {
        try {
            return JSON.writeValueAsString(d);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Optional<Details> fromJson(String json) {
        if (json == null || json.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(JSON.readValue(json, Details.class));
        } catch (JsonProcessingException e) {
            return Optional.empty();
        }
    }

    /**
     * Lien du courriel : page /entreprise/acces du site, avec la clé du lien privé si l'accès est restreint. Le jeton est
     * dans le fragment (#) : le navigateur ne l'envoie jamais au serveur du site (journaux, en-tête Referer).
     */
    String accessLink(String rawToken, CompanySpaceSettings settings) {
        String link = frontendUrl + "/entreprise/acces";
        if (settings.isPrivateAccess()) {
            link += "?cle=" + URLEncoder.encode(settings.getAccessKey(), StandardCharsets.UTF_8);
        }
        return link + "#jeton=" + rawToken;
    }

    /** Ouverture du lien magique : jeton valable (ni expiré ni révoqué), sinon 410. */
    @Transactional
    public Opened open(String rawToken, String key, String clientIp) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        if (!rateLimiter.tryAcquire("company-space-access-open:ip:" + clientIp, opensPerIp, Duration.ofMinutes(15))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        Instant now = Instant.now();
        CompanySpaceAccessToken token = find(rawToken).filter(t -> t.isUsable(now))
                .orElseThrow(() -> new AppException(HttpStatus.GONE, MessageKey.COMPANY_SPACE_ACCESS_EXPIRED));
        token.setLastUsedAt(now);
        CompanySpaceCompany company = token.getCompany();
        company.setLastVisitAt(now);
        if (company.getApprovedAt() == null) {
            company.setApprovedAt(now);
        }
        // L'e-mail est prouvé : les coordonnées du dernier formulaire remplacent celles de la fiche, les offres
        // déposées entrent dans la file et l'équipe est prévenue.
        fromJson(token.getPendingDetails()).ifPresent(d -> apply(company, d, now));
        token.setPendingDetails(null);
        confirmOffers(token, now);
        return new Opened(rawToken, info(token));
    }

    /**
     * Lot 15.3 : les offres envoyées avec CE lien entrent dans la file « Offres à valider » et chaque valideur reçoit
     * l'alerte. Les offres d'un autre lien (peut-être saisi par un tiers) attendent l'ouverture du leur.
     */
    private void confirmOffers(CompanySpaceAccessToken token, Instant now) {
        for (CompanySpaceOffer o : offerRepository.findToConfirm(token.getId())) {
            o.setConfirmedAt(now);
            offerValidators.alert(o);
        }
    }

    /** Accès porté par le cookie du navigateur, s'il est encore valable. */
    @Transactional
    public Optional<CompanySpaceCompany> current(String rawToken) {
        Instant now = Instant.now();
        return find(rawToken).filter(t -> t.isUsable(now)).map(t -> {
            CompanySpaceCompany c = t.getCompany();
            if (c.getLastVisitAt() == null || c.getLastVisitAt().isBefore(now.minus(VISIT_PRECISION))) {
                c.setLastVisitAt(now);
                t.setLastUsedAt(now);
            }
            return c;
        });
    }

    @Transactional
    public AccessInfo me(String rawToken) {
        Instant now = Instant.now();
        return find(rawToken).filter(t -> t.isUsable(now)).map(this::info).orElse(AccessInfo.NONE);
    }

    /** Profil complet ou CV : l'entreprise doit avoir un accès valable (sinon 403, le formulaire s'ouvre). */
    @Transactional
    public CompanySpaceCompany require(String rawToken) {
        return current(rawToken).orElseThrow(() -> new AppException(HttpStatus.FORBIDDEN, MessageKey.COMPANY_SPACE_ACCESS_REQUIRED));
    }

    @Transactional
    public void recordView(CompanySpaceCompany company, Student student, CompanySpaceProfileView.Kind kind) {
        Instant now = Instant.now();
        if (viewRepository.existsByCompanyIdAndStudentIdAndKindAndViewedAtAfter(company.getId(), student.getId(), kind,
                now.minus(VIEW_DEDUP))) {
            return;
        }
        CompanySpaceProfileView v = new CompanySpaceProfileView();
        v.setCompany(company);
        v.setStudent(student);
        v.setKind(kind);
        v.setViewedAt(now);
        viewRepository.save(v);
    }

    // ─── Back-office ──────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AdminCompany> companies() {
        Instant now = Instant.now();
        Map<UUID, Instant> expiries = new HashMap<>();
        for (Object[] row : tokenRepository.latestExpiryByCompany(now)) {
            expiries.put((UUID) row[0], (Instant) row[1]);
        }
        Map<UUID, long[]> views = new HashMap<>();
        for (Object[] row : viewRepository.countByCompanyAndKind()) {
            long[] counts = views.computeIfAbsent((UUID) row[0], k -> new long[2]);
            counts[row[1] == CompanySpaceProfileView.Kind.CV ? 1 : 0] += (Long) row[2];
        }
        Map<UUID, Long> offers = new HashMap<>();
        for (Object[] row : offerRepository.countByCompany()) {
            offers.put((UUID) row[0], (Long) row[1]);
        }
        return companyRepository.findAllByOrderByUpdatedAtDesc().stream().map(c -> {
            long[] v = views.getOrDefault(c.getId(), new long[2]);
            return new AdminCompany(c.getId(), c.getCompanyName(), c.getContactName(), c.getEmail(), c.getPhone(),
                    c.getSiret(), c.getHeadcount(), c.getNafCode(), c.getIdcc(), c.getCreatedAt(), c.getLastVisitAt(),
                    expiries.get(c.getId()), v[0], v[1], offers.getOrDefault(c.getId(), 0L), c.isBlocked(), c.getBlockedAt(),
                    c.getApprovedAt());
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<AdminView> views(UUID companyId) {
        company(companyId);
        return viewRepository.findByCompanyIdOrderByViewedAtDesc(companyId).stream().map(v -> {
            Student s = v.getStudent();
            return new AdminView(v.getViewedAt(), v.getKind().name(), s.getId(), s.getFirstName() + " " + s.getLastName(),
                    s.getPromotion() != null ? s.getPromotion().getName() : null);
        }).toList();
    }

    /** Révocation : tous les liens encore valables de l'entreprise cessent de marcher, cookie compris. */
    @Transactional
    public int revoke(UUID companyId) {
        CompanySpaceCompany c = company(companyId);
        User actor = userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null);
        Instant now = Instant.now();
        List<CompanySpaceAccessToken> usable = tokenRepository.findUsable(companyId, now);
        for (CompanySpaceAccessToken t : usable) {
            t.setRevokedAt(now);
            t.setRevokedBy(actor);
        }
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, companyId,
                "Espace entreprise : accès aux profils retiré à " + c.getCompanyName() + " (" + usable.size() + " lien(s))");
        return usable.size();
    }

    // ─── Lot 15.4 : blocage, demandes à valider, suppression ──────────────────────────

    /**
     * Bloquer : plus aucune demande d'accès possible (le formulaire répond comme d'habitude mais n'envoie rien), liens et
     * demandes en cours retirés, offres en attente refusées sans e-mail. Débloquer : l'entreprise peut redemander.
     */
    @Transactional
    public AdminCompany setBlocked(UUID companyId, boolean blocked) {
        CompanySpaceCompany c = company(companyId);
        User actor = currentActor();
        Instant now = Instant.now();
        if (blocked && !c.isBlocked()) {
            c.setBlockedAt(now);
            c.setBlockedBy(actor);
            List<CompanySpaceAccessToken> tokens = new ArrayList<>(tokenRepository.findUsable(companyId, now));
            tokens.addAll(tokenRepository.findAwaitingFor(companyId));
            for (CompanySpaceAccessToken t : tokens) {
                t.setRevokedAt(now);
                t.setRevokedBy(actor);
            }
            for (CompanySpaceOffer o : offerRepository.findByCompanyIdAndStatus(companyId, CompanySpaceOffer.Status.PENDING)) {
                o.setStatus(CompanySpaceOffer.Status.REFUSED);
                o.setDecidedAt(now);
                o.setDecidedBy(actor);
                o.setRefusalReason("Entreprise bloquée par ITIC");
                o.setUpdatedAt(now);
            }
            auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, companyId,
                    "Espace entreprise : entreprise bloquée, " + c.getCompanyName() + " (" + tokens.size() + " lien(s) retiré(s))");
        } else if (!blocked && c.isBlocked()) {
            c.setBlockedAt(null);
            c.setBlockedBy(null);
            auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, companyId,
                    "Espace entreprise : entreprise débloquée, " + c.getCompanyName());
        }
        return companies().stream().filter(a -> a.id().equals(companyId)).findFirst().orElseThrow();
    }

    /** File des demandes d'accès à valider (réglage « après validation par ITIC »), la plus ancienne d'abord. */
    @Transactional(readOnly = true)
    public AccessQueue accessRequests() {
        List<CompanySpaceAccessToken> awaiting = tokenRepository.findAwaitingApproval();
        // « Première demande » : fiche jamais validée et seule demande en attente (un refus l'effacera).
        Map<UUID, Long> perCompany = awaiting.stream()
                .collect(java.util.stream.Collectors.groupingBy(t -> t.getCompany().getId(), java.util.stream.Collectors.counting()));
        List<AccessRequest> content = awaiting.stream().map(t -> {
            CompanySpaceCompany c = t.getCompany();
            Details d = fromJson(t.getPendingDetails()).orElse(new Details(c.getCompanyName(), c.getContactName(),
                    c.getPhone(), c.getSiret(), c.getHeadcount(), c.getNafCode(), c.getIdcc()));
            String offerTitle = offerRepository.findByAccessTokenId(t.getId()).stream().map(CompanySpaceOffer::getTitle)
                    .findFirst().orElse(null);
            return new AccessRequest(t.getId(), t.getCreatedAt(), c.getId(),
                    c.getApprovedAt() == null && perCompany.get(c.getId()) == 1L, d.companyName(),
                    d.contactName(), c.getEmail(), d.phone(), d.siret() != null ? d.siret() : c.getSiret(),
                    d.headcount() != null ? d.headcount() : c.getHeadcount(), d.nafCode() != null ? d.nafCode() : c.getNafCode(),
                    d.idcc() != null ? d.idcc() : c.getIdcc(), offerTitle);
        }).toList();
        return new AccessQueue(content, offerValidators.canDecide(currentActor()));
    }

    /** Pastille : demandes à valider, pour les valideurs seulement (0 pour les autres), comme les offres. */
    @Transactional(readOnly = true)
    public long accessRequestCount() {
        return offerValidators.isValidator(currentActor()) ? tokenRepository.countAwaitingApproval() : 0;
    }

    /** Accorder : un nouveau jeton remplace le hachage jamais envoyé, le lien part par e-mail (durée du réglage). */
    @Transactional
    public void approveAccess(UUID tokenId) {
        User actor = requireDecider();
        CompanySpaceAccessToken t = awaiting(tokenId);
        CompanySpaceCompany c = t.getCompany();
        CompanySpaceSettings settings = settingsService.getOrCreate();
        Instant now = Instant.now();
        String rawToken = newToken();
        t.setTokenHash(hash(rawToken));
        t.setAwaitingApproval(false);
        t.setExpiresAt(now.plus(Duration.ofDays(settings.getAccessLinkDays())));
        if (c.getApprovedAt() == null) {
            c.setApprovedAt(now);
        }
        c.setUpdatedAt(now);
        String name = fromJson(t.getPendingDetails()).map(Details::companyName).orElse(c.getCompanyName());
        String contact = fromJson(t.getPendingDetails()).map(Details::contactName).orElse(c.getContactName());
        String offerTitle = offerRepository.findByAccessTokenId(t.getId()).stream().map(CompanySpaceOffer::getTitle)
                .findFirst().orElse(null);
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, c.getId(),
                "Espace entreprise : demande d'accès accordée à " + name);
        tokenRepository.flush();
        notificationEmailService.sendCompanySpaceAccessLink(c.getEmail(), contact, name, accessLink(rawToken, settings),
                LocalDate.ofInstant(t.getExpiresAt(), PARIS).format(FR_DATE), offerTitle,
                offerTitle != null ? settings.reviewDelay() : null);
    }

    /**
     * Refuser : la demande est retirée et ses offres effacées ; une entreprise qui n'a jamais eu d'accès est effacée, sauf
     * si l'équipe la bloque en même temps (la fiche reste alors, bloquée). E-mail à l'entreprise, avec le motif s'il y en a.
     */
    @Transactional
    public void refuseAccess(UUID tokenId, String reason, boolean alsoBlock) {
        User actor = requireDecider();
        CompanySpaceAccessToken t = awaiting(tokenId);
        CompanySpaceCompany c = t.getCompany();
        String motive = optional(reason, 1000);
        Instant now = Instant.now();
        String name = fromJson(t.getPendingDetails()).map(Details::companyName).orElse(c.getCompanyName());
        String contact = fromJson(t.getPendingDetails()).map(Details::contactName).orElse(c.getContactName());
        String email = c.getEmail();
        offerRepository.deleteAll(offerRepository.findByAccessTokenId(t.getId()));
        t.setRevokedAt(now);
        t.setRevokedBy(actor);
        boolean erase = !alsoBlock && c.getApprovedAt() == null && tokenRepository.findAwaitingFor(c.getId()).stream()
                .allMatch(other -> other.getId().equals(t.getId()));
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, c.getId(),
                "Espace entreprise : demande d'accès refusée à " + name + (erase ? " (fiche effacée)" : ""));
        offerRepository.flush();
        tokenRepository.flush();
        if (erase) {
            companyRepository.deleteOne(c.getId());
        } else if (alsoBlock) {
            setBlocked(c.getId(), true);
        }
        List<String> paragraphs = List.of("Votre demande d'accès aux profils des candidats d'ITIC Paris, pour " + name
                + ", n'a pas été retenue.", "Pour toute question, vous pouvez répondre à cet e-mail ou contacter le "
                + "Pôle Entreprises d'ITIC Paris.");
        notificationEmailService.sendCompanySpaceOfferMail(email, "Votre demande d'accès aux profils d'ITIC Paris",
                new OfferMail(CompanyOfferValidators.KICKER, "Demande non retenue", contact, paragraphs, List.of(), motive,
                        null, null));
    }

    /**
     * Suppression à la demande (admin) : fiche, liens, consultations et offres non publiées. Journal d'audit. Une
     * entreprise bloquée le reste (décision du 10/12) : son SIRET et l'empreinte de son adresse sont gardés.
     */
    @Transactional
    public void delete(UUID companyId) {
        CompanySpaceCompany c = company(companyId);
        boolean keepBlock = c.isBlocked();
        if (keepBlock) {
            CompanySpaceBlockedIdentity trace = new CompanySpaceBlockedIdentity();
            trace.setSiret(c.getSiret());
            trace.setEmailSha256(hash(c.getEmail().trim().toLowerCase(Locale.ROOT)));
            trace.setBlockedAt(c.getBlockedAt());
            trace.setDeletedAt(Instant.now());
            blockedIdentityRepository.save(trace);
        }
        auditLogService.log(AuditAction.OTHER, currentActor(), AUDIT_TARGET, companyId,
                "Espace entreprise : fiche entreprise supprimée, " + c.getCompanyName() + (keepBlock ? " (blocage conservé)" : ""));
        erase(c);
    }

    /**
     * Purge de nuit (lot 15.2, durée réglable lot 15.4) : fiches sans visite depuis `before`, hors entreprises bloquées,
     * effacées comme une suppression. Renvoie le nombre de fiches effacées.
     */
    @Transactional
    public int purgeInactiveSince(Instant before) {
        List<UUID> ids = companyRepository.findInactiveIdsSince(before);
        ids.forEach(id -> companyRepository.findById(id).ifPresent(this::erase));
        return ids.size();
    }

    /**
     * Effacement d'une fiche (suppression ou purge) : plus aucune coordonnée de son contact (nom, adresse, téléphone)
     * ne reste affichée (vérification du 10/12). Partent avec elle : ses liens, consultations et offres non publiées
     * (clés en cascade) ; ses demandes « Ce profil m'intéresse », rattachées ou envoyées sans lien avec la même adresse ;
     * ses offres publiées dont l'adresse de candidature est celle du contact sont retirées et perdent cette adresse.
     * Les messages déjà envoyés aux étudiants restent (« Entreprise supprimée ») ; leur texte n'est pas réécrit.
     */
    private void erase(CompanySpaceCompany c) {
        requestRepository.deleteByCompanyId(c.getId());
        requestRepository.deleteUnlinkedByEmail(c.getEmail());
        // Lot 15.7 : ses inscriptions au Forum alternance portent les mêmes coordonnées : elles partent aussi.
        forumRegistrationRepository.deleteByCompanyId(c.getId());
        forumRegistrationRepository.deleteUnlinkedByEmail(c.getEmail());
        offerRepository.retirePublishedWithContactEmail(c.getId(), c.getEmail());
        companyRepository.deleteOne(c.getId());
    }

    /** Lot 15.4 (corrections) : entreprises bloquées puis supprimées, la plus récente d'abord. */
    @Transactional(readOnly = true)
    public List<BlockedDeleted> blockedDeleted() {
        return blockedIdentityRepository.findAllByOrderByDeletedAtDesc().stream()
                .map(b -> new BlockedDeleted(b.getId(), b.getSiret(), b.getBlockedAt(), b.getDeletedAt())).toList();
    }

    /** Lever le blocage d'une entreprise supprimée : sa trace est effacée, elle peut redemander un accès. Audit. */
    @Transactional
    public void liftBlockedDeleted(UUID id) {
        CompanySpaceBlockedIdentity b = blockedIdentityRepository.findById(id)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        blockedIdentityRepository.delete(b);
        auditLogService.log(AuditAction.OTHER, currentActor(), AUDIT_TARGET, id,
                "Espace entreprise : blocage levé pour une entreprise supprimée" + (b.getSiret() != null ? ", SIRET " + b.getSiret() : ""));
    }

    private CompanySpaceAccessToken awaiting(UUID tokenId) {
        CompanySpaceAccessToken t = tokenRepository.findForDecision(tokenId).orElseThrow(CompanySpaceSettingsService::notFound);
        if (!t.isAwaitingApproval() || t.getRevokedAt() != null) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_SPACE_ACCESS_DECIDED);
        }
        return t;
    }

    private User requireDecider() {
        User actor = currentActor();
        if (!offerValidators.canDecide(actor)) {
            throw new AppException(HttpStatus.FORBIDDEN, MessageKey.COMPANY_SPACE_ACCESS_NOT_VALIDATOR);
        }
        return actor;
    }

    private User currentActor() {
        return userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null);
    }

    // ─── RGPD de l'étudiant ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<GdprDataExportDto.CompanySpaceViewData> exportFor(Student student) {
        return viewRepository.findByStudentIdOrderByViewedAtDesc(student.getId()).stream()
                .map(v -> GdprDataExportDto.CompanySpaceViewData.builder()
                        .date(v.getViewedAt()).company(v.getCompany().getCompanyName()).kind(v.getKind().name()).build())
                .toList();
    }

    @Transactional
    public void deleteViewsOf(Student student) {
        viewRepository.deleteByStudentId(student.getId());
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    private record OfferDraft(String title, CompanySpaceProgram program, LocalDate startDate, String location,
                              String description, List<CompanySpaceProgram> programs, boolean programsUnknown,
                              com.itic.paris.platform.jobboard.model.ContractType contractType, String rhythm,
                              String remote, String missions, String profile, String salary, String applyEmail,
                              String routing) {
    }

    /** Valeurs de télétravail permises (lot 15.6), partagées avec le dépôt direct. */
    private static final java.util.Set<String> REMOTE_VALUES = java.util.Set.of("ONSITE", "HYBRID", "REMOTE");

    private OfferDraft offer(AccessForm form) {
        String title = optional(form.offerTitle(), 150);
        String location = optional(form.offerLocation(), 150);
        String description = optional(form.offerDescription(), 3000);
        // Lot 15.6 : plusieurs formations (ou « Je ne sais pas, l'équipe choisira ») ; l'ancien champ reste accepté.
        boolean unknown = Boolean.TRUE.equals(form.offerProgramsUnknown());
        java.util.LinkedHashSet<CompanySpaceProgram> programs = new java.util.LinkedHashSet<>();
        if (form.offerProgramSlugs() != null) {
            if (form.offerProgramSlugs().size() > 20) {
                throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
            }
            for (String slug : form.offerProgramSlugs()) {
                if (slug == null || slug.isBlank()) continue;
                programRepository.findBySlug(slug.trim()).filter(CompanySpaceProgram::isVisible).ifPresent(programs::add);
                if (programs.size() == 5) break;
            }
        }
        if (programs.isEmpty() && form.offerProgramSlug() != null) {
            programRepository.findBySlug(form.offerProgramSlug().trim()).filter(CompanySpaceProgram::isVisible)
                    .ifPresent(programs::add);
        }
        com.itic.paris.platform.jobboard.model.ContractType contractType = form.offerContractTypeId() == null ? null
                : contractTypeRepository.findById(form.offerContractTypeId())
                        .filter(t -> Boolean.TRUE.equals(t.getActive())).orElse(null);
        String rhythm = optional(form.offerRhythm(), 300);
        String missions = optional(form.offerMissions(), 3000);
        String profile = optional(form.offerProfile(), 3000);
        String salary = optional(form.offerSalary(), 150);
        String remote = form.offerRemote() == null || form.offerRemote().isBlank() ? null
                : form.offerRemote().trim().toUpperCase(Locale.ROOT);
        String applyEmail = form.offerApplyEmail() == null || form.offerApplyEmail().isBlank() ? null
                : form.offerApplyEmail().trim().toLowerCase(Locale.ROOT);
        String routing = CompanyOfferService.routing(form.offerCandidateRouting());
        // Corrections du 22/12 : le formulaire qui demande à qui vont les candidatures demande aussi l'adresse.
        if (routing != null && applyEmail == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        if ((remote != null && !REMOTE_VALUES.contains(remote))
                || (applyEmail != null && (applyEmail.length() > 320 || !EMAIL.matcher(applyEmail).matches()))) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        LocalDate start;
        try {
            start = form.offerStartDate() == null ? null : LocalDate.parse(form.offerStartDate().trim());
        } catch (DateTimeParseException e) {
            start = null;
        }
        LocalDate today = LocalDate.now(PARIS);
        if (title == null || location == null || (programs.isEmpty() && !unknown) || start == null
                || start.isBefore(today) || start.isAfter(today.plusYears(2))) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_OFFER_INVALID);
        }
        return new OfferDraft(title, programs.isEmpty() ? null : programs.iterator().next(), start, location, description,
                List.copyOf(programs), unknown && programs.isEmpty(), contractType, rhythm, remote, missions, profile,
                salary, applyEmail, routing);
    }

    private Optional<CompanySpaceAccessToken> find(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 100) {
            return Optional.empty();
        }
        return tokenRepository.findByTokenHash(hash(rawToken));
    }

    private AccessInfo info(CompanySpaceAccessToken t) {
        CompanySpaceCompany c = t.getCompany();
        return new AccessInfo(true, c.getCompanyName(), c.getContactName(), c.getEmail(), c.getPhone(), t.getExpiresAt(),
                offerRepository.existsByCompanyIdAndConfirmedAtIsNotNull(c.getId()));
    }

    private CompanySpaceCompany company(UUID id) {
        return companyRepository.findById(id).orElseThrow(CompanySpaceSettingsService::notFound);
    }

    private static Choice parseChoice(String value) {
        try {
            return Choice.valueOf(value == null ? "" : value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw invalid();
        }
    }

    public static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String hash(String rawToken) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponible", e);
        }
    }

    private static String siret(String value) {
        String v = value == null ? "" : value.replaceAll("\\s", "");
        if (v.isEmpty()) {
            return null;
        }
        if (!v.matches("^\\d{14}$")) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_SIRET_INVALID);
        }
        return v;
    }

    private static String required(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty() || v.length() > max) {
            throw invalid();
        }
        return v;
    }

    private static String optional(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.length() > max) {
            throw invalid();
        }
        return v.isEmpty() ? null : v;
    }

    /** Champs remplis par l'autocomplétion : coupés à la longueur permise, jamais bloquants. */
    private static String optionalCut(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty()) {
            return null;
        }
        return v.length() > max ? v.substring(0, max) : v;
    }

    private static AppException invalid() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_ACCESS_INVALID);
    }
}
