package com.itic.paris.platform.company.service;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceForumRegistration;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceForumRegistrationRepository;
import com.itic.paris.platform.company.repository.CompanySpaceSettingsRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Lot 15.7 : Forum alternance de l'Espace entreprise — présentation publique et inscriptions des entreprises,
 * sur le modèle des autres demandes publiques (offres, demandes d'accès) : clé du lien privé, champ piège,
 * limites de débit, validation côté serveur, e-mails (équipe + accusé de réception), journal d'audit.
 */
@Service
@RequiredArgsConstructor
public class CompanyForumService {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final DateTimeFormatter FR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRANCE);
    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final String AUDIT_TARGET = "COMPANY_SPACE";
    /** Personnes attendues sur le stand : de 1 à ce plafond (au-delà, erreur de saisie). */
    static final int MAX_ATTENDEES = 20;

    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceSettingsRepository settingsRepository;
    private final CompanySpaceForumRegistrationRepository forumRepository;
    private final CompanyAccessService accessService;
    private final FixedWindowRateLimiter rateLimiter;
    private final NotificationEmailService notificationEmailService;
    private final AuditLogService auditLogService;
    private final UserRepository userRepository;

    @Value("${app.company-space.request-rate-limit.per-ip:5}")
    private int registrationsPerIp;

    @Value("${app.company-space.request-rate-limit.global:100}")
    private int registrationsGlobal;

    // ─── Public ─────────────────────────────────────────────────────────────────────────

    /** Infos publiques du forum. registrationOpen : la date n'est pas passée (heure de Paris). */
    public record ForumInfo(LocalDate date, String title, String intro, String place, boolean registrationOpen) {
    }

    /** website : champ piège ; formElapsedMs : durée de saisie mesurée par le site (moins de 3 s = robot). */
    public record RegisterForm(String company, String contactName, String jobTitle, String email, String phone,
                               Integer attendees, String sectors, String message, String website, Long formElapsedMs) {
    }

    /** Forum coupé ou sans date : la page n'existe pas (même réponse que l'Espace entreprise masqué). */
    @Transactional(readOnly = true)
    public ForumInfo info(String key) {
        CompanySpaceSettings s = settingsService.requireAccess(key);
        if (!s.isForumEnabled() || s.getForumDate() == null) {
            throw CompanySpaceSettingsService.notFound();
        }
        return new ForumInfo(s.getForumDate(), title(s), intro(s), place(s), registrationOpen(s));
    }

    /** Enregistre l'inscription et envoie les deux e-mails. Champ piège rempli : ignorée sans erreur (robot). */
    @Transactional
    public void register(RegisterForm form, String key, String clientIp, String accessToken) {
        CompanySpaceSettings settings = settingsService.requireAccess(key);
        if (!settings.isForumEnabled() || settings.getForumDate() == null) {
            throw CompanySpaceSettingsService.notFound();
        }
        if (!registrationOpen(settings)) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_FORUM_CLOSED);
        }
        // Même règle que les autres formulaires (corrections du 12/12) : avec un accès valable le formulaire
        // arrive prérempli, le critère de durée ne vaut que pour les envois anonymes ; le champ piège, toujours.
        Optional<CompanySpaceCompany> current = accessService.current(accessToken);
        if (RobotTrap.isRobot(form.website(), current.isPresent() ? null : form.formElapsedMs(),
                "inscription au Forum alternance")) {
            return;
        }
        if (!rateLimiter.tryAcquire("company-space-forum:ip:" + clientIp, registrationsPerIp, Duration.ofHours(1))
                || !rateLimiter.tryAcquire("company-space-forum:global", registrationsGlobal, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        String company = required(form.company(), 150);
        String contactName = required(form.contactName(), 150);
        String email = required(form.email(), 254).toLowerCase(Locale.ROOT);
        String jobTitle = optional(form.jobTitle(), 150);
        String phone = optional(form.phone(), 30);
        String sectors = optional(form.sectors(), 500);
        String message = optional(form.message(), 2000);
        int attendees = form.attendees() == null ? 1 : form.attendees();
        if (!EMAIL.matcher(email).matches() || attendees < 1 || attendees > MAX_ATTENDEES) {
            throw invalid();
        }
        // Doublon : jamais une deuxième inscription pour la même adresse et la même édition, message clair.
        // Unicite e-mail+date verifiee ici (pas de contrainte UNIQUE sur lower(email) : inexprimable en JPA,
        // et le schema H2 des tests vient des entites). Deux envois strictement simultanes pourraient creer un
        // doublon : sans consequence (l'equipe voit deux lignes identiques, supprimables au back-office).
        if (forumRepository.existsByEmailIgnoreCaseAndForumDate(email, settings.getForumDate())) {
            throw new AppException(HttpStatus.CONFLICT, MessageKey.COMPANY_FORUM_ALREADY_REGISTERED);
        }

        CompanySpaceForumRegistration r = new CompanySpaceForumRegistration();
        r.setId(UUID.randomUUID());
        r.setForumDate(settings.getForumDate());
        r.setCompany(company);
        r.setContactName(contactName);
        r.setJobTitle(jobTitle);
        r.setEmail(email);
        r.setPhone(phone);
        r.setAttendees(attendees);
        r.setSectors(sectors);
        r.setMessage(message);
        current.ifPresent(r::setCompanyAccount);
        r.setCreatedAt(Instant.now());
        forumRepository.save(r);

        String date = settings.getForumDate().format(FR_DATE);
        List<String> details = new ArrayList<>(List.of(
                "Forum : " + title(settings),
                "Date : " + date,
                "Lieu : " + place(settings),
                "Entreprise : " + company,
                "Contact : " + contactName + (jobTitle != null ? " (" + jobTitle + ")" : ""),
                "Personnes attendues : " + attendees));
        if (sectors != null) {
            details.add("Profils recherchés : " + sectors);
        }
        // 1. L'équipe (adresse de notification des réglages), avec les coordonnées pour rappeler l'entreprise.
        if (settings.getNotificationEmail() != null && !settings.getNotificationEmail().isBlank()) {
            List<String> teamDetails = new ArrayList<>(details);
            teamDetails.add("E-mail : " + email);
            if (phone != null) {
                teamDetails.add("Téléphone : " + phone);
            }
            notificationEmailService.sendCompanySpaceOfferMail(settings.getNotificationEmail(),
                    "Forum alternance : inscription de " + company,
                    new OfferMail(CompanyOfferValidators.KICKER, "Nouvelle inscription au forum", null,
                            List.of(company + " vient de s'inscrire au " + title(settings) + " du " + date + "."),
                            teamDetails, message, null, null));
        }
        // 2. L'entreprise : accusé de réception avec la date, le lieu et le récapitulatif.
        notificationEmailService.sendCompanySpaceOfferMail(email,
                "Votre inscription au " + title(settings) + " (" + date + ")",
                new OfferMail(CompanyOfferValidators.KICKER, "Votre inscription est bien reçue", contactName,
                        List.of("Merci ! Votre place au " + title(settings) + " est réservée. L'équipe du Pôle Entreprises "
                                        + "d'ITIC Paris revient vers vous avant le jour J avec les détails pratiques.",
                                "L'entrée est gratuite : présentez-vous à l'accueil au nom de votre entreprise."),
                        details, null, null, null));
    }

    // ─── Back-office ───────────────────────────────────────────────────────────────────

    public record AdminRegistration(UUID id, LocalDate forumDate, String company, String contactName, String jobTitle,
                                    String email, String phone, int attendees, String sectors, String message,
                                    Instant createdAt) {
    }

    public record AdminForum(boolean enabled, LocalDate date, String title, String intro, String place,
                             String defaultTitle, String defaultIntro, String defaultPlace,
                             List<AdminRegistration> registrations) {
    }

    /** Champs absents (null) : inchangés. date au format ISO (yyyy-MM-dd). */
    public record ForumSettingsForm(Boolean enabled, String date, String title, String intro, String place) {
    }

    @Transactional(readOnly = true)
    public AdminForum forum() {
        CompanySpaceSettings s = settingsService.getOrCreate();
        List<AdminRegistration> list = forumRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(r -> new AdminRegistration(r.getId(), r.getForumDate(), r.getCompany(), r.getContactName(),
                        r.getJobTitle(), r.getEmail(), r.getPhone(), r.getAttendees(), r.getSectors(), r.getMessage(),
                        r.getCreatedAt()))
                .toList();
        return new AdminForum(s.isForumEnabled(), s.getForumDate(), s.getForumTitle(), s.getForumIntro(),
                s.getForumPlace(), CompanySpaceDefaults.DEFAULT_FORUM_TITLE, CompanySpaceDefaults.DEFAULT_FORUM_INTRO,
                CompanySpaceDefaults.DEFAULT_FORUM_PLACE, list);
    }

    @Transactional
    public AdminForum updateSettings(ForumSettingsForm f) {
        CompanySpaceSettings s = settingsService.getOrCreate();
        if (f.enabled() != null && f.enabled() != s.isForumEnabled()) {
            s.setForumEnabled(f.enabled());
            audit("Espace entreprise : Forum alternance " + (f.enabled() ? "activé" : "désactivé"), null);
        }
        if (f.date() != null) {
            LocalDate date;
            try {
                date = f.date().isBlank() ? null : LocalDate.parse(f.date().trim());
            } catch (java.time.format.DateTimeParseException e) {
                throw invalid();
            }
            if (!java.util.Objects.equals(date, s.getForumDate())) {
                s.setForumDate(date);
                audit("Espace entreprise : date du Forum alternance → " + (date == null ? "aucune" : date.format(FR_DATE)), null);
            }
        }
        boolean textsChanged = false;
        if (f.title() != null && !java.util.Objects.equals(optional(f.title(), 150), s.getForumTitle())) {
            s.setForumTitle(optional(f.title(), 150));
            textsChanged = true;
        }
        if (f.intro() != null && !java.util.Objects.equals(optional(f.intro(), 4000), s.getForumIntro())) {
            s.setForumIntro(optional(f.intro(), 4000));
            textsChanged = true;
        }
        if (f.place() != null && !java.util.Objects.equals(optional(f.place(), 300), s.getForumPlace())) {
            s.setForumPlace(optional(f.place(), 300));
            textsChanged = true;
        }
        s.setUpdatedAt(Instant.now());
        settingsRepository.save(s);
        // L'activation et la date ont déjà leur entrée dédiée ; les textes reçoivent une entrée commune.
        if (textsChanged) audit("Espace entreprise : textes du Forum alternance modifiés", null);
        return forum();
    }

    @Transactional
    public void deleteRegistration(UUID id) {
        CompanySpaceForumRegistration r = forumRepository.findById(id)
                .orElseThrow(CompanySpaceSettingsService::notFound);
        forumRepository.delete(r);
        audit("Forum alternance : inscription supprimée (" + r.getCompany() + ")", id);
    }

    // ─── Textes affichés (jamais vides) ────────────────────────────────────────────────

    static String title(CompanySpaceSettings s) {
        return s.getForumTitle() == null || s.getForumTitle().isBlank()
                ? CompanySpaceDefaults.DEFAULT_FORUM_TITLE : s.getForumTitle().trim();
    }

    static String intro(CompanySpaceSettings s) {
        return s.getForumIntro() == null || s.getForumIntro().isBlank()
                ? CompanySpaceDefaults.DEFAULT_FORUM_INTRO : s.getForumIntro().trim();
    }

    static String place(CompanySpaceSettings s) {
        return s.getForumPlace() == null || s.getForumPlace().isBlank()
                ? CompanySpaceDefaults.DEFAULT_FORUM_PLACE : s.getForumPlace().trim();
    }

    private static boolean registrationOpen(CompanySpaceSettings s) {
        return !s.getForumDate().isBefore(LocalDate.now(PARIS));
    }

    private void audit(String description, UUID targetId) {
        User actor = userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null);
        auditLogService.log(AuditAction.OTHER, actor, AUDIT_TARGET, targetId, description);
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

    private static AppException invalid() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
    }
}
