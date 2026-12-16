package com.itic.paris.platform.company;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Admin;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceForumRegistration;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceForumRegistrationRepository;
import com.itic.paris.platform.company.repository.CompanySpaceSettingsRepository;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.company.service.CompanySpaceAdminService;
import com.itic.paris.platform.company.service.CompanySpaceSettingsService;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.7 : Forum alternance — page publique, inscription (validation, doublon, robot, limites), e-mails (équipe +
 * accusé de réception), droits STAFF/ADMIN du back-office, purge nocturne. Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.request-rate-limit.per-ip=3",
        "app.company-space.request-rate-limit.global=1000"
})
class CompanyForumIntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String TEAM_EMAIL = "pole-entreprises@itic-fictif.test";

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CompanySpaceSettingsService settingsService;
    @Autowired private CompanySpaceSettingsRepository settingsRepository;
    @Autowired private CompanySpaceForumRegistrationRepository forumRepository;
    @Autowired private CompanySpaceAdminService adminService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Admin admin;
    private Advisor advisor;

    /** Date du forum posée pour les tests : toujours à venir (la date seedée 2027-04-21 périmerait la classe). */
    private static final LocalDate FUTURE_DATE = LocalDate.now().plusDays(120);
    private static final String FUTURE_FR = FUTURE_DATE.format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy"));
    private LocalDate seededDate;

    @BeforeEach
    void setUp() {
        admin = save(new Admin(), "admin.forum@itic-fictif.test", "Alice", "Forum", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.forum@itic-fictif.test", "Nadia", "Forum", RoleEnum.ADVISOR);
        CompanySpaceSettings s = settingsService.getOrCreate();
        seededDate = s.getForumDate();
        s.setNotificationEmail(TEAM_EMAIL);
        s.setForumDate(FUTURE_DATE);
        settingsRepository.save(s);
    }

    @Test
    @DisplayName("Page publique : date (initialisée au 21/04/2027 à la création des réglages), textes par défaut (titre, lieu, intro « entrée gratuite »), inscriptions ouvertes ; forum coupé : page et inscription en 404")
    void publicInfoAndDisabledForum() throws Exception {
        // La création des réglages (setUp) a bien posé la date initiale décidée avec Jules.
        assertThat(seededDate).isEqualTo(LocalDate.of(2027, 4, 21));
        publicCall(get("/public/entreprise/forum")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.date").value(FUTURE_DATE.toString()))
                .andExpect(jsonPath("$.data.title").value("Forum alternance ITIC Paris"))
                .andExpect(jsonPath("$.data.place").value("ITIC Paris, 190 bis boulevard de Charonne, 75020 Paris"))
                .andExpect(jsonPath("$.data.intro").value(org.hamcrest.Matchers.containsString("gratuite")))
                .andExpect(jsonPath("$.data.registrationOpen").value(true));

        CompanySpaceSettings s = settingsService.getOrCreate();
        s.setForumEnabled(false);
        settingsRepository.save(s);
        publicCall(get("/public/entreprise/forum")).andExpect(status().isNotFound());
        register(validForm()).andExpect(status().isNotFound());
        assertThat(forumRepository.count()).isZero();
    }

    @Test
    @DisplayName("Inscription valide : 202, ligne complète enregistrée, e-mail à l'adresse de notification (coordonnées incluses) et accusé de réception à l'entreprise (date, lieu, récapitulatif)")
    void validRegistrationStoresAndSendsBothMails() throws Exception {
        Map<String, Object> form = validForm();
        form.put("email", "RH@Banque-Hemisphere.test");
        register(form).andExpect(status().isAccepted());

        CompanySpaceForumRegistration r = forumRepository.findAll().get(0);
        assertThat(r.getForumDate()).isEqualTo(FUTURE_DATE);
        assertThat(r.getCompany()).isEqualTo("Banque Hémisphère");
        assertThat(r.getContactName()).isEqualTo("Iris Lebrun");
        assertThat(r.getJobTitle()).isEqualTo("Responsable RH");
        assertThat(r.getEmail()).isEqualTo("rh@banque-hemisphere.test");
        assertThat(r.getPhone()).isEqualTo("01 44 55 66 77");
        assertThat(r.getAttendees()).isEqualTo(2);
        assertThat(r.getSectors()).isEqualTo("Banque, assurance");
        assertThat(r.getMessage()).contains("stand");
        assertThat(r.getCreatedAt()).isNotNull();

        verify(emailService).sendCompanySpaceOfferMail(eq(TEAM_EMAIL),
                eq("Forum alternance : inscription de Banque Hémisphère"),
                argThat(m -> m.details().stream().anyMatch(d -> d.equals("E-mail : rh@banque-hemisphere.test"))
                        && m.details().stream().anyMatch(d -> d.equals("Personnes attendues : 2"))));
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@banque-hemisphere.test"),
                eq("Votre inscription au Forum alternance ITIC Paris (" + FUTURE_FR + ")"),
                argThat(m -> m.details().stream().anyMatch(d -> d.equals("Date : " + FUTURE_FR))
                        && m.details().stream().anyMatch(d -> d.startsWith("Lieu : ITIC Paris"))
                        && m.paragraphs().stream().anyMatch(p -> p.contains("gratuite"))));
    }

    @Test
    @DisplayName("Champs obligatoires et bornes : entreprise, contact ou e-mail manquant 400 ; e-mail mal écrit 400 ; nombre de personnes hors de 1 à 20 : 400 — rien n'est enregistré ni envoyé")
    void requiredFieldsAndBounds() throws Exception {
        for (String missing : new String[]{"company", "contactName", "email"}) {
            Map<String, Object> form = validForm();
            form.remove(missing);
            register(form).andExpect(status().isBadRequest());
        }
        Map<String, Object> badEmail = validForm();
        badEmail.put("email", "pas-un-email");
        register(badEmail).andExpect(status().isBadRequest());
        Map<String, Object> zero = validForm();
        zero.put("attendees", 0);
        register(zero).andExpect(status().isBadRequest());
        Map<String, Object> tooMany = validForm();
        tooMany.put("attendees", 21);
        register(tooMany).andExpect(status().isBadRequest());
        assertThat(forumRepository.count()).isZero();
        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Doublon : même adresse e-mail (casse différente) pour la même édition → 409 avec un message clair, jamais une deuxième ligne, aucun e-mail en plus")
    void duplicateEmailSameEditionRefusedClearly() throws Exception {
        register(validForm()).andExpect(status().isAccepted());
        clearInvocations(emailService);

        Map<String, Object> again = validForm();
        again.put("email", "RH@BANQUE-HEMISPHERE.TEST");
        register(again).andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("company-forum-already-registered"));
        assertThat(forumRepository.count()).isEqualTo(1);
        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Robot : champ piège rempli, ou envoi anonyme en moins de 3 secondes → 202 identique mais rien n'est enregistré ni envoyé")
    void robotTrapSilentlyIgnores() throws Exception {
        Map<String, Object> trapped = validForm();
        trapped.put("website", "https://robot.example");
        register(trapped).andExpect(status().isAccepted());

        Map<String, Object> tooFast = validForm();
        tooFast.put("formElapsedMs", 800);
        register(tooFast).andExpect(status().isAccepted());

        assertThat(forumRepository.count()).isZero();
        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Limite de débit : au-delà du plafond par adresse IP sur une heure, 429")
    void rateLimitPerIp() throws Exception {
        String ip = "10.99.99.99";
        for (int i = 1; i <= 3; i++) {
            Map<String, Object> form = validForm();
            form.put("email", "contact" + i + "@societe-fictive.test");
            fromIp(ip, form).andExpect(status().isAccepted());
        }
        fromIp(ip, validForm()).andExpect(status().isTooManyRequests());
    }

    @Test
    @DisplayName("Date passée : les inscriptions sont closes (409 « company-forum-closed »), la page publique l'annonce (registrationOpen=false)")
    void pastDateClosesRegistrations() throws Exception {
        CompanySpaceSettings s = settingsService.getOrCreate();
        s.setForumDate(LocalDate.now().minusDays(1));
        settingsRepository.save(s);
        publicCall(get("/public/entreprise/forum")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registrationOpen").value(false));
        register(validForm()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("company-forum-closed"));
        assertThat(forumRepository.count()).isZero();
    }

    @Test
    @DisplayName("Back-office : liste pour toute l'équipe ; réglages (activer, date, titre, intro, lieu) et suppression réservés aux admins (conseiller 403), journal pris en compte via le service ; sans connexion : refusé")
    void backOfficeRightsAndSettings() throws Exception {
        register(validForm()).andExpect(status().isAccepted());
        UUID id = forumRepository.findAll().get(0).getId();

        // Liste : équipe entière ; la ligne porte l'entreprise et le nombre de personnes.
        perform(get("/company-space/forum"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.registrations[0].company").value("Banque Hémisphère"))
                .andExpect(jsonPath("$.data.registrations[0].attendees").value(2));
        mockMvc.perform(get("/company-space/forum")).andExpect(status().isUnauthorized());

        // Réglages : conseiller 403, admin OK ; la page publique reflète les nouveaux textes et la nouvelle date.
        Map<String, Object> settings = new LinkedHashMap<>();
        settings.put("enabled", true);
        settings.put("date", "2027-06-02");
        settings.put("title", "Forum alternance d'été");
        settings.put("place", "Campus fictif, 75020 Paris");
        settings.put("intro", "Rencontrez nos candidats en personne.");
        perform(put("/company-space/forum/settings").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(settings)), advisor).andExpect(status().isForbidden());
        perform(put("/company-space/forum/settings").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(settings)), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.date").value("2027-06-02"));
        publicCall(get("/public/entreprise/forum")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Forum alternance d'été"))
                .andExpect(jsonPath("$.data.date").value("2027-06-02"))
                .andExpect(jsonPath("$.data.place").value("Campus fictif, 75020 Paris"));
        // Date illisible : 400 sans rien changer.
        perform(put("/company-space/forum/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"date\":\"demain\"}"), admin).andExpect(status().isBadRequest());

        // Suppression : conseiller 403, admin 204, deuxième suppression 404.
        perform(delete("/company-space/forum/registrations/" + id), advisor).andExpect(status().isForbidden());
        perform(delete("/company-space/forum/registrations/" + id), admin).andExpect(status().isNoContent());
        assertThat(forumRepository.count()).isZero();
        perform(delete("/company-space/forum/registrations/" + id), admin).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Purge nocturne : une inscription de plus d'un an disparaît, une récente reste")
    void nightlyPurgeDropsRegistrationsOlderThanOneYear() throws Exception {
        register(validForm()).andExpect(status().isAccepted());
        Map<String, Object> second = validForm();
        second.put("email", "contact@autre-fictive.test");
        register(second).andExpect(status().isAccepted());
        UUID oldId = forumRepository.findAll().get(0).getId();
        entityManager.flush();
        entityManager.createNativeQuery("UPDATE company_space_forum_registrations SET created_at = :old WHERE id = :id")
                .setParameter("old", Instant.now().minus(400, ChronoUnit.DAYS))
                .setParameter("id", oldId)
                .executeUpdate();
        entityManager.clear();

        adminService.purgeOldRequests();

        assertThat(forumRepository.findById(oldId)).isEmpty();
        assertThat(forumRepository.count()).isEqualTo(1);
    }

    // ─── Aides ──────────────────────────────────────────────────────────────────────────

    /** Formulaire valide type (données fictives) ; formElapsedMs réaliste pour passer le piège à robots. */
    private Map<String, Object> validForm() {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("company", "Banque Hémisphère");
        form.put("contactName", "Iris Lebrun");
        form.put("jobTitle", "Responsable RH");
        form.put("email", "rh@banque-hemisphere.test");
        form.put("phone", "01 44 55 66 77");
        form.put("attendees", 2);
        form.put("sectors", "Banque, assurance");
        form.put("message", "Nous aimerions un stand près de l'entrée.");
        form.put("formElapsedMs", 45_000);
        return form;
    }

    private ResultActions register(Map<String, Object> form) throws Exception {
        return publicCall(post("/public/entreprise/forum/inscriptions")
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form)));
    }

    private ResultActions fromIp(String ip, Map<String, Object> form) throws Exception {
        return mockMvc.perform(post("/public/entreprise/forum/inscriptions")
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form))
                .with(r -> {
                    r.setRemoteAddr(ip);
                    return r;
                }));
    }

    private ResultActions publicCall(MockHttpServletRequestBuilder request) throws Exception {
        String ip = "10.15.7." + IP.getAndIncrement();
        return mockMvc.perform(request.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtAuthProvider.createToken(details).get("token")));
    }

    private <T extends User> T save(T user, String email, String firstName, String lastName, RoleEnum role) {
        user.setEmail(email);
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setPassword(passwordEncoder.encode("Password123!"));
        user.setEmailVerified(true);
        user.setRole(roleRepository.findByName(role));
        user.setActive(true);
        return userRepository.save(user);
    }
}
