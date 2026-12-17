package com.itic.paris.platform.cv;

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
import com.itic.paris.platform.company.model.CompanySpaceProfileView;
import com.itic.paris.platform.company.repository.CompanySpaceProfileViewRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVCommentaire;
import com.itic.paris.platform.cv.model.CVStatut;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.repository.CVCommentaireRepository;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.9 : Espace talent (demandes de Jules du 16/12) — onglet « Correction CV » relié à Messages (un message, deux
 * endroits), statut automatique et lignes d'événements, badge et bandeau, fiche formation, « Mes liens » (GitHub,
 * portfolio en lien ou en PDF) et leur ouverture enregistrée côté entreprise. Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class EspaceTalentLot159IntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CORRECTION = "Bonjour,\nSection : Profil\nProbleme : titre trop vague.\nCorrection : precise le poste vise.\n"
            + "Section : Experiences\nProbleme : missions sans resultat.\nCorrection : ajoute un chiffre.\n"
            + "Section : Orthographe\nProbleme : 3 fautes.\nCorrection : relis la partie Competences.";

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private CVCommentaireRepository commentaireRepository;
    @Autowired private CompanySpaceProfileViewRepository viewRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Advisor advisor;
    private Promotion promo;

    @BeforeEach
    void setUp() throws Exception {
        advisor = save(new Advisor(), "conseiller.lot159@itic.fr", "Alex", "Monument", RoleEnum.ADVISOR);
        promo = promotion("Bachelor RH Zorglub 2026-2027");
        when(cloudStorage.uploadFile(any(org.springframework.web.multipart.MultipartFile.class), anyString())).thenReturn(true);
    }

    // ─── Fiches 2 et 3 : correction, fil, Messages, statut, badge et bandeau ───────────

    @Test
    @DisplayName("Correction envoyée : message « Correction CV » dans Messages et dans le fil, statut « À corriger », badge et bandeau ; lu à un endroit = lu partout")
    void correctionFlow() throws Exception {
        Student ines = student("ines.lot159@itic.fr", "Ines", "Bzorg", promo, true);
        CV cv = cvRepository.findByStudentId(ines.getId()).orElseThrow();
        entityManager.flush();

        perform(post("/cv/" + cv.getId() + "/comments").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("contenu", CORRECTION))), advisor).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();

        // Statut automatique (avant : le CV restait « Validé »).
        assertThat(cvRepository.findByStudentId(ines.getId()).orElseThrow().getStatut().getCode()).isEqualTo(CVStatutCode.A_CORRIGER);

        String summary = json(get("/cv/me/corrections/resume"), ines);
        assertThat(JsonPath.<Integer>read(summary, "$.data.unread")).isEqualTo(1);
        assertThat(JsonPath.<Integer>read(summary, "$.data.points")).isEqualTo(3);
        assertThat(JsonPath.<Boolean>read(summary, "$.data.toCorrect")).isTrue();
        assertThat(JsonPath.<Integer>read(summary, "$.data.total")).isEqualTo(1);

        // Un seul enregistrement, affiché à deux endroits.
        String conversation = json(get("/conversation/me"), ines);
        assertThat(JsonPath.<List<Boolean>>read(conversation, "$.data.messages[*].cvCorrection")).containsExactly(true);
        String thread = json(get("/cv/me/corrections"), ines);
        assertThat(JsonPath.<List<String>>read(thread, "$.data.items[?(@.type == 'MESSAGE')].message.body")).containsExactly(CORRECTION);
        assertThat(JsonPath.<List<String>>read(thread, "$.data.items[?(@.type == 'EVENT')].label"))
                .anySatisfy(l -> assertThat(l).startsWith("Statut : "));
        assertThat(JsonPath.<String>read(thread, "$.data.cv.statusCode")).isEqualTo("A_CORRIGER");

        // Lu dans Messages : plus de badge.
        perform(post("/conversation/me/read"), ines).andExpect(status().is2xxSuccessful());
        assertThat(JsonPath.<Integer>read(json(get("/cv/me/corrections/resume"), ines), "$.data.unread")).isZero();
        // Bandeau 2e texte : toujours « À corriger ».
        assertThat(JsonPath.<Boolean>read(json(get("/cv/me/corrections/resume"), ines), "$.data.toCorrect")).isTrue();
    }

    @Test
    @DisplayName("Réponse du talent depuis l'onglet : étiquetée « Correction CV » chez le conseiller ; marquer lu depuis l'onglet ; texte vide refusé")
    void studentReplyAndRead() throws Exception {
        Student ines = student("ines.rep159@itic.fr", "Ines", "Czorg", promo, true);
        CV cv = cvRepository.findByStudentId(ines.getId()).orElseThrow();
        entityManager.flush();
        perform(post("/cv/" + cv.getId() + "/comments").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("contenu", CORRECTION))), advisor).andExpect(status().isOk());
        entityManager.flush();

        perform(post("/cv/me/corrections/lu"), ines).andExpect(status().is2xxSuccessful());
        assertThat(JsonPath.<Integer>read(json(get("/cv/me/corrections/resume"), ines), "$.data.unread")).isZero();

        perform(post("/cv/me/corrections/reponses").contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"   \"}"), ines)
                .andExpect(status().isBadRequest());
        perform(post("/cv/me/corrections/reponses").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"Merci ! Pour le titre, je mets quoi ?\"}"), ines).andExpect(status().isCreated());
        entityManager.flush();
        String staff = json(get("/dashboard/conversations/students/" + ines.getId()), advisor);
        assertThat(JsonPath.<List<Boolean>>read(staff, "$.data.messages[?(@.fromStudent == true)].cvCorrection")).containsExactly(true);
        String thread = json(get("/cv/me/corrections"), ines);
        assertThat(JsonPath.<List<Object>>read(thread, "$.data.items[?(@.type == 'MESSAGE')]")).hasSize(2);
        // Un autre talent ne voit rien de ce fil.
        Student other = student("omar.rep159@itic.fr", "Omar", "Dzorg", promo, true);
        entityManager.flush();
        assertThat(JsonPath.<List<Object>>read(json(get("/cv/me/corrections"), other), "$.data.items")).isEmpty();
        perform(get("/cv/me/corrections"), advisor).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Nouvelle version déposée : « CV version 2 déposé », statut de départ (relecture), plus de bandeau ; validation : « +XP » dans le fil")
    void uploadAndValidateEvents() throws Exception {
        Student ines = student("ines.v2159@itic.fr", "Ines", "Ezorg", promo, true);
        CV cv = cvRepository.findByStudentId(ines.getId()).orElseThrow();
        entityManager.flush();
        perform(post("/cv/" + cv.getId() + "/comments").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("contenu", CORRECTION))), advisor).andExpect(status().isOk());
        entityManager.flush();

        perform(multipart("/cv/me/upload").file(new MockMultipartFile("file", "cv.pdf", "application/pdf", pdf("CV version 2"))), ines)
                .andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        CV after = cvRepository.findByStudentId(ines.getId()).orElseThrow();
        assertThat(after.getStatut().getCode()).isNotEqualTo(CVStatutCode.A_CORRIGER);
        assertThat(JsonPath.<Boolean>read(json(get("/cv/me/corrections/resume"), ines), "$.data.toCorrect")).isFalse();
        String thread = json(get("/cv/me/corrections"), ines);
        assertThat(JsonPath.<List<String>>read(thread, "$.data.items[?(@.type == 'EVENT')].label")).contains("CV version 1 déposé");

        CVStatut valide = cvStatutRepository.findByCode(CVStatutCode.VALIDE).orElseThrow();
        perform(put("/cv/" + after.getId() + "/status").contentType(MediaType.APPLICATION_JSON)
                .content("{\"statutId\":\"" + valide.getId() + "\"}"), advisor).andExpect(status().isOk());
        entityManager.flush();
        List<String> labels = JsonPath.read(json(get("/cv/me/corrections"), ines), "$.data.items[?(@.type == 'EVENT')].label");
        assertThat(labels).anySatisfy(l -> assertThat(l).contains(valide.getNom()));
        assertThat(JsonPath.<String>read(json(get("/cv/me/corrections"), ines), "$.data.cv.statusCode")).isEqualTo("VALIDE");
    }

    @Test
    @DisplayName("Anciens retours (avant le lot) repris dans le fil à leur date, comptés dans « Voir les corrections (N) », jamais « non lus »")
    void legacyComments() throws Exception {
        Student ines = student("ines.old159@itic.fr", "Ines", "Fzorg", promo, true);
        CV cv = cvRepository.findByStudentId(ines.getId()).orElseThrow();
        CVCommentaire old = new CVCommentaire();
        old.setCv(cv);
        old.setAdvisor(advisor);
        old.setContenu("Ancien retour : ajoute tes realisations.");
        old.setCreatedAt(Instant.now().minus(30, ChronoUnit.DAYS));
        commentaireRepository.save(old);
        entityManager.flush();

        String thread = json(get("/cv/me/corrections"), ines);
        assertThat(JsonPath.<List<String>>read(thread, "$.data.items[?(@.type == 'MESSAGE')].message.body"))
                .containsExactly("Ancien retour : ajoute tes realisations.");
        String summary = json(get("/cv/me/corrections/resume"), ines);
        assertThat(JsonPath.<Integer>read(summary, "$.data.total")).isEqualTo(1);
        assertThat(JsonPath.<Integer>read(summary, "$.data.unread")).isZero();
    }

    // ─── Fiche 1 : fiche formation ───────────────────────────────────────────────────

    @Test
    @DisplayName("Ma formation : nom complet, niveau et pastille (même table que l'Espace entreprise) ; compte sans promotion : tout à null")
    void myFormation() throws Exception {
        Student ines = student("ines.form159@itic.fr", "Ines", "Gzorg", promo, true);
        entityManager.flush();
        String body = json(get("/me/formation"), ines);
        assertThat(JsonPath.<String>read(body, "$.data.levelName")).isEqualTo("Bachelor · Bac+3");
        assertThat(JsonPath.<String>read(body, "$.data.fullName")).isEqualTo("Ressources humaines");
        assertThat(JsonPath.<String>read(body, "$.data.badge")).isEqualTo("Bachelor RH · Bac+3");

        Student none = save(new Student(), "sans.promo159@itic.fr", "Sam", "Hzorg", RoleEnum.STUDENT);
        assertThat(JsonPath.<Object>read(json(get("/me/formation"), none), "$.data.badge")).isNull();
    }

    // ─── Fiche 4 : « Mes liens » et CVthèque ────────────────────────────────────────

    @Test
    @DisplayName("Mes liens : https obligatoire, GitHub sur github.com ; vide = retiré ; PDF 10 Mo max, PDF seulement")
    void myLinks() throws Exception {
        Student ines = student("ines.liens159@itic.fr", "Ines", "Izorg", promo, true);
        entityManager.flush();
        perform(put("/me/liens").contentType(MediaType.APPLICATION_JSON)
                .content("{\"githubUrl\":\"https://gitlab.com/ines\",\"portfolioUrl\":\"\"}"), ines).andExpect(status().isBadRequest());
        perform(put("/me/liens").contentType(MediaType.APPLICATION_JSON)
                .content("{\"githubUrl\":\"\",\"portfolioUrl\":\"http://portfolio.example.test\"}"), ines).andExpect(status().isBadRequest());
        perform(put("/me/liens").contentType(MediaType.APPLICATION_JSON)
                .content("{\"githubUrl\":\"https://github.com/ines-fictive\",\"portfolioUrl\":\"https://portfolio.example.test\"}"), ines)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.githubUrl").value("https://github.com/ines-fictive"))
                .andExpect(jsonPath("$.data.portfolioUrl").value("https://portfolio.example.test"));

        perform(multipart("/me/liens/portfolio-pdf").file(new MockMultipartFile("file", "p.txt", "text/plain", "x".getBytes())), ines)
                .andExpect(status().isBadRequest());
        perform(multipart("/me/liens/portfolio-pdf").file(new MockMultipartFile("file", "p.pdf", "application/pdf",
                new byte[(int) (10L * 1024 * 1024 + 1)])), ines).andExpect(status().isBadRequest());
        perform(multipart("/me/liens/portfolio-pdf").file(new MockMultipartFile("file", "p.pdf", "application/pdf", pdf("Portfolio"))), ines)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.portfolioFile").value(true));
        perform(delete("/me/liens/portfolio-pdf"), ines).andExpect(status().isOk()).andExpect(jsonPath("$.data.portfolioFile").value(false));
        perform(get("/me/liens"), advisor).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("CVthèque : sans accès, un indicateur sans lien ; avec accès, l'adresse après enregistrement du clic ; talent absent 404, sans accès 403")
    void companyLinks() throws Exception {
        Student ines = student("ines.cvt159@itic.fr", "Ines", "Jzorg", promo, true);
        ines.setGithubUrl("https://github.com/ines-fictive");
        studentRepository.save(ines);
        entityManager.flush();

        String page = publicJson(get("/public/entreprise/formations/bach-rh"));
        assertThat(JsonPath.<List<Boolean>>read(page, "$.data.candidates[?(@.name == 'Ines J.')].hasGithub")).containsExactly(true);
        assertThat(JsonPath.<List<Boolean>>read(page, "$.data.candidates[?(@.name == 'Ines J.')].hasPortfolio")).containsExactly(false);
        assertThat(page).doesNotContain("github.com/ines-fictive");

        Map<String, Object> form = Map.of("slug", "bach-rh", "studentId", ines.getId().toString(), "kind", "GITHUB");
        publicCall(post("/public/entreprise/liens").contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form)))
                .andExpect(status().isForbidden());

        Cookie access = access("rh@acme-lot159.test", "Acme Fictive", "Paul Durand");
        publicCall(post("/public/entreprise/liens").contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form)).cookie(access))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.url").value("https://github.com/ines-fictive"));
        entityManager.flush();
        assertThat(viewRepository.findByStudentIdOrderByViewedAtDesc(ines.getId()))
                .extracting(CompanySpaceProfileView::getKind).contains(CompanySpaceProfileView.Kind.GITHUB);

        Map<String, Object> portfolio = Map.of("slug", "bach-rh", "studentId", ines.getId().toString(), "kind", "PORTFOLIO");
        publicCall(post("/public/entreprise/liens").contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(portfolio)).cookie(access))
                .andExpect(status().isNotFound());
        String profile = publicCall(get("/public/entreprise/profils/" + ines.getId()).param("formation", "bach-rh").cookie(access))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<String>read(profile, "$.data.githubUrl")).isEqualTo("https://github.com/ines-fictive");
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

    private String publicJson(MockHttpServletRequestBuilder request) throws Exception {
        return publicCall(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private String json(MockHttpServletRequestBuilder request, User user) throws Exception {
        return perform(request, user).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }
}
