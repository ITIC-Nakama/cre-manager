package com.itic.paris.platform.company;

import com.itic.paris.platform.company.service.CompanySpaceService;
import com.itic.paris.platform.company.service.CompanySpaceAdminService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.audit.repository.AuditLogRepository;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Admin;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Promotion;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.PromotionRepository;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceAccessToken;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.repository.CompanySpaceAccessTokenRepository;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProfileViewRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyAccessService;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.model.CvDraft;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.model.dtos.builder.CvDraftData;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.cv.repository.CvDraftRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.2 (Espace entreprise v2) : accès aux profils. Cartes anonymisées sans rien remplir, formulaire à deux choix,
 * lien magique de 30 jours (haché, expirable, révocable), fiche entreprise sans doublon, consultations tracées,
 * préremplissage, autocomplétion « Recherche d'entreprises ». Données fictives.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=5",
        "app.company-space.access-rate-limit.per-email=3",
        "app.company-space.access-rate-limit.global=1000"
})
@ExtendWith(OutputCaptureExtension.class)
class CompanyAccessIntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private CvDraftRepository cvDraftRepository;
    @Autowired private CompanySpaceCompanyRepository companyRepository;
    @Autowired private CompanySpaceAccessTokenRepository tokenRepository;
    @Autowired private CompanySpaceProfileViewRepository viewRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private CompanySpaceRequestRepository requestRepository;
    @Autowired private JobOfferRepository jobOfferRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;
    @Autowired private CompanySpaceAdminService adminService;
    @Autowired private com.itic.paris.platform.company.service.CompanyLookupService lookupService;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Admin admin;
    private Advisor advisor;
    private Promotion bachelorRh;
    private Student zephyrine;

    @BeforeEach
    void setUp() throws Exception {
        when(cloudStorage.downloadFile(anyString()))
                .thenAnswer(i -> new ByteArrayInputStream("%PDF-1.4 cv".getBytes(StandardCharsets.UTF_8)));
        admin = save(new Admin(), "admin.acces@itic.fr", "Alice", "Acces", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.acces@itic.fr", "Nadia", "Acces", RoleEnum.ADVISOR);
        bachelorRh = promotion("Bachelor RH Zorglub 2026-2027");
        zephyrine = student("zephyrine.quasimodo@itic.fr", "Zéphyrine", "Quasimodo", CvSource.UPLOAD);
    }

    // ─── Cartes anonymisées ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("Sans accès : aucun nom, CV, portfolio ni contact dans la réponse JSON (page publique et aperçu du back-office)")
    void anonymousCardsNeverLeakIdentity() throws Exception {
        zephyrine.setPhoneNumber("0611223344");
        zephyrine.setPortfolioUrl("https://zephyrine-portfolio.test");
        zephyrine.setAddressLine1("12 rue Imaginaire");
        zephyrine.setPostalCode("93200");
        zephyrine.setCity("Villefictive");
        studentRepository.saveAndFlush(zephyrine);

        for (String body : List.of(publicJson(get("/public/entreprise/formations/bach-rh")),
                json(get("/company-space/programs/" + programId("bach-rh") + "/preview"), advisor))) {
            // Aucune valeur de l'étudiante nulle part dans la réponse (textes de l'école compris)…
            // Lot 15.8 (point 4) : le prénom est sur la carte, jamais le nom de famille.
            assertThat(body).doesNotContain("Quasimodo", "zephyrine.quasimodo@itic.fr", "0611223344",
                    "zephyrine-portfolio", "Imaginaire", "Villefictive", "93200", "cvToken", "portfolioUrl",
                    cvRepository.findByStudentId(zephyrine.getId()).orElseThrow().getId().toString());
            // … et aucun champ d'identité ou de contact dans les cartes.
            String candidates = JSON.writeValueAsString(JsonPath.<Object>read(body, "$.data.candidates"));
            assertThat(candidates).doesNotContain("firstName", "lastName", "email", "phone", "promotion", "address", "city");
            List<Map<String, Object>> cards = JsonPath.read(body, "$.data.candidates[?(@.id == '" + zephyrine.getId() + "')]");
            assertThat(cards).hasSize(1);
            assertThat(cards.get(0)).containsOnlyKeys("id", "name", "initials", "formation", "rhythm", "availability", "zone", "skills",
                    "skillsDeclared", "hasGithub", "hasPortfolio", "hasPhoto")
                    .containsEntry("name", "Zéphyrine Q.").containsEntry("initials", "ZQ").containsEntry("zone", "Seine-Saint-Denis (93)");
        }
        // Sans accès : profil complet et CV refusés (le formulaire s'ouvre côté site).
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.messageKey").value("company-space-access-required"));
    }

    @Test
    @DisplayName("Zone = département du profil, sinon déduit du code postal ; jamais la ville ; aucune zone si rien n'est connu")
    void zoneIsTheDepartment() throws Exception {
        zephyrine.setDepartment("2A");
        zephyrine.setPostalCode("75011");
        zephyrine.setCity("Ajaccio");
        studentRepository.saveAndFlush(zephyrine);
        assertThat(card(zephyrine)).containsEntry("zone", "Corse-du-Sud (2A)");
        String page = publicJson(get("/public/entreprise/formations/bach-rh"));
        assertThat(page).doesNotContain("Ajaccio");

        zephyrine.setDepartment(null);
        studentRepository.saveAndFlush(zephyrine);
        assertThat(card(zephyrine)).containsEntry("zone", "Paris (75)");

        zephyrine.setPostalCode(null);
        studentRepository.saveAndFlush(zephyrine);
        assertThat(card(zephyrine)).containsEntry("zone", null);
    }

    @Test
    @DisplayName("3 compétences clés : celles du CV de la plateforme telles qu'envoyées à la validation (jamais le brouillon modifié depuis) ; sinon celles choisies par l'étudiant, marquées « déclarées » (lot 15.4)")
    void keySkills() throws Exception {
        Student builder = student("noe.builder@itic.fr", "Noé", "Builder", CvSource.BUILDER);
        CvDraftData data = new CvDraftData();
        data.getCompetences().setTechniques(List.of("Brouillon modifié après la validation", "Texte non relu"));
        CvDraft draft = new CvDraft();
        draft.setStudent(builder);
        draft.setData(data);
        draft.setLastSubmittedAt(Instant.now().minus(Duration.ofDays(3)));
        draft.setSubmittedSkills(CompanySpaceService.joinSkills(List.of("Paie", " ", "SIRH", "Droit social", "Excel avancé")));
        cvDraftRepository.saveAndFlush(draft);
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON)
                .content("{\"keySkills\":[\"Ignorée : le CV vient de la plateforme\"]}"), builder).andExpect(status().isOk());
        assertThat(card(builder).get("skills")).isEqualTo(List.of("Paie", "SIRH", "Droit social"));
        // Lot 15.4 : compétences du CV validé, pas la mention « déclarées par l'étudiant ».
        assertThat(card(builder).get("skillsDeclared")).isEqualTo(false);

        // CV envoyé avant ce lot (rien de figé) : le brouillon n'est repris que s'il n'a pas bougé depuis l'envoi.
        draft.setSubmittedSkills(null);
        cvDraftRepository.saveAndFlush(draft);
        entityManager.createQuery("UPDATE CvDraft d SET d.lastSubmittedAt = :t, d.updatedAt = :t WHERE d.id = :id")
                .setParameter("t", Instant.now().minus(Duration.ofDays(3))).setParameter("id", draft.getId()).executeUpdate();
        entityManager.clear();
        assertThat(card(builder).get("skills")).isEqualTo(List.of("Brouillon modifié après la validation", "Texte non relu"));
        entityManager.createQuery("UPDATE CvDraft d SET d.updatedAt = :t WHERE d.id = :id")
                .setParameter("t", Instant.now()).setParameter("id", draft.getId()).executeUpdate();
        entityManager.clear();
        assertThat(card(builder).get("skills")).isEqualTo(List.of("Ignorée : le CV vient de la plateforme"));

        // CV déposé : les compétences choisies dans le profil (3 au plus, 40 caractères chacune).
        assertThat(card(zephyrine).get("skills")).isEqualTo(List.of());
        assertThat(card(zephyrine).get("skillsDeclared")).isEqualTo(false);
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON)
                .content("{\"keySkills\":[\"Recrutement\",\" Gestion   de la paie \",\"\",\"Recrutement\",\"Onboarding\"]}"), zephyrine)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.keySkills", hasSize(3)))
                .andExpect(jsonPath("$.data.visible").value(true));
        assertThat(card(zephyrine).get("skills")).isEqualTo(List.of("Recrutement", "Gestion de la paie", "Onboarding"));
        // Lot 15.4 : saisies par l'étudiant, non relues : la carte porte la mention « déclarées par l'étudiant ».
        assertThat(card(zephyrine).get("skillsDeclared")).isEqualTo(true);
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON)
                .content("{\"keySkills\":[\"a\",\"b\",\"c\",\"d\"]}"), zephyrine)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.messageKey").value("company-space-key-skills-invalid"));
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON)
                .content("{\"keySkills\":[\"" + "x".repeat(41) + "\"]}"), zephyrine)
                .andExpect(status().isBadRequest());
        // Le choix « apparaître » n'est pas touché par l'envoi des compétences seules.
        perform(get("/me/company-space"), zephyrine).andExpect(jsonPath("$.data.visible").value(true))
                .andExpect(jsonPath("$.data.keySkills[0]").value("Recrutement"));
    }

    // ─── Formulaire et lien magique ───────────────────────────────────────────────────

    @Test
    @DisplayName("Choix « voir les profils » : fiche créée, lien de 30 jours par e-mail, jeton stocké haché ; même e-mail = même fiche, mise à jour seulement à l'ouverture du lien")
    void profilesChoiceSendsMagicLink() throws Exception {
        String raw = submitAndCaptureToken(profilesForm("RH@Acme-Fictive.test", "Acme Fictive", "Paul Martin"));
        CompanySpaceCompany company = companyRepository.findByEmail("rh@acme-fictive.test").orElseThrow();
        assertThat(company.getCompanyName()).isEqualTo("Acme Fictive");
        assertThat(company.getTermsAcceptedAt()).isNotNull();
        List<CompanySpaceAccessToken> tokens = tokenRepository.findUsable(company.getId(), Instant.now());
        assertThat(tokens).hasSize(1);
        assertThat(tokens.get(0).getTokenHash()).isEqualTo(CompanyAccessService.hash(raw)).isNotEqualTo(raw).hasSize(64);
        assertThat(raw.length()).isGreaterThanOrEqualTo(43);
        assertThat(tokens.get(0).getExpiresAt()).isCloseTo(Instant.now().plus(Duration.ofDays(30)), within(1, java.time.temporal.ChronoUnit.MINUTES));
        assertThat(tokenRepository.findAll()).noneMatch(t -> t.getTokenHash().equals(raw));

        Map<String, Object> again = profilesForm("rh@acme-fictive.test", "Acme Fictive SAS", "Léa Dubois");
        again.put("siret", "123 456 789 00012");
        again.put("headcount", "20 à 49 salariés");
        again.put("nafCode", "70.22Z");
        again.put("idcc", "1486");
        again.put("headcount", "beaucoup");
        String rawAgain = submitAndCaptureToken(again);
        assertThat(companyRepository.findAll()).filteredOn(c -> c.getEmail().equals("rh@acme-fictive.test")).hasSize(1);
        // N'importe qui peut saisir cette adresse : la fiche ne change pas tant que le lien n'est pas ouvert.
        entityManager.flush();
        entityManager.clear();
        company = companyRepository.findByEmail("rh@acme-fictive.test").orElseThrow();
        assertThat(company.getCompanyName()).isEqualTo("Acme Fictive");
        assertThat(company.getContactName()).isEqualTo("Paul Martin");
        assertThat(company.getSiret()).isNull();
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + rawAgain + "\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.companyName").value("Acme Fictive SAS"));
        entityManager.flush();
        entityManager.clear();
        company = companyRepository.findByEmail("rh@acme-fictive.test").orElseThrow();
        assertThat(company.getCompanyName()).isEqualTo("Acme Fictive SAS");
        assertThat(company.getContactName()).isEqualTo("Léa Dubois");
        assertThat(company.getSiret()).isEqualTo("12345678900012");
        assertThat(company.getHeadcount()).as("effectif hors de la liste officielle : ignoré").isNull();
        assertThat(company.getNafCode()).isEqualTo("70.22Z");
        assertThat(company.getIdcc()).isEqualTo("1486");
        assertThat(offerRepository.findByCompanyIdOrderByCreatedAtDesc(company.getId())).isEmpty();
    }

    @Test
    @DisplayName("Formulaire : case d'usage obligatoire, e-mail et SIRET vérifiés, champ piège ignoré, débit limité par IP et par e-mail")
    void formRules() throws Exception {
        Map<String, Object> noTerms = profilesForm("rh@beta-fictive.test", "Beta", "Eva");
        noTerms.put("termsAccepted", false);
        submitForm(nextIp(), noTerms).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-terms-required"));
        submitForm(nextIp(), profilesForm("pas-un-email", "Beta", "Eva")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-access-invalid"));
        Map<String, Object> badSiret = profilesForm("rh@beta-fictive.test", "Beta", "Eva");
        badSiret.put("siret", "1234");
        submitForm(nextIp(), badSiret).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-siret-invalid"));
        Map<String, Object> robot = profilesForm("robot@spam-fictive.test", "Robot", "Bot");
        robot.put("website", "http://spam");
        submitForm(nextIp(), robot).andExpect(status().isAccepted());
        assertThat(companyRepository.findByEmail("robot@spam-fictive.test")).isEmpty();
        verify(emailService, never()).sendCompanySpaceAccessLink(any(), any(), any(), any(), any(), any(), any());

        // 3 formulaires par e-mail et par jour, quelle que soit l'adresse IP.
        for (int i = 0; i < 3; i++) {
            submitForm(nextIp(), profilesForm("rh@gamma-fictive.test", "Gamma", "Léo")).andExpect(status().isAccepted());
        }
        submitForm(nextIp(), profilesForm("rh@gamma-fictive.test", "Gamma", "Léo")).andExpect(status().isTooManyRequests());
        // 5 formulaires par adresse IP et par heure.
        String ip = nextIp();
        for (int i = 0; i < 5; i++) {
            submitForm(ip, profilesForm("contact" + i + "@delta-fictive.test", "Delta", "Zoé")).andExpect(status().isAccepted());
        }
        submitForm(ip, profilesForm("contact9@delta-fictive.test", "Delta", "Zoé")).andExpect(status().isTooManyRequests());
    }

    @Test
    @DisplayName("Choix « poste à pourvoir » : offre en attente, jamais publiée ; alerte aux valideurs à l'ouverture du lien (adresse prouvée) ; date passée, champ manquant ou formation masquée refusés")
    void offerChoiceCreatesPendingOffer() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"notificationEmail\":\"pole.entreprises@itic.fr\"}"), admin).andExpect(status().isOk());
        long publishedBefore = jobOfferRepository.count();
        Map<String, Object> form = profilesForm("rh@omega-fictive.test", "Omega Fictive", "Paul Martin");
        form.put("choice", "OFFER");
        form.put("offerTitle", "Alternant(e) chargé(e) de recrutement");
        form.put("offerProgramSlug", "bach-rh");
        form.put("offerStartDate", LocalDate.now().plusMonths(2).toString());
        form.put("offerLocation", "Paris 11e");
        String raw = submitAndCaptureToken(form);

        CompanySpaceCompany company = companyRepository.findByEmail("rh@omega-fictive.test").orElseThrow();
        // Avant l'ouverture du lien : ni comptée, ni signalée à l'équipe.
        verify(emailService, never()).sendCompanySpaceRequest(any(), any(), any(), any(), any(), any(), any(), any());
        assertThat(offerRepository.findByCompanyIdAndConfirmedAtIsNull(company.getId())).hasSize(1);
        assertThat(JsonPath.<List<Integer>>read(json(get("/company-space/companies"), advisor),
                "$.data[?(@.email == 'rh@omega-fictive.test')].offers")).containsExactly(0);
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        entityManager.flush();
        assertThat(offerRepository.findByCompanyIdAndConfirmedAtIsNull(company.getId())).isEmpty();
        assertThat(JsonPath.<List<Integer>>read(json(get("/company-space/companies"), advisor),
                "$.data[?(@.email == 'rh@omega-fictive.test')].offers")).containsExactly(1);
        List<CompanySpaceOffer> offers = offerRepository.findByCompanyIdOrderByCreatedAtDesc(company.getId());
        assertThat(offers).hasSize(1);
        assertThat(offers.get(0).getStatus()).isEqualTo(CompanySpaceOffer.Status.PENDING);
        assertThat(offers.get(0).getProgram().getSlug()).isEqualTo("bach-rh");
        assertThat(jobOfferRepository.count()).isEqualTo(publishedBefore);
        // Lot 15.3 : l'alerte part aux valideurs des offres (toute l'équipe par défaut), plus à l'adresse de notification.
        verify(emailService).sendCompanySpaceOfferMail(eq(advisor.getEmail()),
                eq("Offre à valider : Alternant(e) chargé(e) de recrutement (Omega Fictive)"), any());
        verify(emailService, never()).sendCompanySpaceRequest(any(), any(), any(), any(), any(), any(), any(), any());
        verify(emailService).sendCompanySpaceAccessLink(eq("rh@omega-fictive.test"), eq("Paul Martin"), eq("Omega Fictive"),
                anyString(), anyString(), eq("Alternant(e) chargé(e) de recrutement"), anyString());

        form.put("email", "rh@omega2-fictive.test");
        form.put("offerStartDate", LocalDate.now().minusDays(1).toString());
        submitForm(nextIp(), form).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-invalid"));
        form.put("offerStartDate", LocalDate.now().plusMonths(1).toString());
        form.remove("offerProgramSlug");
        submitForm(nextIp(), form).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-invalid"));
        // Formation masquée à l'œil : refusée comme une formation inconnue.
        entityManager.createQuery("UPDATE CompanySpaceProgram p SET p.visible = false WHERE p.slug = 'bach-rh'").executeUpdate();
        entityManager.clear();
        form.put("offerProgramSlug", "bach-rh");
        submitForm(nextIp(), form).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-invalid"));
        assertThat(companyRepository.findByEmail("rh@omega2-fictive.test")).isEmpty();
    }

    @Test
    @DisplayName("Lien magique : le navigateur garde l'accès (cookie HttpOnly, SameSite=Lax) et les infos ; expiré ou révoqué : 410, plus d'accès")
    void magicLinkCookieAndRevocation() throws Exception {
        String raw = submitAndCaptureToken(profilesForm("rh@sigma-fictive.test", "Sigma Fictive", "Inès Moreau"));
        publicCall(get("/public/entreprise/acces/moi")).andExpect(jsonPath("$.data.active").value(false));

        MvcResult opened = publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.companyName").value("Sigma Fictive"))
                .andExpect(jsonPath("$.data.contactName").value("Inès Moreau"))
                .andExpect(jsonPath("$.data.email").value("rh@sigma-fictive.test")).andReturn();
        String setCookie = opened.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie).startsWith(CompanyAccessCookie.NAME + "=" + raw + ";").contains("HttpOnly").contains("SameSite=Lax")
                .contains("Path=/public/entreprise");
        long maxAge = Long.parseLong(setCookie.replaceAll(".*Max-Age=(\\d+).*", "$1"));
        assertThat(maxAge).isBetween(Duration.ofDays(30).minusMinutes(2).getSeconds(), Duration.ofDays(30).getSeconds());
        CompanySpaceCompany company = companyRepository.findByEmail("rh@sigma-fictive.test").orElseThrow();
        assertThat(company.getLastVisitAt()).isNotNull();

        Cookie cookie = new Cookie(CompanyAccessCookie.NAME, raw);
        publicCall(get("/public/entreprise/acces/moi").cookie(cookie)).andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.companyName").value("Sigma Fictive"));
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh").cookie(cookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.firstName").value("Zéphyrine"));

        // Révocation (conseiller) : journal d'audit, le cookie et le lien cessent de marcher.
        perform(post("/company-space/companies/" + company.getId() + "/revoke"), lina()).andExpect(status().isForbidden());
        perform(post("/company-space/companies/" + company.getId() + "/revoke"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.revoked").value(1));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().contains("accès aux profils retiré à Sigma Fictive"));
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh").cookie(cookie))
                .andExpect(status().isForbidden());
        MvcResult me = publicCall(get("/public/entreprise/acces/moi").cookie(cookie)).andExpect(jsonPath("$.data.active").value(false))
                .andReturn();
        assertThat(me.getResponse().getHeader(HttpHeaders.SET_COOKIE)).contains("Max-Age=0");
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isGone())
                .andExpect(jsonPath("$.messageKey").value("company-space-access-expired"));

        // Lien expiré : 410 ; jeton inconnu : 410.
        String expired = submitAndCaptureToken(profilesForm("rh@tau-fictive.test", "Tau Fictive", "Hugo"));
        CompanySpaceAccessToken t = tokenRepository.findByTokenHash(CompanyAccessService.hash(expired)).orElseThrow();
        t.setExpiresAt(Instant.now().minusSeconds(1));
        tokenRepository.saveAndFlush(t);
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + expired + "\"}")).andExpect(status().isGone());
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"inconnu\"}")).andExpect(status().isGone());
        // Oublier l'accès sur ce navigateur : cookie effacé.
        assertThat(publicCall(post("/public/entreprise/acces/quitter")).andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0");
    }

    @Test
    @DisplayName("Durée du lien réglable (admin, 1 à 365 jours, journal d'audit) ; le lien du courriel porte la clé du lien privé")
    void linkDurationSetting() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON).content("{\"accessLinkDays\":0}"), admin)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.messageKey").value("company-space-access-days-invalid"));
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON).content("{\"accessLinkDays\":7}"), advisor)
                .andExpect(status().isForbidden());
        String settings = json(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessLinkDays\":7,\"privateAccess\":true}"), admin);
        assertThat(JsonPath.<Integer>read(settings, "$.data.accessLinkDays")).isEqualTo(7);
        String key = JsonPath.read(settings, "$.data.accessKey");
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().contains("durée du lien d'accès des entreprises 30 → 7 jours"));

        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        submitForm(nextIp(), profilesForm("rh@kappa-fictive.test", "Kappa", "Nina"), key).andExpect(status().isAccepted());
        verify(emailService).sendCompanySpaceAccessLink(eq("rh@kappa-fictive.test"), any(), any(), link.capture(), any(), any(), any());
        assertThat(link.getValue()).startsWith("http://localhost:5173/entreprise/acces?cle=" + key + "#jeton=");
        CompanySpaceCompany company = companyRepository.findByEmail("rh@kappa-fictive.test").orElseThrow();
        assertThat(tokenRepository.findUsable(company.getId(), Instant.now()).get(0).getExpiresAt())
                .isCloseTo(Instant.now().plus(Duration.ofDays(7)), within(1, java.time.temporal.ChronoUnit.MINUTES));
        // Lien privé activé : le formulaire sans la clé répond 404, comme le reste de l'Espace entreprise.
        submitForm(nextIp(), profilesForm("rh@kappa2-fictive.test", "Kappa", "Nina")).andExpect(status().isNotFound());
    }

    // ─── Consultations tracées et préremplissage ──────────────────────────────────────

    @Test
    @DisplayName("Consultations : profil complet et CV enregistrés (entreprise, étudiant, date), visibles au back-office et dans l'export RGPD ; effacées à l'anonymisation")
    void viewsAreTracked() throws Exception {
        String raw = submitAndCaptureToken(profilesForm("rh@lambda-fictive.test", "Lambda Fictive", "Paul"));
        Cookie cookie = new Cookie(CompanyAccessCookie.NAME, raw);
        String profile = publicJson(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh").cookie(cookie));
        assertThat(JsonPath.<String>read(profile, "$.data.lastName")).isEqualTo("Quasimodo");
        assertThat(JsonPath.<String>read(profile, "$.data.promotion")).isEqualTo("Bachelor RH Zorglub 2026-2027");
        String cvToken = JsonPath.read(profile, "$.data.cvToken");
        publicCall(get("/public/entreprise/cv/" + cvToken).cookie(cookie)).andExpect(status().isOk());
        // Rechargement ou retour sur l'onglet dans l'heure : pas de nouvelle consultation.
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh").cookie(cookie)).andExpect(status().isOk());
        publicCall(get("/public/entreprise/cv/" + cvToken).cookie(cookie)).andExpect(status().isOk());
        // Étudiant d'une autre formation (ou inconnu) : 404, rien d'enregistré.
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bts-sio1a").cookie(cookie))
                .andExpect(status().isNotFound());
        entityManager.flush();

        CompanySpaceCompany company = companyRepository.findByEmail("rh@lambda-fictive.test").orElseThrow();
        String companies = json(get("/company-space/companies"), advisor);
        assertThat(JsonPath.<List<Integer>>read(companies, "$.data[?(@.email == 'rh@lambda-fictive.test')].profileViews")).containsExactly(1);
        assertThat(JsonPath.<List<Integer>>read(companies, "$.data[?(@.email == 'rh@lambda-fictive.test')].cvViews")).containsExactly(1);
        assertThat(JsonPath.<List<Object>>read(companies, "$.data[?(@.email == 'rh@lambda-fictive.test')].accessExpiresAt")).doesNotContainNull();
        String views = json(get("/company-space/companies/" + company.getId() + "/views"), advisor);
        assertThat(JsonPath.<List<String>>read(views, "$.data[*].kind")).containsExactlyInAnyOrder("PROFILE", "CV");
        assertThat(JsonPath.<List<String>>read(views, "$.data[*].studentName")).containsOnly("Zéphyrine Quasimodo");
        perform(get("/company-space/companies"), zephyrine).andExpect(status().isForbidden());

        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON).content("{\"keySkills\":[\"Paie\",\"SIRH\"]}"), zephyrine)
                .andExpect(status().isOk());
        perform(get("/gdpr/export"), zephyrine)
                .andExpect(jsonPath("$.data.companySpace.consultations", hasSize(2)))
                .andExpect(jsonPath("$.data.userProfile.keySkills", hasSize(2)))
                .andExpect(jsonPath("$.data.companySpace.consultations[0].company").value("Lambda Fictive"));

        perform(patch("/gdpr/students/" + zephyrine.getId() + "/anonymize"), admin).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertThat(viewRepository.findByStudentIdOrderByViewedAtDesc(zephyrine.getId())).isEmpty();
    }

    @Test
    @DisplayName("Préremplissage : « Ce profil m'intéresse » envoyé avec un accès est rattaché à la fiche de l'entreprise")
    void requestLinkedToCompany() throws Exception {
        String raw = submitAndCaptureToken(profilesForm("rh@mu-fictive.test", "Mu Fictive", "Paul"));
        Cookie cookie = new Cookie(CompanyAccessCookie.NAME, raw);
        publicCall(post("/public/entreprise/demandes").cookie(cookie).contentType(MediaType.APPLICATION_JSON)
                .content("{\"slug\":\"bach-rh\",\"candidateId\":\"" + zephyrine.getId() + "\",\"company\":\"Mu Fictive\","
                        + "\"contactName\":\"Paul\",\"email\":\"rh@mu-fictive.test\",\"message\":\"Bonjour\"}"))
                .andExpect(status().isAccepted());
        entityManager.flush();
        CompanySpaceRequest r = requestRepository.findByStudentIdOrderByCreatedAtDesc(zephyrine.getId()).get(0);
        assertThat(r.getCompanyAccount()).isNotNull();
        assertThat(r.getCompanyAccount().getEmail()).isEqualTo("rh@mu-fictive.test");
    }

    @Test
    @DisplayName("Conservation : fiche sans visite ni formulaire depuis un an effacée la nuit, avec ses liens et consultations ; visite récente : gardée ; consultations et liens expirés de plus d'un an effacés")
    void inactiveCompaniesArePurged() throws Exception {
        String oldRaw = submitAndCaptureToken(profilesForm("rh@ancienne-fictive.test", "Ancienne Fictive", "Paul"));
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh")
                .cookie(new Cookie(CompanyAccessCookie.NAME, oldRaw))).andExpect(status().isOk());
        submitAndCaptureToken(profilesForm("rh@visiteuse-fictive.test", "Visiteuse Fictive", "Eva"));
        submitAndCaptureToken(profilesForm("rh@recente-fictive.test", "Recente Fictive", "Lou"));
        entityManager.flush();
        Instant longAgo = Instant.now().minus(Duration.ofDays(400));
        entityManager.createQuery("UPDATE CompanySpaceCompany c SET c.updatedAt = :t, c.lastVisitAt = :t WHERE c.email = 'rh@ancienne-fictive.test'")
                .setParameter("t", longAgo).executeUpdate();
        // Formulaire ancien mais visite récente : gardée.
        entityManager.createQuery("UPDATE CompanySpaceCompany c SET c.updatedAt = :t, c.lastVisitAt = :now WHERE c.email = 'rh@visiteuse-fictive.test'")
                .setParameter("t", longAgo).setParameter("now", Instant.now()).executeUpdate();
        UUID oldId = companyRepository.findByEmail("rh@ancienne-fictive.test").orElseThrow().getId();
        entityManager.clear();

        adminService.purgeOldRequests();
        entityManager.flush();
        entityManager.clear();

        assertThat(companyRepository.findByEmail("rh@ancienne-fictive.test")).isEmpty();
        assertThat(tokenRepository.findUsable(oldId, Instant.now())).isEmpty();
        assertThat(viewRepository.findByCompanyIdOrderByViewedAtDesc(oldId)).isEmpty();
        assertThat(companyRepository.findByEmail("rh@visiteuse-fictive.test")).isPresent();
        assertThat(companyRepository.findByEmail("rh@recente-fictive.test")).isPresent();

        // Entreprise active : consultation de plus d'un an et lien expiré depuis plus d'un an effacés, le reste gardé.
        String raw = submitAndCaptureToken(profilesForm("rh@recente-fictive.test", "Recente Fictive", "Lou"));
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh")
                .cookie(new Cookie(CompanyAccessCookie.NAME, raw))).andExpect(status().isOk());
        entityManager.flush();
        UUID recentId = companyRepository.findByEmail("rh@recente-fictive.test").orElseThrow().getId();
        entityManager.createQuery("UPDATE CompanySpaceProfileView v SET v.viewedAt = :t").setParameter("t", longAgo).executeUpdate();
        entityManager.createQuery("UPDATE CompanySpaceAccessToken t SET t.expiresAt = :t WHERE t.tokenHash <> :keep")
                .setParameter("t", longAgo).setParameter("keep", CompanyAccessService.hash(raw)).executeUpdate();
        entityManager.clear();
        adminService.purgeOldRequests();
        entityManager.flush();
        entityManager.clear();
        assertThat(viewRepository.findByCompanyIdOrderByViewedAtDesc(recentId)).isEmpty();
        assertThat(tokenRepository.findAll()).extracting(CompanySpaceAccessToken::getTokenHash)
                .containsExactly(CompanyAccessService.hash(raw));
        assertThat(companyRepository.findByEmail("rh@recente-fictive.test")).isPresent();
    }

    // ─── API Recherche d'entreprises ──────────────────────────────────────────────────

    @Test
    @DisplayName("Recherche d'entreprises : SIRET, effectif, NAF et IDCC ; API absente ou texte trop court : liste vide (saisie manuelle), mise en cache")
    void companyLookup() throws Exception {
        when(lookupClient.search("Acme Fictive")).thenReturn(JSON.readTree("""
                {"results":[{"nom_complet":"ACME FICTIVE","siren":"123456789","activite_principale":"70.22Z",
                  "tranche_effectif_salarie":"12","complements":{"liste_idcc":["1486"]},
                  "siege":{"siret":"12345678900012","libelle_commune":"PARIS","liste_idcc":["1486","2098"]}}]}
                """));
        String body = publicJson(get("/public/entreprise/recherche-entreprises?q=Acme Fictive"));
        assertThat(JsonPath.<String>read(body, "$.data[0].name")).isEqualTo("ACME FICTIVE");
        assertThat(JsonPath.<String>read(body, "$.data[0].siret")).isEqualTo("12345678900012");
        assertThat(JsonPath.<String>read(body, "$.data[0].headcount")).isEqualTo("20 à 49 salariés");
        assertThat(JsonPath.<String>read(body, "$.data[0].nafCode")).isEqualTo("70.22Z");
        assertThat(JsonPath.<String>read(body, "$.data[0].idcc")).isEqualTo("1486, 2098");
        publicJson(get("/public/entreprise/recherche-entreprises?q=acme fictive"));
        verify(lookupClient, times(1)).search(anyString());

        when(lookupClient.search("Panne Fictive")).thenThrow(new org.springframework.web.client.ResourceAccessException("timeout"));
        assertThat(JsonPath.<List<Object>>read(publicJson(get("/public/entreprise/recherche-entreprises?q=Panne Fictive")), "$.data")).isEmpty();
        // API en panne : plus aucun appel pendant une minute (les frappes suivantes ne bloquent pas le serveur).
        assertThat(JsonPath.<List<Object>>read(publicJson(get("/public/entreprise/recherche-entreprises?q=Autre Fictive")), "$.data")).isEmpty();
        verify(lookupClient, never()).search("Autre Fictive");
        org.springframework.test.util.ReflectionTestUtils.setField(lookupService, "pausedUntil", Instant.EPOCH);
        assertThat(JsonPath.<List<Object>>read(publicJson(get("/public/entreprise/recherche-entreprises?q=ab")), "$.data")).isEmpty();
        verify(lookupClient, never()).search("ab");
    }

    // ─── Corrections du 12/12 : piège à robots (durée de saisie) et demandes en attente ─────

    @Test
    @DisplayName("Envoi en moins de 3 s = robot : ignoré sans erreur mais journalisé (sans donnée personnelle) ; durée normale acceptée")
    void tooFastSubmissionIsSilentlyIgnoredAndLogged(CapturedOutput output) throws Exception {
        Map<String, Object> fast = profilesForm("robot2@spam-fictive.test", "Spam Fictive", "Bot");
        fast.put("formElapsedMs", 800);
        submitForm(nextIp(), fast).andExpect(status().isAccepted());
        assertThat(companyRepository.findByEmail("robot2@spam-fictive.test")).isEmpty();
        verify(emailService, never()).sendCompanySpaceAccessLink(any(), any(), any(), any(), any(), any(), any());
        assertThat(output.getOut()).contains("trop vite").doesNotContain("robot2@spam-fictive.test", "Spam Fictive");

        Map<String, Object> human = profilesForm("rh@lente-fictive.test", "Lente Fictive", "Eva");
        human.put("formElapsedMs", 8_500);
        submitForm(nextIp(), human).andExpect(status().isAccepted());
        assertThat(companyRepository.findByEmail("rh@lente-fictive.test")).isPresent();
    }

    @Test
    @DisplayName("Champ piège rempli : journalisé (sans donnée personnelle), et « Ce profil m'intéresse » protégé comme le formulaire d'accès")
    void honeypotIsLoggedOnBothPublicForms(CapturedOutput output) throws Exception {
        Map<String, Object> robot = profilesForm("robot3@spam-fictive.test", "Spam Fictive", "Bot");
        robot.put("website", "http://spam");
        submitForm(nextIp(), robot).andExpect(status().isAccepted());
        assertThat(output.getOut()).contains("champ piège").doesNotContain("robot3@spam-fictive.test");

        // « Ce profil m'intéresse » : envoi trop rapide ignoré de la même façon.
        long before = requestRepository.count();
        publicCall(post("/public/entreprise/demandes").contentType(MediaType.APPLICATION_JSON)
                .content("{\"company\":\"Spam Fictive\",\"contactName\":\"Bot\",\"email\":\"robot4@spam-fictive.test\","
                        + "\"message\":\"Bonjour\",\"formElapsedMs\":500}")).andExpect(status().isAccepted());
        assertThat(requestRepository.count()).isEqualTo(before);
        assertThat(output.getOut()).doesNotContain("robot4@spam-fictive.test");

        // Mais avec un accès valable, le formulaire arrive prérempli : un envoi en moins de 3 s est humain
        // et doit être enregistré (seul le champ piège reste éliminatoire).
        String raw = submitAndCaptureToken(profilesForm("rh@verte-fictive.test", "Verte Fictive", "Lia"));
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        publicCall(post("/public/entreprise/demandes").cookie(new Cookie(CompanyAccessCookie.NAME, raw))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"company\":\"Verte Fictive\",\"contactName\":\"Lia\",\"email\":\"rh@verte-fictive.test\","
                        + "\"message\":\"Ce profil nous intéresse\",\"formElapsedMs\":900}"))
                .andExpect(status().isAccepted());
        assertThat(requestRepository.count()).isEqualTo(before + 1);
    }

    @Test
    @DisplayName("Demande d'accès en attente : l'entreprise reste en attente quelle que soit l'adresse (même SIRET), même repassée en « accordées automatiquement »")
    void pendingCompanyStaysPendingWhateverTheAddress() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessApprovalRequired\":true}"), admin).andExpect(status().isOk());
        Map<String, Object> first = profilesForm("contact@koala-fictive.test", "Koala Fictive", "Ana");
        first.put("siret", "11122233300011");
        submitForm(nextIp(), first).andExpect(status().isAccepted());

        // Même SIRET, autre adresse, toujours en mode « après validation » : en attente aussi.
        Map<String, Object> second = profilesForm("autre@koala-fictive.test", "Koala Fictive", "Bob");
        second.put("siret", "11122233300011");
        submitForm(nextIp(), second).andExpect(status().isAccepted());

        // Réglage repassé à « accordées automatiquement » : la demande en attente ne s'accorde pas toute seule,
        // ni pour la même adresse, ni pour une autre adresse avec le même SIRET.
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessApprovalRequired\":false}"), admin).andExpect(status().isOk());
        Map<String, Object> third = profilesForm("troisieme@koala-fictive.test", "Koala Fictive", "Zoé");
        third.put("siret", "11122233300011");
        submitForm(nextIp(), third).andExpect(status().isAccepted());
        submitForm(nextIp(), first).andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceAccessLink(any(), any(), any(), any(), any(), any(), any());
        assertThat(companyRepository.findByEmail("contact@koala-fictive.test").orElseThrow().getApprovedAt()).isNull();
        assertThat(companyRepository.findByEmail("troisieme@koala-fictive.test").orElseThrow().getApprovedAt()).isNull();

        // Une entreprise sans lien avec cette demande reçoit bien son lien directement (mode automatique).
        submitAndCaptureToken(profilesForm("rh@libre-fictive.test", "Libre Fictive", "Lou"));
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private Map<String, Object> card(Student student) throws Exception {
        List<Map<String, Object>> cards = JsonPath.read(publicJson(get("/public/entreprise/formations/bach-rh")),
                "$.data.candidates[?(@.id == '" + student.getId() + "')]");
        assertThat(cards).hasSize(1);
        return cards.get(0);
    }

    private Map<String, Object> profilesForm(String email, String company, String contactName) {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        return form;
    }

    /** Envoie le formulaire et récupère le jeton du lien reçu par e-mail (courriel simulé). */
    private String submitAndCaptureToken(Map<String, Object> form) throws Exception {
        submitForm(nextIp(), form).andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(form.get("email").toString().toLowerCase()), any(), any(),
                link.capture(), any(), any(), any());
        String last = link.getAllValues().get(link.getAllValues().size() - 1);
        return last.replaceAll(".*#jeton=([^&]+)$", "$1");
    }

    private ResultActions submitForm(String ip, Map<String, Object> form) throws Exception {
        return submitForm(ip, form, null);
    }

    private ResultActions submitForm(String ip, Map<String, Object> form, String key) throws Exception {
        return mockMvc.perform(post("/public/entreprise/acces" + (key == null ? "" : "?cle=" + key))
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form))
                .with(r -> {
                    r.setRemoteAddr(ip);
                    return r;
                }));
    }

    private static String nextIp() {
        return "10.95." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
    }

    private ResultActions publicCall(MockHttpServletRequestBuilder request) throws Exception {
        String ip = nextIp();
        return mockMvc.perform(request.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    private String publicJson(MockHttpServletRequestBuilder request) throws Exception {
        return publicCall(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private String json(MockHttpServletRequestBuilder request, User as) throws Exception {
        return perform(request, as).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtAuthProvider.createToken(details).get("token")));
    }

    private String programId(String slug) throws Exception {
        String programs = json(get("/company-space/programs"), advisor);
        return JsonPath.<List<String>>read(programs, "$.data[?(@.slug == '" + slug + "')].id").get(0);
    }

    private Student lina() {
        return zephyrine;
    }

    private Promotion promotion(String name) {
        Promotion p = new Promotion();
        p.setName(name);
        return promotionRepository.save(p);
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

    /** Étudiant de Bachelor RH avec un CV validé (déposé ou fait sur la plateforme). */
    private Student student(String email, String firstName, String lastName, CvSource source) {
        Student s = save(new Student(), email, firstName, lastName, RoleEnum.STUDENT);
        s.setPromotion(bachelorRh);
        s.setAdvisor(advisor);
        s = studentRepository.save(s);
        CV cv = new CV();
        cv.setStudent(s);
        cv.setFilePath("cvs/" + s.getId() + "-1.pdf");
        cv.setStatut(cvStatutRepository.findByCode(CVStatutCode.VALIDE).orElseThrow());
        cv.setSource(source);
        cvRepository.save(cv);
        return s;
    }
}
