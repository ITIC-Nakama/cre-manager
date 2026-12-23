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
import com.itic.paris.platform.cv.model.CvDraft;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.model.dtos.builder.CvDraftData;
import com.itic.paris.platform.cv.repository.CvDraftRepository;
import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

/**
 * Corrections du 22/12 (Jules, Espace entreprise) : photo des cartes candidats. Montrée seulement si l'étudiant l'a
 * choisie pour son CV ; floue (réduite à quelques pixels côté serveur) tant que l'entreprise n'a proposé aucune offre,
 * nette ensuite. Noms des Mastères avec l'année en clair. Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanySpacePhotosIntegrationTest {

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
    @Autowired private CvDraftRepository cvDraftRepository;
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
        advisor = save(new Advisor(), "conseiller.photos@itic.fr", "Nadia", "Monument", RoleEnum.ADVISOR);
        promo = promotion("Bachelor RH Zorglub 2026-2027");
        byte[] face = jpeg(400, 400);
        when(cloudStorage.downloadFile(anyString())).thenAnswer(i -> new ByteArrayInputStream(face));
    }

    @Test
    @DisplayName("Photo : absente si l'étudiant ne l'a pas mise sur son CV ; floue (8 px) sans offre proposée ; nette (192 px) après une offre")
    void photoBlurredUntilOfferProposed() throws Exception {
        Student ines = builderStudent("ines.photos@itic.fr", "Inès", "Bzorg", true);
        Student omar = builderStudent("omar.photos@itic.fr", "Omar", "Czorg", false);
        entityManager.flush();

        String page = publicJson(get("/public/entreprise/formations/bach-rh"));
        assertThat(JsonPath.<List<Boolean>>read(page, "$.data.candidates[?(@.name == 'Inès B.')].hasPhoto")).containsExactly(true);
        assertThat(JsonPath.<List<Boolean>>read(page, "$.data.candidates[?(@.name == 'Omar C.')].hasPhoto")).containsExactly(false);

        // Sans photo choisie : rien à montrer.
        publicCall(get(photo(omar))).andExpect(status().isNotFound());

        // Visiteur sans accès : une tache de 8 × 8 pixels, jamais l'image nette.
        byte[] anonymous = publicCall(get(photo(ines))).andExpect(status().isOk())
                .andExpect(header().string("X-Photo-Sharp", "false"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, org.hamcrest.Matchers.containsString("no-store")))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(side(anonymous)).isEqualTo(8);

        // Entreprise avec accès mais sans offre : toujours floue.
        Cookie access = access("rh.photos@exemple.fr", "Entreprise Fictive Photos", "Claire Martin");
        assertThat(JsonPath.<Boolean>read(publicJson(get("/public/entreprise/acces/moi").cookie(access)), "$.data.photosVisible")).isFalse();
        assertThat(side(publicCall(get(photo(ines)).cookie(access)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray())).isEqualTo(8);

        // Une offre proposée (e-mail prouvé) : photos nettes.
        CompanySpaceCompany company = companyRepository.findByEmail("rh.photos@exemple.fr").orElseThrow();
        CompanySpaceOffer offer = new CompanySpaceOffer();
        offer.setCompany(company);
        offer.setTitle("Alternant RH");
        offer.setStartDate(LocalDate.now().plusMonths(1));
        offer.setLocation("Paris");
        offer.setCreatedAt(Instant.now());
        offer.setConfirmedAt(Instant.now());
        offerRepository.save(offer);
        entityManager.flush();

        assertThat(JsonPath.<Boolean>read(publicJson(get("/public/entreprise/acces/moi").cookie(access)), "$.data.photosVisible")).isTrue();
        byte[] sharp = publicCall(get(photo(ines)).cookie(access)).andExpect(status().isOk())
                .andExpect(header().string("X-Photo-Sharp", "true"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(side(sharp)).isEqualTo(192);
        // Toujours floue pour les autres visiteurs.
        assertThat(side(publicCall(get(photo(ines))).andReturn().getResponse().getContentAsByteArray())).isEqualTo(8);
    }

    @Test
    @DisplayName("Offre en attente de la preuve de l'e-mail : la photo reste floue")
    void unconfirmedOfferKeepsBlur() throws Exception {
        Student ines = builderStudent("ines2.photos@itic.fr", "Inès", "Dzorg", true);
        entityManager.flush();
        Cookie access = access("rh2.photos@exemple.fr", "Entreprise Fictive Deux", "Paul Durand");
        CompanySpaceOffer offer = new CompanySpaceOffer();
        offer.setCompany(companyRepository.findByEmail("rh2.photos@exemple.fr").orElseThrow());
        offer.setTitle("Alternant RH");
        offer.setStartDate(LocalDate.now().plusMonths(1));
        offer.setLocation("Paris");
        offer.setCreatedAt(Instant.now());
        offerRepository.save(offer);
        entityManager.flush();
        assertThat(side(publicCall(get(photo(ines)).cookie(access)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray())).isEqualTo(8);
    }

    @Test
    @DisplayName("Choix du profil « Montrer ma photo aux entreprises » : vaut aussi pour un CV déposé en PDF, et l'emporte sur la case du générateur de CV")
    void profileChoiceShowsOrHidesPhoto() throws Exception {
        // CV déposé en PDF et photo de profil : rien ne s'affiche tant que l'étudiant ne l'a pas demandé.
        Student lea = student("lea.photos@itic.fr", "Léa", "Fzorg", promo, true);
        lea.setProfilePicture("profiles/" + lea.getId() + ".jpg");
        studentRepository.save(lea);
        entityManager.flush();
        perform(get("/me/company-space"), lea).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.photoVisible").value(false)).andExpect(jsonPath("$.data.hasPhoto").value(true))
                .andExpect(jsonPath("$.data.photoAsked").value(false));
        publicCall(get(photo(lea))).andExpect(status().isNotFound());

        choosePhoto(lea, true);
        assertThat(side(publicCall(get(photo(lea))).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()))
                .isEqualTo(8);
        // Le choix d'apparaître et les compétences ne bougent pas.
        perform(get("/me/company-space"), lea).andExpect(jsonPath("$.data.visible").value(true));

        // Case cochée dans le générateur, mais refus dans le profil : la photo disparaît.
        Student ines = builderStudent("ines4.photos@itic.fr", "Inès", "Gzorg", true);
        entityManager.flush();
        perform(get("/me/company-space"), ines).andExpect(jsonPath("$.data.photoVisible").value(true));
        choosePhoto(ines, false);
        publicCall(get(photo(ines))).andExpect(status().isNotFound());
    }

    private void choosePhoto(Student s, boolean shown) throws Exception {
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON).content("{\"photoVisible\":" + shown + "}"), s)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.photoVisible").value(shown))
                .andExpect(jsonPath("$.data.photoAsked").value(true));
        entityManager.flush();
    }

    @Test
    @DisplayName("Étudiant hors de la formation demandée : 404, aucune photo")
    void photoOnlyForVisibleCandidate() throws Exception {
        Student ines = builderStudent("ines3.photos@itic.fr", "Inès", "Ezorg", true);
        entityManager.flush();
        publicCall(get("/public/entreprise/formations/mast-mrh1a/candidats/" + ines.getId() + "/photo"))
                .andExpect(status().isNotFound());
        publicCall(get("/public/entreprise/formations/bach-rh/candidats/" + UUID.randomUUID() + "/photo"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Noms des Mastères : l'année en clair (« Ressources humaines · 1re année »), jamais « M1 »")
    void mastereNamesWithYearInWords() throws Exception {
        String directory = publicJson(get("/public/entreprise/annuaire"));
        List<String> names = JsonPath.read(directory, "$.data.levels[*].domains[*].programs[*].displayName");
        assertThat(names).noneMatch(n -> n.matches(".*\\bM[12]\\b.*"));
        assertThat(com.itic.paris.platform.company.model.ProgramPublicNames.defaultFor(
                CompanySpaceProgram.Level.MASTERE, "MRH - M1")).contains("Ressources humaines · 1re année");
        assertThat(com.itic.paris.platform.company.model.ProgramPublicNames.defaultFor(
                CompanySpaceProgram.Level.MASTERE, "MSC - M2")).contains("Commerce · 2e année");
    }

    private static String photo(Student s) {
        return "/public/entreprise/formations/bach-rh/candidats/" + s.getId() + "/photo";
    }

    private static int side(byte[] jpeg) throws Exception {
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpeg));
        assertThat(image.getWidth()).isEqualTo(image.getHeight());
        return image.getWidth();
    }

    private static byte[] jpeg(int w, int h) throws Exception {
        BufferedImage image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        g.setColor(Color.ORANGE);
        g.fillRect(0, 0, w, h);
        g.setColor(Color.DARK_GRAY);
        g.fillOval(w / 4, h / 4, w / 2, h / 2);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }

    /** Étudiant au CV fait avec le générateur ; showPhoto : case « Afficher ma photo » cochée, photo de profil fictive. */
    private Student builderStudent(String email, String firstName, String lastName, boolean showPhoto) {
        Student s = student(email, firstName, lastName, promo, true);
        s.setProfilePicture("profiles/" + s.getId() + ".jpg");
        studentRepository.save(s);
        CV cv = cvRepository.findAll().stream().filter(c -> c.getStudent().getId().equals(s.getId())).findFirst().orElseThrow();
        cv.setSource(CvSource.BUILDER);
        cvRepository.save(cv);
        CvDraft draft = new CvDraft();
        draft.setStudent(s);
        CvDraftData data = new CvDraftData();
        data.getIdentite().setAfficherPhoto(showPhoto);
        draft.setData(data);
        cvDraftRepository.save(draft);
        return s;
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
