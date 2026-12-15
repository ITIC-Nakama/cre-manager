package com.itic.paris.platform.company;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.alerts.repository.OfferProgramLinkRepository;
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
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.company.service.CompanySpaceAdminService;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.jobboard.model.JobOffer;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.messaging.model.ConversationMessage;
import com.itic.paris.platform.messaging.repository.ConversationMessageRepository;
import com.itic.paris.platform.messaging.repository.ConversationRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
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

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.3 : offres déposées par les entreprises (formulaire d'accès et « Proposer une offre à ce candidat »), file
 * « Offres à valider », valideurs réglables, publication, refus, plafond par jour, RGPD. Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanyOfferIntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private CompanySpaceCompanyRepository companyRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private JobOfferRepository jobOfferRepository;
    @Autowired private ContractTypeRepository contractTypeRepository;
    @Autowired private OfferProgramLinkRepository linkRepository;
    @Autowired private ConversationRepository conversationRepository;
    @Autowired private ConversationMessageRepository messageRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;
    @Autowired private CompanySpaceAdminService adminService;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Admin admin;
    private Advisor advisor;
    private Advisor relations;
    private Promotion bachelorRh;
    private Student zephyrine;

    @BeforeEach
    void setUp() throws Exception {
        when(cloudStorage.downloadFile(anyString()))
                .thenAnswer(i -> new ByteArrayInputStream("%PDF-1.4 cv".getBytes(StandardCharsets.UTF_8)));
        admin = save(new Admin(), "admin.offres@itic.fr", "Alice", "Offres", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.offres@itic.fr", "Nadia", "Offres", RoleEnum.ADVISOR);
        Advisor r = new Advisor();
        r.setJobTitle("Chargée de relations entreprises");
        relations = save(r, "relations.offres@itic.fr", "Romane", "Offres", RoleEnum.ADVISOR);
        bachelorRh = promotion("Bachelor RH Offres 2026-2027");
        zephyrine = student("zephyrine.offres@itic.fr", "Zéphyrine", "Quasimodo", bachelorRh);
    }

    // ─── « Proposer une offre à ce candidat » ─────────────────────────────────────────

    @Test
    @DisplayName("Proposer une offre : accès requis (403), candidat hors formation (404), champ manquant (400) ; sinon offre en attente liée au candidat, valideurs prévenus, rien publié ni envoyé à l'étudiant")
    void proposeRequiresAccessAndAVisibleCandidate() throws Exception {
        long published = jobOfferRepository.count();
        Cookie cookie = access("rh@kappa-fictive.test", "Kappa Fictive", "Hugo Bernard");
        Student other = student("autre.offres@itic.fr", "Octave", "Ailleurs", promotion("Mastère Finance Offres 2026-2027"));
        clearInvocations(emailService);

        propose(null, proposal(zephyrine.getId())).andExpect(status().isForbidden());
        propose(cookie, proposal(other.getId())).andExpect(status().isNotFound());
        propose(cookie, proposal(UUID.randomUUID())).andExpect(status().isNotFound());
        Map<String, Object> noTitle = proposal(zephyrine.getId());
        noTitle.put("title", " ");
        propose(cookie, noTitle).andExpect(status().isBadRequest());
        Map<String, Object> past = proposal(zephyrine.getId());
        past.put("startDate", LocalDate.now().minusDays(1).toString());
        propose(cookie, past).andExpect(status().isBadRequest());
        assertThat(offerRepository.findAll()).isEmpty();

        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.getStatus()).isEqualTo(CompanySpaceOffer.Status.PENDING);
        assertThat(offer.getStudent().getId()).isEqualTo(zephyrine.getId());
        assertThat(offer.getConfirmedAt()).isNotNull();
        assertThat(offer.getDescription()).isEqualTo("Recrutement et intégration des alternants.");
        assertThat(offer.getProgram().getSlug()).isEqualTo("bach-rh");
        // Règle vide : toute l'équipe active est prévenue ; l'étudiante, jamais avant la validation.
        for (User u : List.of(admin, advisor, relations)) {
            verify(emailService).sendCompanySpaceOfferMail(eq(u.getEmail()),
                    eq("Offre à valider : Alternant(e) chargé(e) de recrutement (Kappa Fictive)"), any(OfferMail.class));
        }
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(zephyrine.getEmail()), anyString(), any());
        assertThat(conversationRepository.findByStudentId(zephyrine.getId())).isEmpty();
        assertThat(jobOfferRepository.count()).isEqualTo(published);
    }

    @Test
    @DisplayName("Plafond réglable : au-delà de N offres par entreprise sur 24 heures, 429 (formulaire et proposition confondus)")
    void dailyCapPerCompany() throws Exception {
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON).content("{\"dailyCap\":2}"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.dailyCap").value(2));
        Cookie cookie = access("rh@lambda-fictive.test", "Lambda Fictive", "Léa Petit");
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-cap"));
        assertThat(offerRepository.findAll()).hasSize(2);
    }

    // ─── File « Offres à valider » ────────────────────────────────────────────────────

    @Test
    @DisplayName("File : seules les offres à l'adresse prouvée (lien ouvert) y entrent ; la pastille compte les offres en attente")
    void queueOnlyShowsConfirmedOffers() throws Exception {
        String raw = submitOfferForm("rh@mu-fictive.test", "Mu Fictive", "Paul Martin");
        assertThat(JsonPath.<List<Object>>read(json(get("/company-space/offers"), advisor), "$.data.content")).isEmpty();
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.offersToValidate"))
                .isZero();

        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        entityManager.flush();
        String queue = json(get("/company-space/offers"), advisor);
        assertThat(JsonPath.<List<String>>read(queue, "$.data.content[*].companyName")).containsExactly("Mu Fictive");
        assertThat(JsonPath.<List<String>>read(queue, "$.data.content[*].description"))
                .containsExactly("Recrutement, sourcing et entretiens.");
        assertThat(JsonPath.<Integer>read(queue, "$.data.pendingCount")).isEqualTo(1);
        assertThat(JsonPath.<Boolean>read(queue, "$.data.canDecide")).isTrue();
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.offersToValidate"))
                .isEqualTo(1);
        // L'alerte part aux valideurs à l'ouverture du lien.
        verify(emailService).sendCompanySpaceOfferMail(eq(advisor.getEmail()),
                eq("Offre à valider : Alternant(e) chargé(e) de recrutement (Mu Fictive)"), any(OfferMail.class));
        perform(get("/company-space/offers?status=NIMPORTEQUOI"), advisor).andExpect(status().isBadRequest());
        perform(get("/company-space/offers"), zephyrine).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Valider : publiée dans « Offres d'emploi » (offre ITIC, étiquette Espace entreprise, formation visée, adresse de candidature), message et e-mail au candidat, e-mail à l'entreprise ; deuxième décision : 409")
    void approvePublishesAndNotifies() throws Exception {
        Cookie cookie = access("rh@nu-fictive.test", "Nu Fictive", "Jeanne Roux");
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        UUID id = offerRepository.findAll().get(0).getId();
        clearInvocations(emailService);

        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", "Alternant(e) chargé(e) de recrutement H/F");
        form.put("contractTypeId", alternance());
        form.put("applyEmail", "Candidatures@nu-fictive.test");
        // Champs de publication manquants : 400, rien n'est publié.
        perform(post("/company-space/offers/" + id + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content("{\"applyEmail\":\"pas-une-adresse\"}"), advisor).andExpect(status().isBadRequest());
        String body = json(post("/company-space/offers/" + id + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)), advisor);
        assertThat(JsonPath.<String>read(body, "$.data.status")).isEqualTo("APPROVED");
        assertThat(JsonPath.<String>read(body, "$.data.decidedBy")).isEqualTo("Nadia Offres");
        entityManager.flush();
        entityManager.clear();

        CompanySpaceOffer offer = offerRepository.findById(id).orElseThrow();
        JobOffer job = jobOfferRepository.findById(offer.getJobOffer().getId()).orElseThrow();
        assertThat(job.getTitle()).isEqualTo("Alternant(e) chargé(e) de recrutement H/F");
        assertThat(job.getCompany()).isEqualTo("Nu Fictive");
        assertThat(job.getEmailCandidature()).isEqualTo("candidatures@nu-fictive.test");
        assertThat(job.getContractType().getLabel()).isEqualTo("Alternance");
        assertThat(job.getDescription()).startsWith("Recrutement et intégration des alternants.").contains("Formation visée : ");
        assertThat(job.getCompanySpaceOrigin()).isEqualTo(1);
        assertThat(linkRepository.findByOffer(job.getId())).extracting(l -> l.getId().getProgramId())
                .containsExactly(offer.getProgram().getId());
        perform(get("/jobboard/offers/" + job.getId()), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fromCompanySpace").value(true));

        // Le candidat : message signé du valideur, rattaché à l'entreprise, et un e-mail (pas de relance en plus).
        var conversation = conversationRepository.findByStudentId(zephyrine.getId()).orElseThrow();
        List<ConversationMessage> messages = messageRepository.findAllInOrder(conversation.getId());
        assertThat(messages).hasSize(1);
        assertThat(messages.get(0).getCompany().getCompanyName()).isEqualTo("Nu Fictive");
        assertThat(messages.get(0).getAuthor().getId()).isEqualTo(advisor.getId());
        assertThat(messages.get(0).getBody()).contains("Offre proposée par Nu Fictive")
                .contains("/student/offres?offre=" + job.getId());
        assertThat(conversation.getStudentNotifiedMessageId()).isEqualTo(messages.get(0).getId());
        verify(emailService).sendCompanySpaceOfferMail(eq(zephyrine.getEmail()), eq("Nu Fictive vous propose une offre"),
                argThat(m -> m.ctaUrl().endsWith("/student/offres?offre=" + job.getId())));
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@nu-fictive.test"),
                eq("Votre offre est publiée : Alternant(e) chargé(e) de recrutement H/F"), any(OfferMail.class));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().contains("de Nu Fictive validée et publiée (proposée à un candidat)"));

        perform(post("/company-space/offers/" + id + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)), admin).andExpect(status().isConflict());
        perform(post("/company-space/offers/" + id + "/refuse"), admin).andExpect(status().isConflict());
        assertThat(JsonPath.<List<String>>read(json(get("/company-space/offers?status=APPROVED"), advisor),
                "$.data.content[*].jobOfferId")).containsExactly(job.getId().toString());
    }

    @Test
    @DisplayName("Corriger puis refuser : modification au journal, jamais publiée, e-mail à l'entreprise avec le motif")
    void editThenRefuse() throws Exception {
        long published = jobOfferRepository.count();
        Cookie cookie = access("rh@xi-fictive.test", "Xi Fictive", "Marc Blanc");
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        UUID id = offerRepository.findAll().get(0).getId();
        clearInvocations(emailService);

        perform(put("/company-space/offers/" + id).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"abc\"}"), advisor)
                .andExpect(status().isBadRequest());
        perform(put("/company-space/offers/" + id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Chargé(e) de recrutement\",\"location\":\"Lyon 3e\"}"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Chargé(e) de recrutement"))
                .andExpect(jsonPath("$.data.location").value("Lyon 3e"));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().contains("offre « Chargé(e) de recrutement » de Xi Fictive modifiée avant validation"));

        perform(post("/company-space/offers/" + id + "/refuse").contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Poste hors de nos formations.\"}"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REFUSED"))
                .andExpect(jsonPath("$.data.refusalReason").value("Poste hors de nos formations."));
        assertThat(jobOfferRepository.count()).isEqualTo(published);
        assertThat(conversationRepository.findByStudentId(zephyrine.getId())).isEmpty();
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@xi-fictive.test"),
                eq("Votre offre n'a pas été retenue : Chargé(e) de recrutement"),
                argThat(m -> "Poste hors de nos formations.".equals(m.quote())));
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(zephyrine.getEmail()), anyString(), any());
        perform(put("/company-space/offers/" + id).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Autre titre\"}"),
                advisor).andExpect(status().isConflict());
    }

    // ─── Qui valide ───────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Valideurs réglables : par fonction (casse ignorée) ou personne nommée ; les autres ne décident pas (403) et n'ont pas de pastille ; un admin décide toujours")
    void validatorsAreConfigurable() throws Exception {
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"jobTitles\":[\"chargée de relations   ENTREPRISES\"]}"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.validators[*].name").value(org.hamcrest.Matchers.contains("Romane Offres")));
        Cookie cookie = access("rh@omicron-fictive.test", "Omicron Fictive", "Lina Garnier");
        clearInvocations(emailService);
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        UUID id = offerRepository.findAll().get(0).getId();
        // L'alerte ne part qu'aux valideurs.
        verify(emailService).sendCompanySpaceOfferMail(eq(relations.getEmail()), anyString(), any());
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(advisor.getEmail()), anyString(), any());
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(admin.getEmail()), anyString(), any());

        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.offersToValidate")).isZero();
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), relations), "$.data.offersToValidate"))
                .isEqualTo(1);
        assertThat(JsonPath.<Boolean>read(json(get("/company-space/offers"), advisor), "$.data.canDecide")).isFalse();
        assertThat(JsonPath.<Boolean>read(json(get("/company-space/offers"), admin), "$.data.canDecide")).isTrue();
        perform(post("/company-space/offers/" + id + "/refuse"), advisor).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-not-validator"));
        perform(put("/company-space/offers/" + id).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Autre titre\"}"),
                advisor).andExpect(status().isForbidden());

        // Personne nommée : la conseillère devient valideuse.
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"validatorIds\":[\"" + advisor.getId() + "\"]}"), admin).andExpect(status().isOk());
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.offersToValidate"))
                .isEqualTo(1);
        // Un compte désactivé ne valide plus, même nommé.
        advisor.setActive(false);
        userRepository.saveAndFlush(advisor);
        assertThat(JsonPath.<List<String>>read(json(get("/company-space/offer-settings"), admin), "$.data.validators[*].name"))
                .containsExactly("Romane Offres");
        // Rôle choisi : tous les admins (et la fonction reste valable).
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"roles\":[\"ADMIN\"],\"validatorIds\":[]}"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roles[0]").value("ADMIN"));
        perform(post("/company-space/offers/" + id + "/refuse"), admin).andExpect(status().isOk());
    }

    @Test
    @DisplayName("Réglages des valideurs : admin seulement (403 pour un conseiller), valeurs hors bornes refusées (400, rien d'enregistré), changement au journal")
    void offerSettingsAreAdminOnlyAndValidated() throws Exception {
        perform(get("/company-space/offer-settings"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.dailyCap").value(3))
                .andExpect(jsonPath("$.data.knownJobTitles[0]").value("Chargée de relations entreprises"));
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON).content("{\"dailyCap\":5}"), advisor)
                .andExpect(status().isForbidden());
        for (String bad : List.of("{\"dailyCap\":0}", "{\"dailyCap\":51}", "{\"roles\":[\"STUDENT\"]}", "{\"roles\":[\"PIRATE\"]}",
                "{\"validatorIds\":[\"" + zephyrine.getId() + "\"]}", "{\"validatorIds\":[\"" + UUID.randomUUID() + "\"]}",
                "{\"jobTitles\":[\"" + "x".repeat(101) + "\"]}")) {
            perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON).content(bad), admin)
                    .andExpect(status().isBadRequest());
        }
        perform(get("/company-space/offer-settings"), admin).andExpect(jsonPath("$.data.dailyCap").value(3))
                .andExpect(jsonPath("$.data.roles").isEmpty()).andExpect(jsonPath("$.data.validatorIds").isEmpty());
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"roles\":[\"ADVISOR\"],\"dailyCap\":5}"), admin).andExpect(status().isOk());
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().contains("validation des offres modifiée")
                && l.getDescription().contains("rôles : ADVISOR") && l.getDescription().contains("plafond 3 → 5"));
    }

    // ─── Relecture : correctifs ──────────────────────────────────────────────────────

    @Test
    @DisplayName("Offre du formulaire glissée par un tiers (adresse de l'entreprise) : confirmée seulement par SON lien, jamais par celui de l'entreprise ; elle ne compte pas dans le plafond")
    void forgedOfferNeedsItsOwnLink() throws Exception {
        Cookie cookie = access("rh@rho-fictive.test", "Rho Fictive", "Lou Perrin");
        clearInvocations(emailService);
        // Un tiers dépose 3 offres au nom de l'entreprise (liens jamais ouverts).
        String forged = null;
        for (int i = 0; i < 3; i++) {
            forged = submitOfferForm("rh@rho-fictive.test", "Rho Fictive", "Lou Perrin");
        }
        // L'entreprise propose quand même son offre (plafond de 3 : les offres non confirmées ne comptent pas).
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        // L'entreprise ouvre un nouveau lien à elle : les offres du tiers restent hors de la file.
        String own = access("rh@rho-fictive.test", "Rho Fictive", "Lou Perrin").getValue();
        assertThat(own).isNotEqualTo(forged);
        entityManager.flush();
        assertThat(offerRepository.findAll()).filteredOn(o -> o.getConfirmedAt() != null).hasSize(1);
        assertThat(offerRepository.findAll()).filteredOn(o -> o.getConfirmedAt() == null).hasSize(3);
        // Le lien envoyé avec une offre la confirme, elle seule, et une seule fois (une deuxième ouverture n'alerte plus).
        clearInvocations(emailService);
        for (int i = 0; i < 2; i++) {
            publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"token\":\"" + forged + "\"}")).andExpect(status().isOk());
        }
        entityManager.flush();
        assertThat(offerRepository.findAll()).filteredOn(o -> o.getConfirmedAt() != null).hasSize(2);
        verify(emailService).sendCompanySpaceOfferMail(eq(advisor.getEmail()), anyString(), any());
    }

    @Test
    @DisplayName("Nom d'entreprise d'un seul caractère refusé dès le formulaire (« Offres d'emploi » en exige 2)")
    void oneLetterCompanyNameIsRefused() throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", " X ");
        form.put("contactName", "Lou Perrin");
        form.put("email", "rh@x-fictive.test");
        form.put("termsAccepted", true);
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isBadRequest());
        assertThat(companyRepository.findByEmail("rh@x-fictive.test")).isEmpty();
    }

    @Test
    @DisplayName("Candidat devenu inactif avant la validation : publiée quand même, ni message ni e-mail, et l'entreprise n'apprend pas qu'elle lui a été transmise")
    void inactiveCandidateGetsNothing() throws Exception {
        Cookie cookie = access("rh@sigma2-fictive.test", "Sigma Fictive", "Lou Perrin");
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        UUID id = offerRepository.findAll().get(0).getId();
        zephyrine.setActive(false);
        studentRepository.saveAndFlush(zephyrine);
        clearInvocations(emailService);
        perform(post("/company-space/offers/" + id + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content("{\"contractTypeId\":\"" + alternance() + "\",\"applyEmail\":\"rh@sigma2-fictive.test\"}"), advisor)
                .andExpect(status().isOk());
        assertThat(conversationRepository.findByStudentId(zephyrine.getId())).isEmpty();
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(zephyrine.getEmail()), anyString(), any());
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@sigma2-fictive.test"), anyString(),
                argThat(m -> m.paragraphs().stream().noneMatch(p -> p.contains("transmise au candidat"))));
    }

    // ─── RGPD ─────────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("RGPD : l'export de l'étudiant liste les offres qui lui ont été proposées ; à l'anonymisation, elles ne le désignent plus")
    void gdprExportAndAnonymization() throws Exception {
        Cookie cookie = access("rh@pi-fictive.test", "Pi Fictive", "Noé Faure");
        propose(cookie, proposal(zephyrine.getId())).andExpect(status().isAccepted());
        entityManager.flush();

        var export = adminService.exportFor(zephyrine);
        assertThat(export.getOffers()).hasSize(1);
        assertThat(export.getOffers().get(0).company()).isEqualTo("Pi Fictive");
        assertThat(export.getOffers().get(0).status()).isEqualTo("PENDING");

        adminService.deleteAllFor(zephyrine);
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.getStudent()).isNull();
        assertThat(offerRepository.findByStudent(zephyrine.getId())).isEmpty();
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private Map<String, Object> proposal(UUID studentId) {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("slug", "bach-rh");
        form.put("studentId", studentId);
        form.put("title", "Alternant(e) chargé(e) de recrutement");
        form.put("startDate", LocalDate.now().plusMonths(2).toString());
        form.put("location", "Paris 11e");
        form.put("description", "Recrutement et intégration des alternants.");
        return form;
    }

    private ResultActions propose(Cookie cookie, Map<String, Object> form) throws Exception {
        MockHttpServletRequestBuilder request = post("/public/entreprise/offres").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form));
        return publicCall(cookie == null ? request : request.cookie(cookie));
    }

    /** Entreprise avec un accès valable : formulaire « profils », lien ouvert, cookie. */
    private Cookie access(String email, String company, String contactName) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        String raw = submitAndCaptureToken(form);
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        assertThat(companyRepository.findByEmail(email)).isPresent();
        return new Cookie(CompanyAccessCookie.NAME, raw);
    }

    /** Choix « J'ai un poste à pourvoir » du formulaire d'accès (lien pas encore ouvert). */
    private String submitOfferForm(String email, String company, String contactName) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "OFFER");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        form.put("offerTitle", "Alternant(e) chargé(e) de recrutement");
        form.put("offerProgramSlug", "bach-rh");
        form.put("offerStartDate", LocalDate.now().plusMonths(2).toString());
        form.put("offerLocation", "Paris 11e");
        form.put("offerDescription", "Recrutement, sourcing et entretiens.");
        return submitAndCaptureToken(form);
    }

    private String submitAndCaptureToken(Map<String, Object> form) throws Exception {
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(form.get("email").toString()), any(), any(),
                link.capture(), any(), any(), any());
        String last = link.getAllValues().get(link.getAllValues().size() - 1);
        return last.replaceAll(".*#jeton=([^&]+)$", "$1");
    }

    private UUID alternance() {
        return contractTypeRepository.findByLabel("Alternance").orElseThrow().getId();
    }

    private static String nextIp() {
        return "10.96." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
    }

    private ResultActions publicCall(MockHttpServletRequestBuilder request) throws Exception {
        String ip = nextIp();
        return mockMvc.perform(request.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    private String json(MockHttpServletRequestBuilder request, User as) throws Exception {
        return perform(request, as).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtAuthProvider.createToken(details).get("token")));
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

    /** Étudiant de la promotion donnée, avec un CV validé. */
    private Student student(String email, String firstName, String lastName, Promotion promotion) {
        Student s = save(new Student(), email, firstName, lastName, RoleEnum.STUDENT);
        s.setPromotion(promotion);
        s.setAdvisor(advisor);
        s = studentRepository.save(s);
        CV cv = new CV();
        cv.setStudent(s);
        cv.setFilePath("cvs/" + s.getId() + "-1.pdf");
        cv.setStatut(cvStatutRepository.findByCode(CVStatutCode.VALIDE).orElseThrow());
        cv.setSource(CvSource.UPLOAD);
        cvRepository.save(cv);
        return s;
    }
}
