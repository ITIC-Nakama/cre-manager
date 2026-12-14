package com.itic.paris.platform.company;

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
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.repository.CompanySpaceAccessTokenRepository;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.company.service.CompanySpaceAdminService;
import com.itic.paris.platform.crm.model.Application;
import com.itic.paris.platform.crm.repository.ApplicationRepository;
import com.itic.paris.platform.crm.repository.ApplicationStatusRepository;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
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
import java.time.Duration;
import java.time.Instant;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.4 : écran Entreprises (bloquer, supprimer), demandes d'accès « après validation par ITIC », critère de contrat des
 * candidats visibles, durée de conservation des fiches, libellé « Entreprise · nom » dans la messagerie. Données fictives.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanySpaceLot154IntegrationTest {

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
    @Autowired private CompanySpaceAccessTokenRepository tokenRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private com.itic.paris.platform.company.repository.CompanySpaceRequestRepository requestRepository;
    @Autowired private com.itic.paris.platform.company.repository.CompanySpaceProfileViewRepository viewRepository;
    @Autowired private com.itic.paris.platform.jobboard.repository.JobOfferRepository jobOfferRepository;
    @Autowired private ContractTypeRepository contractTypeRepository;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private ApplicationStatusRepository applicationStatusRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;
    @Autowired private CompanySpaceAdminService adminService;
    @Autowired private com.itic.paris.platform.company.repository.CompanySpaceBlockedIdentityRepository blockedIdentityRepository;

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
        admin = save(new Admin(), "admin.lot154@itic.fr", "Alice", "Blocage", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.lot154@itic.fr", "Nadia", "Blocage", RoleEnum.ADVISOR);
        bachelorRh = promotion("Bachelor RH Lot154 2026-2027");
        zephyrine = student("zephyrine.lot154@itic.fr", "Zéphyrine", bachelorRh);
    }

    // ─── Bloquer / débloquer ──────────────────────────────────────────────────────────

    @Test
    @DisplayName("Bloquer (conseiller) : liens retirés (cookie refusé), offres en attente refusées sans e-mail, nouveau formulaire sans effet ni e-mail ; débloquer rétablit la demande ; audit ; étudiant 403")
    void blockAndUnblock() throws Exception {
        Cookie cookie = access("rh@omega-fictive.test", "Omega Fictive", "Hugo Bernard");
        propose(cookie, proposal()).andExpect(status().isAccepted());
        UUID id = companyRepository.findByEmail("rh@omega-fictive.test").orElseThrow().getId();
        clearInvocations(emailService);

        block(id, true, zephyrine).andExpect(status().isForbidden());
        block(id, true, advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.blocked").value(true))
                .andExpect(jsonPath("$.data.blockedAt").isNotEmpty());
        entityManager.flush();
        entityManager.clear();

        // Le cookie ne vaut plus rien ; l'offre en attente est refusée, sans e-mail à l'entreprise.
        propose(cookie, proposal()).andExpect(status().isForbidden());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.getStatus()).isEqualTo(CompanySpaceOffer.Status.REFUSED);
        assertThat(offer.getRefusalReason()).isEqualTo("Entreprise bloquée par ITIC");
        assertThat(tokenRepository.findUsable(id, Instant.now())).isEmpty();
        verify(emailService, never()).sendCompanySpaceOfferMail(eq("rh@omega-fictive.test"), anyString(), any());

        // Nouveau formulaire : même réponse (202), mais ni lien ni e-mail, ni nouveau jeton.
        long tokens = tokenRepository.count();
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("rh@omega-fictive.test", "Omega Fictive", "Hugo Bernard"))))
                .andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceAccessLink(eq("rh@omega-fictive.test"), any(), any(), any(), any(), any(), any());
        assertThat(tokenRepository.count()).isEqualTo(tokens);
        // Même SIRET, autre adresse : le blocage ne se contourne pas en changeant d'e-mail.
        Map<String, Object> other = profilesForm("contact@omega2-fictive.test", "Omega Fictive", "Hugo Bernard");
        other.put("siret", "12345678900012");
        entityManager.createQuery("UPDATE CompanySpaceCompany c SET c.siret = '12345678900012' WHERE c.id = :id")
                .setParameter("id", id).executeUpdate();
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(other))).andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceAccessLink(eq("contact@omega2-fictive.test"), any(), any(), any(), any(), any(), any());
        assertThat(companyRepository.findByEmail("contact@omega2-fictive.test")).isEmpty();
        // Corps vide ou mal nommé : 400, jamais un déblocage par défaut.
        perform(put("/company-space/companies/" + id + "/blocked").contentType(MediaType.APPLICATION_JSON).content("{}"), advisor)
                .andExpect(status().isBadRequest());
        perform(put("/company-space/companies/" + id + "/blocked").contentType(MediaType.APPLICATION_JSON).content("{\"block\":true}"), advisor)
                .andExpect(status().isBadRequest());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findById(id).orElseThrow().isBlocked()).isTrue();

        block(id, false, advisor).andExpect(status().isOk()).andExpect(jsonPath("$.data.blocked").value(false));
        entityManager.flush();
        submitAndCaptureToken(profilesForm("rh@omega-fictive.test", "Omega Fictive", "Hugo Bernard"));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().startsWith("Espace entreprise : entreprise bloquée, Omega Fictive"));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().equals("Espace entreprise : entreprise débloquée, Omega Fictive"));
        block(UUID.randomUUID(), true, advisor).andExpect(status().isNotFound());
    }

    // ─── Supprimer ────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Supprimer une fiche : administrateur seulement (conseiller 403) ; fiche, liens, offres non publiées et demandes « Ce profil m'intéresse » effacés ; offre publiée gardée ; audit sans autre donnée que le nom")
    void deleteIsAdminOnly() throws Exception {
        Cookie cookie = access("rh@psi-fictive.test", "Psi Fictive", "Léa Petit");
        propose(cookie, proposal()).andExpect(status().isAccepted());
        propose(cookie, proposal()).andExpect(status().isAccepted());
        UUID id = companyRepository.findByEmail("rh@psi-fictive.test").orElseThrow().getId();
        // Une offre publiée (validée), une restée en attente, une demande « Ce profil m'intéresse » rattachée à la fiche.
        UUID published = offerRepository.findAll().get(0).getId();
        Map<String, Object> approve = new LinkedHashMap<>();
        approve.put("title", "Alternant(e) RH H/F");
        approve.put("contractTypeId", contractTypeRepository.findByLabel("Alternance").orElseThrow().getId());
        approve.put("applyEmail", "candidatures@psi-fictive.test");
        perform(post("/company-space/offers/" + published + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(approve)), advisor).andExpect(status().isOk());
        UUID jobId = offerRepository.findById(published).orElseThrow().getJobOffer().getId();
        publicCall(post("/public/entreprise/demandes").cookie(cookie).contentType(MediaType.APPLICATION_JSON)
                .content("{\"slug\":\"bach-rh\",\"candidateId\":\"" + zephyrine.getId() + "\",\"company\":\"Psi Fictive\","
                        + "\"contactName\":\"Léa Petit\",\"email\":\"rh@psi-fictive.test\",\"message\":\"Bonjour\"}"))
                .andExpect(status().isAccepted());
        entityManager.flush();
        assertThat(requestRepository.findByStudentIdOrderByCreatedAtDesc(zephyrine.getId())).hasSize(1);

        perform(delete("/company-space/companies/" + id), advisor).andExpect(status().isForbidden());
        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findById(id)).isEmpty();
        assertThat(tokenRepository.findAll()).noneMatch(t -> t.getCompany() != null && id.equals(t.getCompany().getId()));
        assertThat(offerRepository.findAll()).isEmpty();
        assertThat(requestRepository.findByStudentIdOrderByCreatedAtDesc(zephyrine.getId())).isEmpty();
        assertThat(jobOfferRepository.findById(jobId)).isPresent();
        assertThat(auditLogRepository.findAll()).anyMatch(l -> "Espace entreprise : fiche entreprise supprimée, Psi Fictive"
                .equals(l.getDescription()));
        propose(cookie, proposal()).andExpect(status().isForbidden());
        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Supprimer une entreprise bloquée ne lève pas le blocage : trace minimale (SIRET, empreinte de l'e-mail, sans nom ni adresse en clair) ; même adresse ou même SIRET sans effet ; levée par l'équipe (audit), puis nouvelle demande possible")
    void deletingBlockedCompanyKeepsTheBlock() throws Exception {
        access("rh@kappa-fictive.test", "Kappa Fictive", "Rose Martin");
        UUID id = companyRepository.findByEmail("rh@kappa-fictive.test").orElseThrow().getId();
        entityManager.createQuery("UPDATE CompanySpaceCompany c SET c.siret = '98765432100019' WHERE c.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.clear();
        block(id, true, advisor).andExpect(status().isOk());
        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findById(id)).isEmpty();
        assertThat(blockedIdentityRepository.findAll()).singleElement().satisfies(b -> {
            assertThat(b.getSiret()).isEqualTo("98765432100019");
            assertThat(b.getEmailSha256()).hasSize(64).doesNotContain("kappa");
            assertThat(b.getBlockedAt()).isNotNull();
        });
        assertThat(auditLogRepository.findAll()).anyMatch(l ->
                "Espace entreprise : fiche entreprise supprimée, Kappa Fictive (blocage conservé)".equals(l.getDescription()));
        clearInvocations(emailService);

        // Même adresse (casse différente) : réponse habituelle, rien de créé ni d'envoyé.
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("RH@Kappa-Fictive.test", "Kappa Fictive", "Rose Martin"))))
                .andExpect(status().isAccepted());
        // Même SIRET, autre adresse : pareil.
        Map<String, Object> other = profilesForm("contact@kappa2-fictive.test", "Kappa Deux", "Rose Martin");
        other.put("siret", "98765432100019");
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(other))).andExpect(status().isAccepted());
        entityManager.flush();
        assertThat(companyRepository.findByEmail("rh@kappa-fictive.test")).isEmpty();
        assertThat(companyRepository.findByEmail("contact@kappa2-fictive.test")).isEmpty();
        verify(emailService, never()).sendCompanySpaceAccessLink(anyString(), any(), any(), any(), any(), any(), any());

        // Liste (équipe) : SIRET et dates seulement ; étudiant 403.
        UUID trace = blockedIdentityRepository.findAll().get(0).getId();
        perform(get("/company-space/blocked-companies"), zephyrine).andExpect(status().isForbidden());
        perform(get("/company-space/blocked-companies"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].siret").value("98765432100019"))
                .andExpect(jsonPath("$.data[0].emailSha256").doesNotExist());
        // Levée : la trace part (audit), l'entreprise peut redemander un accès.
        perform(delete("/company-space/blocked-companies/" + trace), zephyrine).andExpect(status().isForbidden());
        perform(delete("/company-space/blocked-companies/" + trace), advisor).andExpect(status().isNoContent());
        perform(delete("/company-space/blocked-companies/" + trace), advisor).andExpect(status().isNotFound());
        entityManager.flush();
        assertThat(blockedIdentityRepository.findAll()).isEmpty();
        assertThat(auditLogRepository.findAll()).anyMatch(l ->
                "Espace entreprise : blocage levé pour une entreprise supprimée, SIRET 98765432100019".equals(l.getDescription()));
        submitAndCaptureToken(profilesForm("rh@kappa-fictive.test", "Kappa Fictive", "Rose Martin"));
    }

    @Test
    @DisplayName("Supprimer une entreprise non bloquée ne laisse aucune trace : elle peut redemander un accès")
    void deletingUnblockedCompanyLeavesNoTrace() throws Exception {
        access("rh@lambda-fictive.test", "Lambda Fictive", "Paul Simon");
        UUID id = companyRepository.findByEmail("rh@lambda-fictive.test").orElseThrow().getId();
        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNoContent());
        entityManager.flush();
        assertThat(blockedIdentityRepository.findAll()).isEmpty();
        assertThat(auditLogRepository.findAll()).anyMatch(l ->
                "Espace entreprise : fiche entreprise supprimée, Lambda Fictive".equals(l.getDescription()));
        submitAndCaptureToken(profilesForm("rh@lambda-fictive.test", "Lambda Fictive", "Paul Simon"));
    }

    // ─── Demandes d'accès « après validation par ITIC » ───────────────────────────────

    @Test
    @DisplayName("Validation par ITIC : « Demande bien reçue » sans lien, valideurs prévenus, file et pastille ; jeton inutilisable avant l'accord ; accorder envoie le lien (qui ouvre l'accès) ; deuxième décision 409 ; entreprise déjà validée : lien direct")
    void approvalQueue() throws Exception {
        enableApproval();
        clearInvocations(emailService);
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(offerForm("rh@rho-fictive.test", "Rho Fictive", "Paul Martin"))))
                .andExpect(status().isAccepted());
        entityManager.flush();

        verify(emailService, never()).sendCompanySpaceAccessLink(eq("rh@rho-fictive.test"), any(), any(), any(), any(), any(), any());
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@rho-fictive.test"), eq("Votre demande d'accès aux profils d'ITIC Paris"),
                argThat(m -> "Demande bien reçue".equals(m.heading())));
        verify(emailService).sendCompanySpaceOfferMail(eq(advisor.getEmail()), eq("Demande d'accès à valider : Rho Fictive"),
                any(OfferMail.class));
        CompanySpaceCompany company = companyRepository.findByEmail("rh@rho-fictive.test").orElseThrow();
        assertThat(company.getApprovedAt()).isNull();
        assertThat(tokenRepository.findUsable(company.getId(), Instant.now())).isEmpty();

        String queue = json(get("/company-space/access-requests"), advisor);
        assertThat(JsonPath.<List<String>>read(queue, "$.data.content[*].companyName")).containsExactly("Rho Fictive");
        assertThat(JsonPath.<List<Boolean>>read(queue, "$.data.content[*].firstRequest")).containsExactly(true);
        assertThat(JsonPath.<List<String>>read(queue, "$.data.content[*].offerTitle"))
                .containsExactly("Alternant(e) chargé(e) de recrutement");
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.accessToApprove"))
                .isEqualTo(1);
        perform(get("/company-space/access-requests"), zephyrine).andExpect(status().isForbidden());
        String requestId = JsonPath.<List<String>>read(queue, "$.data.content[*].id").get(0);

        perform(post("/company-space/access-requests/" + requestId + "/approve"), advisor).andExpect(status().isNoContent());
        entityManager.flush();
        String raw = capturedToken("rh@rho-fictive.test");
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findByEmail("rh@rho-fictive.test").orElseThrow().getApprovedAt()).isNotNull();
        // L'offre du formulaire est confirmée à l'ouverture du lien, comme d'habitude.
        assertThat(offerRepository.findAll()).singleElement().satisfies(o -> assertThat(o.getConfirmedAt()).isNotNull());
        assertThat(JsonPath.<List<Object>>read(json(get("/company-space/access-requests"), advisor), "$.data.content")).isEmpty();
        assertThat(auditLogRepository.findAll()).anyMatch(l -> "Espace entreprise : demande d'accès accordée à Rho Fictive"
                .equals(l.getDescription()));

        perform(post("/company-space/access-requests/" + requestId + "/approve"), admin).andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("company-space-access-decided"));
        perform(post("/company-space/access-requests/" + requestId + "/refuse"), admin).andExpect(status().isConflict());

        // Déjà validée une fois : le lien part directement, sans passer par la file.
        clearInvocations(emailService);
        submitAndCaptureToken(profilesForm("rh@rho-fictive.test", "Rho Fictive", "Paul Martin"));
        assertThat(JsonPath.<List<Object>>read(json(get("/company-space/access-requests"), advisor), "$.data.content")).isEmpty();
    }

    @Test
    @DisplayName("Refuser une première demande : fiche et offre effacées, e-mail « Demande non retenue » avec le motif ; refuser et bloquer : fiche gardée, bloquée, nouveau formulaire sans effet")
    void refuseAndRefuseWithBlock() throws Exception {
        enableApproval();
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(offerForm("rh@tau-fictive.test", "Tau Fictive", "Noé Faure"))))
                .andExpect(status().isAccepted());
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("rh@upsilon-fictive.test", "Upsilon Fictive", "Eva Roux"))))
                .andExpect(status().isAccepted());
        entityManager.flush();
        List<String> ids = JsonPath.read(json(get("/company-space/access-requests"), advisor), "$.data.content[*].id");
        assertThat(ids).hasSize(2);

        perform(post("/company-space/access-requests/" + ids.get(0) + "/refuse").contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Offre hors de nos formations.\"}"), advisor).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findByEmail("rh@tau-fictive.test")).isEmpty();
        assertThat(offerRepository.findAll()).isEmpty();
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@tau-fictive.test"), eq("Votre demande d'accès aux profils d'ITIC Paris"),
                argThat(m -> "Demande non retenue".equals(m.heading()) && "Offre hors de nos formations.".equals(m.quote())));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> "Espace entreprise : demande d'accès refusée à Tau Fictive (fiche effacée)"
                .equals(l.getDescription()));

        perform(post("/company-space/access-requests/" + ids.get(1) + "/refuse").contentType(MediaType.APPLICATION_JSON)
                .content("{\"block\":true}"), advisor).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        CompanySpaceCompany upsilon = companyRepository.findByEmail("rh@upsilon-fictive.test").orElseThrow();
        assertThat(upsilon.isBlocked()).isTrue();
        clearInvocations(emailService);
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("rh@upsilon-fictive.test", "Upsilon Fictive", "Eva Roux"))))
                .andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceOfferMail(eq("rh@upsilon-fictive.test"), anyString(), any());
        verify(emailService, never()).sendCompanySpaceOfferMail(eq(advisor.getEmail()), anyString(), any());
        assertThat(JsonPath.<List<Object>>read(json(get("/company-space/access-requests"), advisor), "$.data.content")).isEmpty();
    }

    @Test
    @DisplayName("Deux demandes en attente de la même entreprise : pas « Première demande » ; en refuser une garde la fiche (l'autre reste à décider)")
    void twoPendingRequestsKeepTheCompany() throws Exception {
        enableApproval();
        for (int i = 0; i < 2; i++) {
            publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsString(profilesForm("rh@chi-fictive.test", "Chi Fictive", "Lou Blanc"))))
                    .andExpect(status().isAccepted());
        }
        entityManager.flush();
        String queue = json(get("/company-space/access-requests"), advisor);
        assertThat(JsonPath.<List<Boolean>>read(queue, "$.data.content[*].firstRequest")).containsExactly(false, false);
        String first = JsonPath.<List<String>>read(queue, "$.data.content[*].id").get(0);

        perform(post("/company-space/access-requests/" + first + "/refuse"), advisor).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        assertThat(companyRepository.findByEmail("rh@chi-fictive.test")).isPresent();
        assertThat(JsonPath.<List<Boolean>>read(json(get("/company-space/access-requests"), advisor), "$.data.content[*].firstRequest"))
                .containsExactly(true);
    }

    @Test
    @DisplayName("Valideurs choisis (Réglages) : un conseiller non valideur voit la file en lecture seule, sans pastille, et ne peut ni accorder ni refuser (403) ; l'admin décide toujours")
    void onlyValidatorsDecideOnAccess() throws Exception {
        enableApproval();
        perform(put("/company-space/offer-settings").contentType(MediaType.APPLICATION_JSON).content("{\"roles\":[\"ADMIN\"]}"), admin)
                .andExpect(status().isOk());
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("rh@kappa154-fictive.test", "Kappa Fictive", "Lou Blanc"))))
                .andExpect(status().isAccepted());
        entityManager.flush();
        String queue = json(get("/company-space/access-requests"), advisor);
        assertThat(JsonPath.<Boolean>read(queue, "$.data.canDecide")).isFalse();
        String id = JsonPath.<List<String>>read(queue, "$.data.content[*].id").get(0);
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), advisor), "$.data.accessToApprove")).isZero();
        assertThat(JsonPath.<Integer>read(json(get("/company-space/requests/new-count"), admin), "$.data.accessToApprove")).isEqualTo(1);
        perform(post("/company-space/access-requests/" + id + "/approve"), advisor).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.messageKey").value("company-space-access-not-validator"));
        perform(post("/company-space/access-requests/" + id + "/refuse"), advisor).andExpect(status().isForbidden());
        assertThat(JsonPath.<Boolean>read(json(get("/company-space/access-requests"), admin), "$.data.canDecide")).isTrue();
        perform(post("/company-space/access-requests/" + id + "/approve"), admin).andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("Bloquer une entreprise qui a une demande en attente : la demande sort de la file, aucun lien ne part")
    void blockingRemovesPendingRequest() throws Exception {
        enableApproval();
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(profilesForm("rh@lambda154-fictive.test", "Lambda Fictive", "Eva Roux"))))
                .andExpect(status().isAccepted());
        entityManager.flush();
        UUID id = companyRepository.findByEmail("rh@lambda154-fictive.test").orElseThrow().getId();
        String requestId = JsonPath.<List<String>>read(json(get("/company-space/access-requests"), advisor), "$.data.content[*].id").get(0);
        block(id, true, advisor).andExpect(status().isOk());
        entityManager.flush();
        assertThat(JsonPath.<List<Object>>read(json(get("/company-space/access-requests"), advisor), "$.data.content")).isEmpty();
        perform(post("/company-space/access-requests/" + requestId + "/approve"), admin).andExpect(status().isConflict());
        verify(emailService, never()).sendCompanySpaceAccessLink(eq("rh@lambda154-fictive.test"), any(), any(), any(), any(), any(), any());
    }

    // ─── Critère de contrat des candidats visibles ────────────────────────────────────

    @Test
    @DisplayName("Candidats visibles : par défaut un stage en cours ne masque pas (alternance et contrat sans type masquent) ; « tout contrat » masque aussi le stage ; « aucun critère » montre tout le monde")
    void contractRule() throws Exception {
        Student stagiaire = student("stagiaire.lot154@itic.fr", "Stagiaire", bachelorRh);
        Student alternant = student("alternant.lot154@itic.fr", "Alternant", bachelorRh);
        Student sansType = student("sanstype.lot154@itic.fr", "Sanstype", bachelorRh);
        contract(stagiaire, "Stage");
        contract(alternant, "Alternance");
        contract(sansType, null);
        entityManager.flush();

        assertThat(names()).contains("Zéphyrine", "Stagiaire").doesNotContain("Alternant", "Sanstype");
        Cookie cookie = access("rh@nu154-fictive.test", "Nu Fictive", "Jeanne Roux");
        publicCall(get("/public/entreprise/profils/" + stagiaire.getId() + "?formation=bach-rh").cookie(cookie)).andExpect(status().isOk());
        assertThat(json(get("/company-space/settings"), admin)).contains("\"candidateContractRule\":\"EXCEPT_STAGE\"");

        settings("{\"candidateContractRule\":\"ALL\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.candidateContractRule").value("ALL"));
        entityManager.flush();
        assertThat(names()).contains("Zéphyrine").doesNotContain("Stagiaire", "Alternant", "Sanstype");
        // Le critère vaut aussi pour le profil complet (et donc le CV) : 404.
        publicCall(get("/public/entreprise/profils/" + stagiaire.getId() + "?formation=bach-rh").cookie(cookie)).andExpect(status().isNotFound());

        settings("{\"candidateContractRule\":\"NONE\"}").andExpect(status().isOk());
        entityManager.flush();
        assertThat(names()).contains("Zéphyrine", "Stagiaire", "Alternant", "Sanstype");
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().equals("Espace entreprise : critère de contrat des candidats visibles ALL → NONE"));
    }

    @Test
    @DisplayName("Stage reconnu par le code STAGE (V72), pas par le libellé : renommé, il reste un stage ; un nouveau type « Stage » sans code n'en est pas un ; code ni modifiable ni supprimable (409)")
    void stageRecognizedByCode() throws Exception {
        UUID stageId = contractTypeRepository.findByLabel("Stage").orElseThrow().getId();
        assertThat(contractTypeRepository.findById(stageId).orElseThrow().getCode()).isEqualTo("STAGE");

        // Renommé depuis l'interface admin (le corps tente aussi de changer le code : ignoré).
        perform(put("/jobboard/contract-types/" + stageId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"label\":\"Stage conventionné\",\"description\":\"Convention\",\"active\":true,\"code\":\"CDI\"}"),
                admin).andExpect(status().isOk());
        entityManager.flush();
        assertThat(entityManager.createNativeQuery("SELECT code FROM contract_types WHERE id = ?1")
                .setParameter(1, stageId).getSingleResult()).isEqualTo("STAGE");

        // Un nouveau type qui reprend le libellé « Stage » n'a pas de code : ce n'est pas un stage.
        perform(post("/jobboard/contract-types").contentType(MediaType.APPLICATION_JSON)
                .content("{\"label\":\"Stage\",\"description\":\"Homonyme\",\"code\":\"STAGE\"}"), admin)
                .andExpect(status().is2xxSuccessful());
        entityManager.flush();
        assertThat(contractTypeRepository.findByLabel("Stage").orElseThrow().getCode()).isNull();

        Student stagiaire = student("stagiaire.code154@itic.fr", "Stagiairecode", bachelorRh);
        Student homonyme = student("homonyme.code154@itic.fr", "Homonyme", bachelorRh);
        Student cdi = student("cdi.code154@itic.fr", "Cdicode", bachelorRh);
        contract(stagiaire, "Stage conventionné");
        contract(homonyme, "Stage");
        contract(cdi, "CDI");
        entityManager.flush();
        // Défaut « tout sauf stage » : le vrai stage (code) ne masque pas ; l'homonyme sans code et le CDI masquent.
        assertThat(names()).contains("Zéphyrine", "Stagiairecode").doesNotContain("Homonyme", "Cdicode");

        // Un type qui a un code ne se supprime pas ; un type sans code, si.
        perform(delete("/jobboard/contract-types/" + stageId), admin).andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("contract-type-has-code"));
        assertThat(contractTypeRepository.findById(stageId)).isPresent();
        perform(post("/jobboard/contract-types").contentType(MediaType.APPLICATION_JSON)
                .content("{\"label\":\"Type jetable\",\"description\":\"Test\"}"), admin).andExpect(status().is2xxSuccessful());
        entityManager.flush();
        UUID sansCode = contractTypeRepository.findByLabel("Type jetable").orElseThrow().getId();
        perform(delete("/jobboard/contract-types/" + sansCode), admin).andExpect(status().is2xxSuccessful());
    }

    // ─── Réglages et conservation ─────────────────────────────────────────────────────

    @Test
    @DisplayName("Réglages : critère inconnu ou conservation hors 1 à 36 mois refusés (400) ; valeurs enregistrées, auditées, durée annoncée dans le formulaire public ; conseiller 403")
    void settingsValidation() throws Exception {
        settings("{\"candidateContractRule\":\"PARFOIS\"}").andExpect(status().isBadRequest());
        settings("{\"companyRetentionMonths\":0}").andExpect(status().isBadRequest());
        settings("{\"companyRetentionMonths\":37}").andExpect(status().isBadRequest());
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON).content("{\"companyRetentionMonths\":6}"),
                advisor).andExpect(status().isForbidden());

        settings("{\"companyRetentionMonths\":6,\"accessApprovalRequired\":true}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.companyRetentionMonths").value(6))
                .andExpect(jsonPath("$.data.accessApprovalRequired").value(true));
        entityManager.flush();
        assertThat(JsonPath.<Integer>read(publicJson(get("/public/entreprise/annuaire")), "$.data.texts.companyRetentionMonths"))
                .isEqualTo(6);
        assertThat(auditLogRepository.findAll()).anyMatch(l -> "Espace entreprise : conservation des fiches entreprises 12 → 6 mois"
                .equals(l.getDescription()));
        assertThat(auditLogRepository.findAll()).anyMatch(l -> l.getDescription() != null
                && l.getDescription().startsWith("Espace entreprise : nouvelles demandes d'accès"));
    }

    @Test
    @DisplayName("Conservation réglable : à 3 mois, fiche sans visite depuis 4 mois effacée, visite il y a 2 mois gardée, fiche bloquée gardée même ancienne ; consultations gardées un an")
    void retentionUsesSetting() throws Exception {
        settings("{\"companyRetentionMonths\":3}").andExpect(status().isOk());
        submitAndCaptureToken(profilesForm("rh@ancienne154-fictive.test", "Ancienne Fictive", "Paul"));
        String recentRaw = submitAndCaptureToken(profilesForm("rh@recente154-fictive.test", "Recente Fictive", "Lou"));
        publicCall(get("/public/entreprise/profils/" + zephyrine.getId() + "?formation=bach-rh")
                .cookie(new Cookie(CompanyAccessCookie.NAME, recentRaw))).andExpect(status().isOk());
        submitAndCaptureToken(profilesForm("rh@bloquee154-fictive.test", "Bloquee Fictive", "Eva"));
        entityManager.flush();
        UUID blockedId = companyRepository.findByEmail("rh@bloquee154-fictive.test").orElseThrow().getId();
        block(blockedId, true, advisor).andExpect(status().isOk());
        entityManager.flush();
        Instant fourMonths = Instant.now().minus(Duration.ofDays(125));
        Instant twoMonths = Instant.now().minus(Duration.ofDays(60));
        update("rh@ancienne154-fictive.test", fourMonths);
        update("rh@recente154-fictive.test", twoMonths);
        UUID recentId = companyRepository.findByEmail("rh@recente154-fictive.test").orElseThrow().getId();
        entityManager.createQuery("UPDATE CompanySpaceProfileView v SET v.viewedAt = :t WHERE v.company.id = :id")
                .setParameter("t", fourMonths).setParameter("id", recentId).executeUpdate();
        update("rh@bloquee154-fictive.test", Instant.now().minus(Duration.ofDays(400)));
        entityManager.clear();

        adminService.purgeOldRequests();
        entityManager.flush();
        entityManager.clear();

        assertThat(companyRepository.findByEmail("rh@ancienne154-fictive.test")).isEmpty();
        assertThat(companyRepository.findByEmail("rh@recente154-fictive.test")).isPresent();
        assertThat(companyRepository.findByEmail("rh@bloquee154-fictive.test")).isPresent();
        // Consultations d'une entreprise active : un an fixe, quel que soit le réglage des fiches (4 mois : gardée).
        assertThat(viewRepository.findByCompanyIdOrderByViewedAtDesc(recentId)).hasSize(1);
    }

    // ─── Messagerie ───────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Messagerie : le message d'une offre validée porte le nom de l'entreprise (libellé « Entreprise · nom »), côté étudiant comme côté équipe")
    void companyMessageCarriesCompanyName() throws Exception {
        Cookie cookie = access("rh@phi-fictive.test", "Phi Fictive", "Jeanne Roux");
        propose(cookie, proposal()).andExpect(status().isAccepted());
        UUID id = offerRepository.findAll().get(0).getId();
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", "Alternant(e) RH H/F");
        form.put("contractTypeId", contractTypeRepository.findByLabel("Alternance").orElseThrow().getId());
        form.put("applyEmail", "candidatures@phi-fictive.test");
        perform(post("/company-space/offers/" + id + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)), advisor).andExpect(status().isOk());
        entityManager.flush();

        perform(get("/conversation/me"), zephyrine).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages[0].companyName").value("Phi Fictive"));
        perform(get("/dashboard/conversations/students/" + zephyrine.getId()), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages[0].companyName").value("Phi Fictive"));
        // Un message ordinaire de l'équipe n'en porte pas.
        perform(post("/dashboard/conversations/students/" + zephyrine.getId() + "/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"Bonjour, pensez à relancer.\"}"), advisor).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.companyName").doesNotExist());
    }

    @Test
    @DisplayName("Messagerie : après l'effacement de la fiche, le message de l'entreprise porte « Entreprise supprimée » (sans nom), côté étudiant comme côté équipe")
    void deletedCompanyMessageIsLabelled() throws Exception {
        Cookie cookie = access("rh@chi-fictive.test", "Chi Fictive", "Jeanne Roux");
        propose(cookie, proposal()).andExpect(status().isAccepted());
        UUID offer = offerRepository.findAll().get(0).getId();
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", "Alternant(e) RH H/F");
        form.put("contractTypeId", contractTypeRepository.findByLabel("Alternance").orElseThrow().getId());
        form.put("applyEmail", "candidatures@chi-fictive.test");
        perform(post("/company-space/offers/" + offer + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)), advisor).andExpect(status().isOk());
        perform(get("/conversation/me"), zephyrine).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages[0].companyDeleted").value(false));
        UUID id = companyRepository.findByEmail("rh@chi-fictive.test").orElseThrow().getId();
        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();

        perform(get("/conversation/me"), zephyrine).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages[0].companyName").doesNotExist())
                .andExpect(jsonPath("$.data.messages[0].companyDeleted").value(true));
        perform(get("/dashboard/conversations/students/" + zephyrine.getId()), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages[0].companyDeleted").value(true));
        // Un message ordinaire de l'équipe n'est jamais marqué.
        perform(post("/dashboard/conversations/students/" + zephyrine.getId() + "/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"Bonjour, pensez à relancer.\"}"), advisor).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.companyDeleted").value(false));
    }

    @Test
    @DisplayName("Fiche supprimée : le nom, l'adresse et le téléphone du contact ne s'affichent plus nulle part (fil étudiant et équipe, export RGPD, demandes, offres d'emploi, journal d'audit) ; offre publiée avec l'adresse du contact retirée, offre avec une autre adresse gardée")
    void deletedCompanyLeavesNoContactData() throws Exception {
        String email = "noe.contact@omega-fictive.test";
        String contact = "Noé Contactfictif";
        String phone = "0612345678";
        Map<String, Object> accessForm = profilesForm(email, "Omega Fictive", contact);
        accessForm.put("phone", phone);
        String raw = submitAndCaptureToken(accessForm);
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        Cookie cookie = new Cookie(CompanyAccessCookie.NAME, raw);
        UUID id = companyRepository.findByEmail(email).orElseThrow().getId();
        assertThat(companyRepository.findById(id).orElseThrow().getPhone()).isEqualTo(phone);

        // Deux offres publiées : l'une avec l'adresse du contact (proposée par défaut), l'autre avec une adresse générique.
        propose(cookie, proposal()).andExpect(status().isAccepted());
        propose(cookie, proposal()).andExpect(status().isAccepted());
        List<UUID> offers = offerRepository.findAll().stream().map(o -> o.getId()).toList();
        approveWith(offers.get(0), email);
        approveWith(offers.get(1), "jobs@omega-fictive.test");
        UUID jobWithContact = offerRepository.findById(offers.get(0)).orElseThrow().getJobOffer().getId();
        UUID jobOther = offerRepository.findById(offers.get(1)).orElseThrow().getJobOffer().getId();
        // Une demande « Ce profil m'intéresse » rattachée (lien d'accès), une autre envoyée sans lien avec la même adresse.
        String request = "{\"slug\":\"bach-rh\",\"candidateId\":\"" + zephyrine.getId() + "\",\"company\":\"Omega Fictive\","
                + "\"contactName\":\"" + contact + "\",\"email\":\"%s\",\"phone\":\"" + phone + "\",\"message\":\"Bonjour\"}";
        publicCall(post("/public/entreprise/demandes").cookie(cookie).contentType(MediaType.APPLICATION_JSON)
                .content(request.formatted(email))).andExpect(status().isAccepted());
        publicCall(post("/public/entreprise/demandes").contentType(MediaType.APPLICATION_JSON)
                .content(request.formatted(email.toUpperCase(java.util.Locale.ROOT)))).andExpect(status().isAccepted());
        perform(post("/company-space/companies/" + id + "/revoke"), advisor).andExpect(status().isOk());
        entityManager.flush();
        assertThat(json(get("/company-space/requests"), admin)).contains(contact);

        perform(delete("/company-space/companies/" + id), admin).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();

        List<String> shown = List.of(
                json(get("/conversation/me"), zephyrine),
                json(get("/dashboard/conversations/students/" + zephyrine.getId()), advisor),
                json(get("/gdpr/export"), zephyrine),
                json(get("/company-space/requests"), admin),
                json(get("/company-space/companies"), admin));
        for (String body : shown) {
            assertThat(body.toLowerCase(java.util.Locale.ROOT)).doesNotContain("noé contactfictif", "contactfictif", email, phone);
        }
        assertThat(json(get("/conversation/me"), zephyrine)).contains("\"companyDeleted\":true");
        assertThat(requestRepository.findAll()).noneMatch(r -> email.equalsIgnoreCase(r.getEmail()));
        assertThat(jobOfferRepository.findById(jobWithContact).orElseThrow()).satisfies(j -> {
            assertThat(j.getActive()).isFalse();
            assertThat(j.getEmailCandidature()).isNull();
        });
        assertThat(jobOfferRepository.findById(jobOther).orElseThrow()).satisfies(j -> {
            assertThat(j.getActive()).isTrue();
            assertThat(j.getEmailCandidature()).isEqualTo("jobs@omega-fictive.test");
        });
        assertThat(auditLogRepository.findAll()).noneMatch(l -> l.getDescription() != null
                && (l.getDescription().toLowerCase(java.util.Locale.ROOT).contains(email)
                || l.getDescription().contains("Contactfictif") || l.getDescription().contains(phone)));
    }

    private void approveWith(UUID offer, String applyEmail) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", "Alternant(e) RH H/F");
        form.put("contractTypeId", contractTypeRepository.findByLabel("Alternance").orElseThrow().getId());
        form.put("applyEmail", applyEmail);
        perform(post("/company-space/offers/" + offer + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)), advisor).andExpect(status().isOk());
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private void enableApproval() throws Exception {
        settings("{\"accessApprovalRequired\":true}").andExpect(status().isOk());
        entityManager.flush();
    }

    private ResultActions settings(String body) throws Exception {
        return perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON).content(body), admin);
    }

    private ResultActions block(UUID id, boolean blocked, User as) throws Exception {
        return perform(put("/company-space/companies/" + id + "/blocked").contentType(MediaType.APPLICATION_JSON)
                .content("{\"blocked\":" + blocked + "}"), as);
    }

    private void update(String email, Instant at) {
        entityManager.createQuery("UPDATE CompanySpaceCompany c SET c.updatedAt = :t, c.lastVisitAt = :t WHERE c.email = :e")
                .setParameter("t", at).setParameter("e", email).executeUpdate();
    }

    private List<String> names() throws Exception {
        List<String> ids = JsonPath.read(publicJson(get("/public/entreprise/formations/bach-rh")), "$.data.candidates[*].id");
        return ids.stream().map(id -> studentRepository.findById(UUID.fromString(id)).orElseThrow().getFirstName()).toList();
    }

    private void contract(Student owner, String typeLabel) {
        Application app = new Application();
        app.setStudent(owner);
        app.setEntreprise("Entreprise fictive");
        app.setPoste("Poste");
        app.setStatus(applicationStatusRepository.findAll().stream()
                .filter(s -> Boolean.TRUE.equals(s.getCompteCommeContrat())).findFirst().orElseThrow());
        app.setStartDate(LocalDate.now().minusDays(10));
        app.setContractVerified(false);
        if (typeLabel != null) {
            app.setTypeContrat(contractTypeRepository.findByLabel(typeLabel).orElseThrow());
        }
        applicationRepository.save(app);
    }

    private Map<String, Object> proposal() {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("slug", "bach-rh");
        form.put("studentId", zephyrine.getId());
        form.put("title", "Alternant(e) chargé(e) de recrutement");
        form.put("startDate", LocalDate.now().plusMonths(2).toString());
        form.put("location", "Paris 11e");
        form.put("description", "Recrutement et intégration des alternants.");
        return form;
    }

    private ResultActions propose(Cookie cookie, Map<String, Object> form) throws Exception {
        return publicCall(post("/public/entreprise/offres").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(cookie));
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

    private Map<String, Object> offerForm(String email, String company, String contactName) {
        Map<String, Object> form = profilesForm(email, company, contactName);
        form.put("choice", "OFFER");
        form.put("offerTitle", "Alternant(e) chargé(e) de recrutement");
        form.put("offerProgramSlug", "bach-rh");
        form.put("offerStartDate", LocalDate.now().plusMonths(2).toString());
        form.put("offerLocation", "Paris 11e");
        form.put("offerDescription", "Recrutement, sourcing et entretiens.");
        return form;
    }

    /** Entreprise avec un accès valable : formulaire « profils », lien ouvert, cookie. */
    private Cookie access(String email, String company, String contactName) throws Exception {
        String raw = submitAndCaptureToken(profilesForm(email, company, contactName));
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        return new Cookie(CompanyAccessCookie.NAME, raw);
    }

    private String submitAndCaptureToken(Map<String, Object> form) throws Exception {
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        return capturedToken(form.get("email").toString());
    }

    private String capturedToken(String email) {
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(email), any(), any(), link.capture(), any(), any(), any());
        String last = link.getAllValues().get(link.getAllValues().size() - 1);
        return last.replaceAll(".*#jeton=([^&]+)$", "$1");
    }

    private static String nextIp() {
        return "10.97." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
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
    private Student student(String email, String firstName, Promotion promotion) {
        Student s = save(new Student(), email, firstName, "Lot154", RoleEnum.STUDENT);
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
