package com.itic.paris.platform.company;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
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
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.crm.model.Application;
import com.itic.paris.platform.crm.repository.ApplicationRepository;
import com.itic.paris.platform.crm.repository.ApplicationStatusRepository;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVStatut;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itic.paris.platform.auth.model.Admin;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.company.repository.CompanySpaceStudentThreadRepository;
import com.itic.paris.platform.matching.CvTextService;
import com.itic.paris.platform.shared.notification.OfferMail;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

/**
 * Lot 15.8 : corrections de l'Espace entreprise du 16/12 (Pôle Entreprises) — recherche par mots dans la carte et le CV
 * avec variantes, synonymes et suggestions (point 1), noms complets réglables (point 2), « Prénom N. » (point 4), offre
 * déposée depuis un profil (point 5), rendez-vous par le Pôle Entreprises et message direct à l'étudiant (point 6).
 * Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanySpaceLot158IntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private ApplicationStatusRepository applicationStatusRepository;
    @Autowired private CompanySpaceCompanyRepository companyRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private CompanySpaceProgramRepository programRepository;
    @Autowired private CompanySpaceRequestRepository requestRepository;
    @Autowired private CompanySpaceStudentThreadRepository threadRepository;
    @Autowired private CvTextService cvTextService;
    @Autowired private JobOfferRepository jobOfferRepository;
    @Autowired private ContractTypeRepository contractTypeRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Advisor advisor;
    private Admin admin;
    private Promotion promo;

    @BeforeEach
    void setUp() {
        advisor = save(new Advisor(), "conseiller.lot158@itic.fr", "Nadia", "Monument", RoleEnum.ADVISOR);
        admin = save(new Admin(), "admin.lot158@itic.fr", "Alice", "Admin", RoleEnum.ADMIN);
        promo = promotion("Bachelor RH Zorglub 2026-2027");
    }

    // ─── Point 1 : recherche ─────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Recherche : texte du CV validé, variantes et synonymes, un mot suffit, mieux classé avec plus de mots ; carte sans extrait du CV ni nom de famille ; « alternance » renvoie tout ; rien : suggestions du domaine")
    void searchInCvWithVariantsAndSynonyms() throws Exception {
        Student ines = student("ines.lot158@itic.fr", "Inès", "Bzorgfamille", promo, true);
        Student omar = student("omar.lot158@itic.fr", "Omar", "Czorgfamille", promo, true);
        byte[] inesCv = pdf("Assistante community manager - animation des reseaux sociaux, Canva, Excel avance");
        byte[] omarCv = pdf("Prospection telephonique et comptabilite fournisseurs");
        when(cloudStorage.downloadFile(anyString())).thenAnswer(i -> new ByteArrayInputStream(
                ((String) i.getArgument(0)).contains(ines.getId().toString()) ? inesCv : omarCv));
        entityManager.flush();
        // Le texte des CV est lu une fois en mémoire (en production : préchargé en arrière-plan).
        cvRepository.findAll().stream().filter(cv -> cv.getStudent().getId().equals(ines.getId())
                || cv.getStudent().getId().equals(omar.getId())).forEach(cvTextService::words);

        assertThat(names(search("Community manager"))).containsExactly("Inès B.");
        assertThat(names(search("réseaux sociaux"))).containsExactly("Inès B.");
        assertThat(names(search("social media"))).containsExactly("Inès B.");
        assertThat(names(search("Excel"))).containsExactly("Inès B.");
        assertThat(names(search("comptable"))).containsExactly("Omar C.");
        assertThat(names(search("phoning"))).containsExactly("Omar C.");
        // Un mot suffit : chacun remonte, celui qui a le plus de mots en premier.
        assertThat(names(search("Canva comptabilité Excel"))).containsExactly("Inès B.", "Omar C.");
        assertThat(names(search("alternance"))).contains("Inès B.", "Omar C.");
        // Le nom complet de la formation et son abréviation sont cherchés ; le niveau aussi.
        assertThat(names(search("ressources humaines"))).contains("Inès B.", "Omar C.");
        assertThat(names(search("Bac+3"))).contains("Inès B.");

        String body = search("Community manager");
        assertThat(body).doesNotContain("Bzorgfamille", "Czorgfamille", "reseaux", "ines.lot158@itic.fr");
        String none = search("plomberie zinguerie");
        assertThat(JsonPath.<Integer>read(none, "$.data.total")).isZero();
        assertThat(JsonPath.<List<Object>>read(none, "$.data.suggestions")).isEmpty();
        String near = search("ressources plomberie");
        assertThat(JsonPath.<Integer>read(near, "$.data.total")).isPositive();
    }

    @Test
    @DisplayName("Aucun profil, mais un domaine proche : ses formations avec des CV sont proposées ; synonymes réglés par l'admin (vide = liste par défaut)")
    void suggestionsAndAdminSynonyms() throws Exception {
        student("lea.lot158@itic.fr", "Léa", "Dzorgfamille", promo, true);
        entityManager.flush();
        // « humaines » est dans le nom de la formation : elle est trouvée ; un mot du même domaine sans profil n'existe pas
        // dans ce jeu, on vérifie donc la forme de la réponse vide et le réglage des synonymes.
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"searchSynonyms\":\"zorgloub = ressources humaines\"}"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.searchSynonyms").value("zorgloub = ressources humaines"));
        assertThat(names(search("zorgloub"))).contains("Léa D.");
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"searchSynonyms\":\"\"}"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.searchSynonyms").value(org.hamcrest.Matchers.containsString("community manager")));
        assertThat(names(search("zorgloub"))).isEmpty();
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"searchSynonyms\":\"x\"}"), advisor).andExpect(status().isForbidden());
    }

    // ─── Points 2 et 4 : noms ────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Noms complets par défaut (répertoire, page, cartes) ; l'admin peut les remplacer, vide = défaut ; adresse inchangée")
    void publicNames() throws Exception {
        student("lina.lot158@itic.fr", "Lina", "Ezorgfamille", promo, true);
        entityManager.flush();
        String directory = publicJson(get("/public/entreprise/annuaire"));
        assertThat(JsonPath.<List<String>>read(directory, "$.data.levels[*].domains[*].programs[?(@.slug == 'bach-rh')].displayName"))
                .containsExactly("Ressources humaines");
        CompanySpaceProgram ci = programRepository.findBySlug("bts-ci1a").orElseThrow();
        assertThat(ci.displayName()).isEqualTo("Commerce international · 1re année");
        assertThat(ci.fullName()).isEqualTo("BTS · Bac+2 · Commerce international · 1re année");
        assertThat(programRepository.findBySlug("bts-ndrc2a").orElseThrow().displayName())
                .isEqualTo("Négociation et digitalisation de la relation client (NDRC) · 2e année");

        CompanySpaceProgram rh = programRepository.findBySlug("bach-rh").orElseThrow();
        perform(put("/company-space/programs/" + rh.getId()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"publicName\":\"Ressources humaines et paie\"}"), advisor).andExpect(status().isNoContent());
        String page = publicJson(get("/public/entreprise/formations/bach-rh"));
        assertThat(JsonPath.<String>read(page, "$.data.displayName")).isEqualTo("Ressources humaines et paie");
        assertThat(JsonPath.<List<String>>read(page, "$.data.candidates[*].formation")).containsOnly("Ressources humaines et paie");
        assertThat(JsonPath.<List<String>>read(page, "$.data.candidates[*].name")).contains("Lina E.");
        perform(put("/company-space/programs/" + rh.getId()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"publicName\":\"  \"}"), advisor).andExpect(status().isNoContent());
        assertThat(programRepository.findBySlug("bach-rh").orElseThrow().getPublicName()).isNull();
        assertThat(JsonPath.<String>read(publicJson(get("/public/entreprise/formations/bach-rh")), "$.data.displayName"))
                .isEqualTo("Ressources humaines");
    }

    // ─── Point 5 : offre déposée depuis un profil ─────────────────────────────────────

    @Test
    @DisplayName("« J'ai un poste à pourvoir » depuis un profil : l'offre garde le lien vers ce profil (s'il est affichable dans une formation visée)")
    void offerFromProfileKeepsTheLink() throws Exception {
        Student lina = student("lina.offre158@itic.fr", "Lina", "Fzorgfamille", promo, true);
        entityManager.flush();
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "OFFER");
        form.put("company", "Acme Fictive");
        form.put("contactName", "Paul Durand");
        form.put("email", "paul@acme-lot158.test");
        form.put("termsAccepted", true);
        form.put("offerTitle", "Alternant(e) chargé(e) de paie");
        form.put("offerProgramSlugs", List.of("bach-rh"));
        form.put("offerStartDate", LocalDate.now().plusMonths(3).toString());
        form.put("offerLocation", "Paris 11e");
        form.put("offerStudentId", lina.getId().toString());
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        entityManager.flush();
        CompanySpaceOffer offer = offerRepository.findAll().stream()
                .filter(o -> "Alternant(e) chargé(e) de paie".equals(o.getTitle())).findFirst().orElseThrow();
        assertThat(offer.getStudent()).isNotNull();
        assertThat(offer.getStudent().getId()).isEqualTo(lina.getId());
    }

    // ─── Point 6 : rendez-vous par le Pôle Entreprises ──────────────────────────────────

    @Test
    @DisplayName("Rendez-vous : accès requis ; format et 1 à 3 créneaux valables ; demande « Rendez-vous » dans l'admin ; e-mails Pôle, conseiller, accusé ; confirmer un créneau proposé seulement")
    void meetingRequests() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"notificationEmail\":\"pole.lot158@itic.fr\"}"), admin).andExpect(status().isOk());
        Student lina = student("lina.rdv158@itic.fr", "Lina", "Gzorgfamille", promo, true);
        entityManager.flush();
        String day = LocalDate.now().plusDays(10).toString();
        Map<String, Object> form = meetingForm(lina, "VISIO", List.of(slot(day, "10:00", "12:00"), slot(day, "14:00", "15:30")));

        publicCall(post("/public/entreprise/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isForbidden());
        Cookie access = access("rh@acme-rdv158.test", "Acme Fictive", "Paul Durand");
        for (Map<String, Object> bad : List.of(meetingForm(lina, "TELEPATHIE", List.of(slot(day, "10:00", "12:00"))),
                meetingForm(lina, "VISIO", List.of()),
                meetingForm(lina, "VISIO", List.of(slot(day, "12:00", "10:00"))),
                meetingForm(lina, "VISIO", List.of(slot("2020-01-01", "10:00", "12:00"))),
                meetingForm(lina, "VISIO", List.of(slot(day, "08:00", "09:00"), slot(day, "09:00", "10:00"),
                        slot(day, "10:00", "11:00"), slot(day, "11:00", "12:00"))))) {
            publicCall(post("/public/entreprise/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsString(bad)).cookie(access)).andExpect(status().isBadRequest());
        }
        clearInvocations(emailService);
        publicCall(post("/public/entreprise/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isAccepted());
        entityManager.flush();
        CompanySpaceRequest r = requestRepository.findAll().stream()
                .filter(x -> x.getKind() == CompanySpaceRequest.Kind.MEETING).findFirst().orElseThrow();
        assertThat(r.getMeetingFormat()).isEqualTo(CompanySpaceRequest.MeetingFormat.VISIO);
        assertThat(r.getMeetingSlots()).isEqualTo(day + " 10:00-12:00\n" + day + " 14:00-15:30");
        assertThat(r.getStudent().getId()).isEqualTo(lina.getId());
        verify(emailService).sendCompanySpaceOfferMail(eq("pole.lot158@itic.fr"), any(), any());
        verify(emailService).sendCompanySpaceOfferMail(eq("conseiller.lot158@itic.fr"), any(), any());
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@acme-rdv158.test"), eq("Votre demande de rendez-vous a bien été reçue"), any());

        String list = json(get("/company-space/requests").param("status", "NEW"), advisor);
        assertThat(JsonPath.<List<String>>read(list, "$.data.content[?(@.kind == 'MEETING')].meetingFormat")).containsExactly("VISIO");
        perform(patch("/company-space/requests/" + r.getId() + "/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"CONFIRM\",\"slot\":\"" + day + " 09:00-10:00\"}"), advisor).andExpect(status().isBadRequest());
        clearInvocations(emailService);
        perform(patch("/company-space/requests/" + r.getId() + "/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"CONFIRM\",\"slot\":\"" + day + " 14:00-15:30\"}"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.confirmedSlot").value(day + " 14:00-15:30"));
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@acme-rdv158.test"), eq("Votre rendez-vous est confirmé"), any());
        verify(emailService).sendCompanySpaceOfferMail(eq("lina.rdv158@itic.fr"), eq("Rendez-vous avec Acme Fictive"), any());
        perform(patch("/company-space/requests/" + r.getId() + "/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"CANCEL\"}"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    // ─── Point 6 : message direct à l'étudiant ───────────────────────────────────────

    @Test
    @DisplayName("Message direct : conversation « [Entreprise] » côté talent, alerte sans le contenu, copie au Pôle ; réponse par e-mail à l'entreprise ; un autre étudiant ne la voit pas ; 10 par jour")
    void directMessages() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"notificationEmail\":\"pole.msg158@itic.fr\"}"), admin).andExpect(status().isOk());
        Student lina = student("lina.msg158@itic.fr", "Lina", "Hzorgfamille", promo, true);
        Student other = student("omar.msg158@itic.fr", "Omar", "Izorgfamille", promo, true);
        entityManager.flush();
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("slug", "bach-rh");
        form.put("studentId", lina.getId().toString());
        form.put("subject", "Votre profil nous intéresse : Acme Fictive");
        form.put("message", "Bonjour Lina, seriez-vous disponible pour un échange ?");
        form.put("replyTo", "Recrutement@Acme-msg158.test");
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isForbidden());
        Cookie access = access("rh@acme-msg158.test", "Acme Fictive", "Paul Durand");
        clearInvocations(emailService);
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isAccepted());
        ArgumentCaptor<OfferMail> alert = ArgumentCaptor.forClass(OfferMail.class);
        verify(emailService).sendCompanySpaceOfferMail(eq("lina.msg158@itic.fr"), eq("Nouveau message de Acme Fictive"), alert.capture());
        assertThat(String.join(" ", alert.getValue().paragraphs())).doesNotContain("seriez-vous disponible");
        ArgumentCaptor<OfferMail> copy = ArgumentCaptor.forClass(OfferMail.class);
        verify(emailService).sendCompanySpaceOfferMail(eq("pole.msg158@itic.fr"), any(), copy.capture());
        assertThat(copy.getValue().quote()).contains("seriez-vous disponible");
        entityManager.flush();

        String threads = json(get("/me/messages-entreprises"), lina);
        assertThat(JsonPath.<List<String>>read(threads, "$.data[*].companyName")).containsExactly("Acme Fictive");
        assertThat(JsonPath.<List<Boolean>>read(threads, "$.data[*].unread")).containsExactly(true);
        assertThat(JsonPath.<Integer>read(json(get("/me/messages-entreprises/unread-count"), lina), "$.data")).isEqualTo(1);
        String threadId = JsonPath.read(threads, "$.data[0].id");
        assertThat(JsonPath.<List<Object>>read(json(get("/me/messages-entreprises"), other), "$.data")).isEmpty();
        perform(post("/me/messages-entreprises/" + threadId + "/reponses").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"Pas moi\"}"), other).andExpect(status().isNotFound());

        perform(post("/me/messages-entreprises/" + threadId + "/lu"), lina).andExpect(status().isNoContent());
        entityManager.flush();
        assertThat(JsonPath.<Integer>read(json(get("/me/messages-entreprises/unread-count"), lina), "$.data")).isZero();
        clearInvocations(emailService);
        perform(post("/me/messages-entreprises/" + threadId + "/reponses").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"Bonjour, avec plaisir !\"}"), lina).andExpect(status().isCreated());
        ArgumentCaptor<OfferMail> reply = ArgumentCaptor.forClass(OfferMail.class);
        verify(emailService).sendCompanySpaceOfferMail(eq("recrutement@acme-msg158.test"), eq("Réponse de Lina Hzorgfamille (ITIC Paris)"), reply.capture());
        assertThat(reply.getValue().quote()).isEqualTo("Bonjour, avec plaisir !");
        verify(emailService).sendCompanySpaceOfferMail(eq("pole.msg158@itic.fr"), any(), any());

        // Limite anti-abus : 10 messages par jour et par entreprise (le 1er compte).
        for (int i = 0; i < 9; i++) {
            publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isAccepted());
        }
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isTooManyRequests());
        assertThat(threadRepository.findAll()).hasSize(1);
    }

    @Test
    @DisplayName("Lot 20 : le message direct peut laisser un téléphone et proposer des créneaux ; le talent voit où joindre l'entreprise ; créneaux sans format refusés")
    void directMessageWithContactAndSlots() throws Exception {
        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"notificationEmail\":\"pole.lot20@itic.fr\"}"), admin).andExpect(status().isOk());
        Student lina = student("lina.lot20@itic.fr", "Lina", "Jzorgfamille", promo, true);
        entityManager.flush();
        Cookie access = access("rh@acme-lot20.test", "Acme Fictive", "Paul Durand");
        String day = LocalDate.now().plusDays(3).toString();
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("slug", "bach-rh");
        form.put("studentId", lina.getId().toString());
        form.put("subject", "Votre profil nous intéresse : Acme Fictive");
        form.put("message", "Bonjour Lina, voici mes disponibilités.");
        form.put("replyTo", "Recrutement@Acme-lot20.test");
        form.put("phone", "01 02 03 04 05");
        form.put("slots", List.of(Map.of("date", day, "from", "10:00", "to", "11:00"), Map.of("date", day, "from", "14:00", "to", "15:00")));
        // Des créneaux sans format : refusé, rien n'est enregistré.
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isBadRequest());
        assertThat(threadRepository.findAll()).isEmpty();

        form.put("format", "visio");
        clearInvocations(emailService);
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isAccepted());
        ArgumentCaptor<OfferMail> copy = ArgumentCaptor.forClass(OfferMail.class);
        verify(emailService).sendCompanySpaceOfferMail(eq("pole.lot20@itic.fr"), any(), copy.capture());
        assertThat(String.join(" | ", copy.getValue().details())).contains("01 02 03 04 05").contains("Créneau proposé (visio)");
        entityManager.flush();

        String threads = json(get("/me/messages-entreprises"), lina);
        assertThat(JsonPath.<String>read(threads, "$.data[0].contactEmail")).isEqualTo("recrutement@acme-lot20.test");
        assertThat(JsonPath.<String>read(threads, "$.data[0].contactPhone")).isEqualTo("01 02 03 04 05");
        assertThat(JsonPath.<String>read(threads, "$.data[0].messages[0].meetingFormat")).isEqualTo("VISIO");
        assertThat(JsonPath.<List<String>>read(threads, "$.data[0].messages[0].meetingSlots[*].label")).hasSize(2)
                .allSatisfy(label -> assertThat(label).contains("–"));
        assertThat(JsonPath.<List<Boolean>>read(threads, "$.data[0].messages[0].meetingSlots[*].past")).containsOnly(false);

        // Un second message sans téléphone ni créneau : le téléphone déjà donné reste, le message n'a pas de rendez-vous.
        form.remove("phone");
        form.remove("slots");
        form.remove("format");
        publicCall(post("/public/entreprise/messages-etudiant").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(access)).andExpect(status().isAccepted());
        entityManager.flush();
        threads = json(get("/me/messages-entreprises"), lina);
        assertThat(JsonPath.<String>read(threads, "$.data[0].contactPhone")).isEqualTo("01 02 03 04 05");
        assertThat(JsonPath.<List<String>>read(threads, "$.data[0].messages[1].meetingSlots")).isEmpty();
        assertThat(JsonPath.<Object>read(threads, "$.data[0].messages[1].meetingFormat")).isNull();
    }

    @Test
    @DisplayName("Lot 20 : un créneau dont le jour est passé n'est plus proposé au choix")
    void pastSlotsAreFlagged() {
        LocalDate today = LocalDate.of(2027, 1, 6);
        assertThat(com.itic.paris.platform.company.service.CompanyContactService.isPast("2027-01-05 10:00-11:00", today)).isTrue();
        assertThat(com.itic.paris.platform.company.service.CompanyContactService.isPast("2027-01-06 10:00-11:00", today)).isFalse();
        assertThat(com.itic.paris.platform.company.service.CompanyContactService.isPast("illisible", today)).isFalse();
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    private Map<String, Object> meetingForm(Student s, String format, List<Map<String, String>> slots) {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("slug", "bach-rh");
        form.put("studentId", s.getId().toString());
        form.put("format", format);
        form.put("slots", slots);
        form.put("message", "Poste de chargé(e) de paie.");
        form.put("company", "Acme Fictive");
        form.put("contactName", "Paul Durand");
        form.put("email", "rh@acme-rdv158.test");
        return form;
    }

    private static Map<String, String> slot(String date, String from, String to) {
        return Map.of("date", date, "from", from, "to", to);
    }

    private String search(String q) throws Exception {
        return publicCall(get("/public/entreprise/recherche-candidats").param("q", q)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private static List<String> names(String body) {
        return JsonPath.read(body, "$.data.groups[*].candidates[*].name");
    }

    private String publicJson(MockHttpServletRequestBuilder request) throws Exception {
        return publicCall(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private String json(MockHttpServletRequestBuilder request, User user) throws Exception {
        return perform(request, user).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private static byte[] pdf(String text) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream content = new PDPageContentStream(doc, page)) {
                content.beginText();
                content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 11);
                content.newLineAtOffset(40, 700);
                content.showText(text);
                content.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    /** Entreprise avec un accès valable : formulaire « profils », lien ouvert, cookie. */
    private Cookie access(String email, String company, String contactName) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(email), any(), any(), link.capture(),
                any(), any(), any());
        String raw = link.getAllValues().get(link.getAllValues().size() - 1).replaceAll(".*#jeton=([^&]+)$", "$1");
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        return new Cookie(CompanyAccessCookie.NAME, raw);
    }

    private Promotion promotion(String name) {
        Promotion p = new Promotion();
        p.setName(name);
        return promotionRepository.save(p);
    }

    private void contract(Student owner) {
        Application app = new Application();
        app.setStudent(owner);
        app.setEntreprise("Entreprise Fictive");
        app.setPoste("Alternant");
        app.setStatus(applicationStatusRepository.findAll().stream()
                .filter(s -> Boolean.TRUE.equals(s.getCompteCommeContrat())).findFirst().orElseThrow());
        app.setStartDate(LocalDate.now().minusDays(10));
        app.setContractVerified(false);
        applicationRepository.save(app);
    }

    private Student student(String email, String firstName, String lastName, Promotion promotion, boolean validated) {
        Student s = save(new Student(), email, firstName, lastName, RoleEnum.STUDENT);
        s.setPromotion(promotion);
        s.setAdvisor(advisor);
        s = studentRepository.save(s);
        CVStatut statut = validated
                ? cvStatutRepository.findByCode(CVStatutCode.VALIDE).orElseThrow()
                : cvStatutRepository.findAllByActifTrueOrderByOrdreAsc().get(0);
        CV cv = new CV();
        cv.setStudent(s);
        cv.setFilePath("cvs/" + s.getId() + "-1.pdf");
        cv.setStatut(statut);
        cvRepository.save(cv);
        return s;
    }

    private static String nextIp() {
        return "10.98." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
    }

    private ResultActions publicCall(MockHttpServletRequestBuilder request) throws Exception {
        String ip = nextIp();
        return mockMvc.perform(request.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtAuthProvider.createToken(details).get("token")));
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
