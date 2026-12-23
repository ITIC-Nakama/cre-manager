package com.itic.paris.platform.company.service;

import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceOfferValidator;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferValidatorRepository;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import lombok.extern.slf4j.Slf4j;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Lot 15.3 : qui valide les offres déposées par les entreprises, et l'alerte « nouvelle offre à valider ».
 * <ul>
 *   <li>Rien de choisi dans les réglages (ni rôle, ni fonction, ni personne) : toute l'équipe valide (conseillers et
 *   admins actifs).</li>
 *   <li>Sinon, valide qui a l'un des rôles choisis, OU l'une des fonctions choisies (champ « Fonction » d'un conseiller,
 *   casse ignorée), OU fait partie des personnes nommées.</li>
 *   <li>Un admin peut toujours décider (il règle la liste et ne doit jamais se retrouver bloqué) ; l'alerte, elle, ne
 *   part qu'aux valideurs.</li>
 * </ul>
 * Composant à part (sans dépendance vers les autres services de l'Espace entreprise) : le formulaire d'accès s'en sert
 * pour le plafond et l'alerte sans créer de cycle.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CompanyOfferValidators {

    public static final Set<RoleEnum> STAFF_ROLES = EnumSet.of(RoleEnum.ADVISOR, RoleEnum.ADMIN);
    private static final DateTimeFormatter FR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRANCE);
    static final String KICKER = "Espace entreprise · ITIC Paris";

    /** Règle en vigueur : vide partout = toute l'équipe. */
    public record Rule(Set<RoleEnum> roles, Set<String> jobTitles, Set<UUID> people) {
        public boolean open() {
            return roles.isEmpty() && jobTitles.isEmpty() && people.isEmpty();
        }
    }

    private final CompanySpaceSettingsService settingsService;
    private final UserRepository userRepository;
    private final CompanySpaceOfferValidatorRepository validatorRepository;
    private final CompanySpaceOfferRepository offerRepository;
    private final NotificationEmailService notificationEmailService;
    private final FixedWindowRateLimiter rateLimiter;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    /** Alertes « offre à valider » par jour, tous valideurs confondus (au-delà : pastille seule, sans e-mail). */
    @Value("${app.company-space.offer-alert.global-per-day:100}")
    private int alertsPerDay;

    public Rule rule() {
        CompanySpaceSettings s = settingsService.getOrCreate();
        return new Rule(parseRoles(s.getOfferValidatorRoles()), parseJobTitles(s.getOfferValidatorJobTitles()),
                validatorRepository.findAll().stream().map(CompanySpaceOfferValidator::getUserId)
                        .collect(Collectors.toCollection(LinkedHashSet::new)));
    }

    /** Membre actif de l'équipe qui reçoit l'alerte et voit la pastille. */
    public static boolean isValidator(User user, Rule rule) {
        if (user == null || !user.isActive() || user.getRole() == null || !STAFF_ROLES.contains(user.getRole().getName())) {
            return false;
        }
        if (rule.open() || rule.roles().contains(user.getRole().getName()) || rule.people().contains(user.getId())) {
            return true;
        }
        return user instanceof Advisor advisor && advisor.getJobTitle() != null
                && rule.jobTitles().contains(normalizeTitle(advisor.getJobTitle()));
    }

    public boolean isValidator(User user) {
        return isValidator(user, rule());
    }

    /** Peut valider, modifier ou refuser : un valideur, ou un admin (toujours). */
    public boolean canDecide(User user) {
        if (user != null && user.isActive() && user.getRole() != null && user.getRole().getName() == RoleEnum.ADMIN) {
            return true;
        }
        return isValidator(user);
    }

    /** Valideurs actuels (actifs), par nom. */
    public List<User> validators() {
        Rule rule = rule();
        return userRepository.findActiveStaff().stream().filter(u -> isValidator(u, rule)).toList();
    }

    /**
     * Plafond réglable : offres de cette entreprise entrées dans la file sur 24 heures glissantes (formulaire et « Proposer
     * une offre » confondus). Seules les offres confirmées comptent : un tiers qui saisit l'adresse de l'entreprise dans le
     * formulaire ne peut pas lui faire atteindre le plafond. Au-delà : 429.
     */
    public void checkDailyCap(CompanySpaceCompany company) {
        if (company == null || company.getId() == null) {
            return;
        }
        int cap = settingsService.getOrCreate().getOfferDailyCap();
        long recent = offerRepository.countByCompanyIdAndConfirmedAtIsNotNullAndCreatedAtAfter(company.getId(),
                Instant.now().minus(Duration.ofDays(1)));
        if (recent >= cap) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.COMPANY_SPACE_OFFER_CAP);
        }
    }

    /**
     * Alerte « nouvelle offre à valider » : un e-mail à chaque valideur (la pastille du back-office suit d'elle-même).
     * L'offre est d'abord écrite en base (une erreur d'écriture n'envoie rien). Au-delà de `alertsPerDay` offres signalées
     * dans la journée, plus d'e-mail (la pastille reste) : pas de rafale si le formulaire est abusé.
     */
    public void alert(CompanySpaceOffer offer) {
        offerRepository.flush();
        if (!rateLimiter.tryAcquire("company-space-offer-alert:global", alertsPerDay, Duration.ofDays(1))) {
            log.warn("Espace entreprise : plafond de {} alertes d'offres par jour atteint, offre {} signalée par la pastille seule",
                    alertsPerDay, offer.getId());
            return;
        }
        CompanySpaceCompany company = offer.getCompany();
        List<String> paragraphs = new ArrayList<>();
        paragraphs.add(company.getCompanyName() + " a déposé une offre dans l'Espace entreprise. Rien n'est publié ni envoyé "
                + "à un étudiant avant votre validation.");
        if (offer.getStudent() != null) {
            paragraphs.add("Elle est proposée à un candidat précis : " + offer.getStudent().getFirstName() + " "
                    + offer.getStudent().getLastName() + ". Une fois validée, elle arrive dans sa messagerie.");
        }
        String subject = "Offre à valider : " + offer.getTitle() + " (" + company.getCompanyName() + ")";
        for (User v : validators()) {
            notificationEmailService.sendCompanySpaceOfferMail(v.getEmail(), subject, new OfferMail(KICKER,
                    "Nouvelle offre à valider", v.getFirstName(), paragraphs, details(offer), null,
                    frontendUrl + "/supervisor/espace-entreprise?onglet=offres", "Relire l'offre →"));
        }
    }

    /** Lignes du cadre « offre » des e-mails. */
    static List<String> details(CompanySpaceOffer offer) {
        List<String> lines = new ArrayList<>();
        lines.add("Poste : " + offer.getTitle());
        if (!offer.getPrograms().isEmpty()) {
            lines.add("Formation(s) visée(s) : " + offer.getPrograms().stream()
                    .map(com.itic.paris.platform.company.model.CompanySpaceProgram::displayName)
                    .collect(Collectors.joining(", ")));
        } else if (offer.getProgram() != null) {
            lines.add("Formation visée : " + offer.getProgram().fullName());
        } else if (offer.isProgramsUnknown()) {
            lines.add("Formation visée : au choix de l'équipe du Pôle Entreprises");
        }
        if (offer.getContractType() != null) {
            lines.add("Contrat : " + offer.getContractType().getLabel());
        }
        if (offer.getRhythm() != null && !offer.getRhythm().isBlank()) {
            lines.add("Rythme : " + offer.getRhythm().trim());
        }
        lines.add("Démarrage : " + offer.getStartDate().format(FR_DATE));
        lines.add("Lieu : " + offer.getLocation()
                + (offer.getRemoteWork() != null ? " · " + remoteLabel(offer.getRemoteWork()) : ""));
        // Jamais l'adresse elle-même : ce récapitulatif part aussi au candidat à qui l'offre est proposée.
        if (offer.getCandidateRouting() != null) {
            lines.add("Candidatures : " + (offer.isSchoolRouted() ? "présélection par ITIC Paris"
                    : "envoyées directement à l'entreprise"));
        }
        return lines;
    }

    /** Libellé FR du télétravail (ONSITE/HYBRID/REMOTE), pour les e-mails et l'offre publiée. */
    public static String remoteLabel(String code) {
        return switch (code == null ? "" : code) {
            case "HYBRID" -> "Télétravail possible";
            case "REMOTE" -> "Télétravail complet";
            case "ONSITE" -> "Présentiel";
            default -> code;
        };
    }

    // ─── Réglages stockés en texte ────────────────────────────────────────────────────

    public static Set<RoleEnum> parseRoles(String stored) {
        Set<RoleEnum> roles = EnumSet.noneOf(RoleEnum.class);
        if (stored == null) {
            return roles;
        }
        for (String part : stored.split(",")) {
            String p = part.trim();
            if (!p.isEmpty()) {
                try {
                    RoleEnum r = RoleEnum.valueOf(p);
                    if (STAFF_ROLES.contains(r)) roles.add(r);
                } catch (IllegalArgumentException ignored) {
                    // valeur inconnue : ignorée
                }
            }
        }
        return roles;
    }

    public static Set<String> parseJobTitles(String stored) {
        if (stored == null || stored.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(stored.split("\n")).map(CompanyOfferValidators::normalizeTitle).filter(t -> !t.isEmpty())
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    static String normalizeTitle(String title) {
        return title == null ? "" : title.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }
}
