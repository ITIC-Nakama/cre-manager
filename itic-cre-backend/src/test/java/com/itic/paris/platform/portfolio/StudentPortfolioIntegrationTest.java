package com.itic.paris.platform.portfolio;

import com.itic.paris.platform.audit.model.AuditAction;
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
import com.itic.paris.platform.shared.notification.NotificationEmailService;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Lot 14 : lien vers le portfolio (étudiant, équipe, fiche, RGPD). La carte de la CVthèque est testée dans CompanySpaceIntegrationTest. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class StudentPortfolioIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;

    private Admin admin;
    private Advisor advisor;
    private Student nina;

    @BeforeEach
    void setUp() {
        admin = save(new Admin(), "admin.portfolio@itic.fr", "Alice", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.portfolio@itic.fr", "Nadia", RoleEnum.ADVISOR);
        Promotion promo = new Promotion();
        promo.setName("Promo Portfolio Zorglub");
        promo = promotionRepository.save(promo);
        nina = save(new Student(), "nina.portfolio@itic.fr", "Nina", RoleEnum.STUDENT);
        nina.setPromotion(promo);
        nina.setAdvisor(advisor);
        nina = studentRepository.save(nina);
    }

    @Test
    @DisplayName("Règles du lien : https ajouté s'il manque, http et https seuls, vrai domaine, sans espace ni identifiants, 300 caractères au plus")
    void urlRules() {
        assertThat(PortfolioUrl.normalize("behance.net/nina")).contains("https://behance.net/nina");
        assertThat(PortfolioUrl.normalize("  https://nina.design/projets?x=1#top  ")).contains("https://nina.design/projets?x=1#top");
        assertThat(PortfolioUrl.normalize("http://www.nina-portfolio.fr")).contains("http://www.nina-portfolio.fr");
        assertThat(PortfolioUrl.normalize("HTTPS://GitHub.com/Nina")).contains("HTTPS://GitHub.com/Nina");
        assertThat(PortfolioUrl.normalize("")).isEmpty();
        assertThat(PortfolioUrl.normalize("   ")).isEmpty();
        assertThat(PortfolioUrl.normalize(null)).isEmpty();
        String longest = "https://nina.fr/" + "a".repeat(PortfolioUrl.MAX_LENGTH - "https://nina.fr/".length());
        assertThat(PortfolioUrl.normalize(longest)).contains(longest);
        for (String invalid : new String[]{"javascript:alert(1)", "JavaScript://nina.fr/%0Aalert(1)", "data:text/html,x", "mailto:nina@itic.fr",
                "ftp://nina.fr", "https://localhost", "nina", "https://nina .fr", "https://user:pass@nina.fr", "https://.fr",
                "https://nina.", longest + "b", "https://", "//nina.fr"}) {
            assertThatThrownBy(() -> PortfolioUrl.normalize(invalid)).as(invalid).isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    @DisplayName("L'étudiante saisit son lien (https ajouté), le retrouve dans son profil, l'efface ; lien invalide 400 sans rien changer")
    void studentEditsOwnPortfolio() throws Exception {
        perform(get("/me/portfolio"), nina).andExpect(status().isOk()).andExpect(jsonPath("$.data.url").doesNotExist());
        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\" www.behance.net/nina \"}"), nina)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.url").value("https://www.behance.net/nina"));
        perform(get("/me/portfolio"), nina).andExpect(jsonPath("$.data.url").value("https://www.behance.net/nina"));

        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"javascript:alert(1)\"}"), nina)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.messageKey").value("portfolio-url-invalid"));
        assertThat(studentRepository.findById(nina.getId()).orElseThrow().getPortfolioUrl()).isEqualTo("https://www.behance.net/nina");

        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"\"}"), nina)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.url").doesNotExist());
        assertThat(studentRepository.findById(nina.getId()).orElseThrow().getPortfolioUrl()).isNull();
        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{}"), nina).andExpect(status().isOk());
    }

    @Test
    @DisplayName("L'équipe voit le lien sur la fiche et la ligne, le corrige (tracé au journal) ; droits : étudiant et équipe chacun leur route")
    void staffSeesAndEditsPortfolio() throws Exception {
        Student other = save(new Student(), "omar.portfolio@itic.fr", "Omar", RoleEnum.STUDENT);
        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"https://nina.design\"}"), nina)
                .andExpect(status().isOk());
        perform(get("/dashboard/students/" + nina.getId()), advisor).andExpect(jsonPath("$.data.portfolioUrl").value("https://nina.design"));
        perform(get("/dashboard/students/" + nina.getId() + "/row"), advisor).andExpect(jsonPath("$.data.portfolioUrl").value("https://nina.design"));

        long before = auditLogRepository.count();
        perform(put("/dashboard/students/" + nina.getId() + "/portfolio").contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"nina-design.fr\"}"), advisor).andExpect(status().isOk()).andExpect(jsonPath("$.data.url").value("https://nina-design.fr"));
        perform(put("/dashboard/students/" + nina.getId() + "/portfolio").contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"\"}"), admin).andExpect(status().isOk());
        assertThat(auditLogRepository.count()).isEqualTo(before + 2);
        assertThat(auditLogRepository.findAll()).anyMatch(log -> log.getAction() == AuditAction.OTHER
                && log.getDescription() != null && log.getDescription().contains("portfolio"));
        // Même valeur : rien n'est réécrit ni tracé.
        perform(put("/dashboard/students/" + nina.getId() + "/portfolio").contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"\"}"), admin).andExpect(status().isOk());
        assertThat(auditLogRepository.count()).isEqualTo(before + 2);

        perform(put("/dashboard/students/" + other.getId() + "/portfolio").contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"https://pirate.fr\"}"), nina).andExpect(status().isForbidden());
        assertThat(studentRepository.findById(other.getId()).orElseThrow().getPortfolioUrl()).isNull();
        perform(get("/me/portfolio"), advisor).andExpect(status().isForbidden());
        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"https://a.fr\"}"), admin)
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/me/portfolio")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("RGPD : lien dans l'export ; effacé à l'anonymisation")
    void gdpr() throws Exception {
        perform(put("/me/portfolio").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"https://nina.design\"}"), nina)
                .andExpect(status().isOk());
        entityManager.flush();
        perform(get("/gdpr/export"), nina).andExpect(jsonPath("$.data.userProfile.portfolioUrl").value("https://nina.design"));
        perform(patch("/gdpr/students/" + nina.getId() + "/anonymize"), admin).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertThat(studentRepository.findById(nina.getId()).orElseThrow().getPortfolioUrl()).isNull();
        // Compte anonymisé : l'équipe ne peut plus y rattacher de lien.
        perform(put("/dashboard/students/" + nina.getId() + "/portfolio").contentType(MediaType.APPLICATION_JSON)
                .content("{\"url\":\"https://nina.design\"}"), admin).andExpect(status().isForbidden());
        assertThat(studentRepository.findById(nina.getId()).orElseThrow().getPortfolioUrl()).isNull();
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtAuthProvider.createToken(details).get("token")));
    }

    private <T extends User> T save(T user, String email, String firstName, RoleEnum role) {
        user.setEmail(email);
        user.setFirstName(firstName);
        user.setLastName("Portfolio");
        user.setPassword(passwordEncoder.encode("Password123!"));
        user.setEmailVerified(true);
        user.setRole(roleRepository.findByName(role));
        user.setActive(true);
        return userRepository.save(user);
    }
}
