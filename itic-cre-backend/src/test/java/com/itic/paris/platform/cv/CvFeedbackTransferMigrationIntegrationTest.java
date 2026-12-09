package com.itic.paris.platform.cv;

import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.cv.migration.CvFeedbackTransfer;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.messaging.repository.ConversationRepository;
import com.itic.paris.platform.messaging.service.ConversationNotificationService;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * V66_2 : chaque ancien retour sur un CV (cv_commentaires) devient un message « Retour sur ton CV » de l'équipe dans
 * le fil de l'étudiant (auteur et date d'origine, « Équipe ITIC » si l'auteur a été supprimé), découpé en morceaux de
 * 3 900 octets au plus s'il est long. Aucun doublon si la reprise est rejouée, rien de supprimé, aucun e-mail.
 * La migration Java V66_2 appelle exactement {@link CvFeedbackTransfer} (les tests tournent sur H2, sans Flyway).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CvFeedbackTransferMigrationIntegrationTest {

    private static final Instant SEP_15 = Instant.parse("2026-09-15T08:00:00Z");
    private static final Instant OCT_26 = Instant.parse("2026-10-26T09:30:00Z");
    private static final Instant NOV_03 = Instant.parse("2026-11-03T14:00:00Z");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private ConversationRepository conversationRepository;
    @Autowired private ConversationNotificationService notificationService;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;

    private Advisor referent;
    private Student ines;
    private Student sami;
    private CV inesCv;
    private CV samiCv;

    @BeforeEach
    void setUp() {
        referent = save(new Advisor(), "referent.reprisecv@itic.fr", "Romain", "Référent", RoleEnum.ADVISOR);
        ines = save(new Student(), "ines.reprisecv@itic.fr", "Inès", "Martin", RoleEnum.STUDENT);
        ines.setAdvisor(referent);
        sami = save(new Student(), "sami.reprisecv@itic.fr", "Sami", "Haddad", RoleEnum.STUDENT);
        userRepository.saveAll(List.of(ines, sami));
        inesCv = cv(ines);
        samiCv = cv(sami);
        entityManager.flush();
    }

    @Test
    @DisplayName("Un message par retour : texte, date et auteur d'origine, de l'équipe, type CV_FEEDBACK, sans section ; retour marqué repris et gardé")
    void eachCommentBecomesOneMessage() {
        UUID c1 = comment(inesCv, referent, "Ajoute tes compétences en SQL.", OCT_26);

        CvFeedbackTransfer.Result result = CvFeedbackTransfer.run(jdbc);
        assertThat(result.comments()).isEqualTo(1);
        assertThat(result.messages()).isEqualTo(1);

        Map<String, Object> m = messageOf(c1);
        assertThat(m.get("body")).isEqualTo("Ajoute tes compétences en SQL.");
        assertThat(instant(m.get("created_at"))).isEqualTo(OCT_26);
        assertThat(m.get("from_student")).isEqualTo(false);
        assertThat(m.get("author_id")).isEqualTo(referent.getId());
        assertThat(m.get("kind")).isEqualTo("CV_FEEDBACK");
        assertThat(m.get("cv_section")).isNull();
        assertThat(jdbc.queryForObject("SELECT student_id FROM conversations WHERE id = ?", UUID.class, m.get("conversation_id")))
                .isEqualTo(ines.getId());

        Map<String, Object> c = jdbc.queryForMap("SELECT contenu, transferred_at FROM cv_commentaires WHERE id = ?", c1);
        assertThat(c.get("contenu")).as("rien n'est effacé").isEqualTo("Ajoute tes compétences en SQL.");
        assertThat(c.get("transferred_at")).isNotNull();
    }

    @Test
    @DisplayName("Fil créé s'il n'existe pas, réutilisé sinon (sans changer sa date de dernier message si le retour est plus ancien)")
    void conversationIsCreatedOrReused() {
        UUID existing = UUID.randomUUID();
        jdbc.update("INSERT INTO conversations (id, student_id, created_at, last_message_at) VALUES (?, ?, ?, ?)",
                existing, ines.getId(), Timestamp.from(NOV_03), Timestamp.from(NOV_03));
        UUID onExisting = comment(inesCv, referent, "Sur un fil existant", OCT_26);
        comment(samiCv, referent, "Sans fil", SEP_15);

        CvFeedbackTransfer.run(jdbc);

        assertThat(messageOf(onExisting).get("conversation_id")).isEqualTo(existing);
        assertThat(jdbc.queryForObject("SELECT last_message_at FROM conversations WHERE id = ?", Timestamp.class, existing).toInstant())
                .isEqualTo(NOV_03);
        Map<String, Object> created = jdbc.queryForMap("SELECT created_at, last_message_at FROM conversations WHERE student_id = ?", sami.getId());
        assertThat(instant(created.get("created_at"))).isEqualTo(SEP_15);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversations", Long.class)).isEqualTo(2L);
    }

    @Test
    @DisplayName("Rejouée : aucun doublon (ni message, ni fil) ; rien n'est supprimé")
    void idempotent() {
        comment(inesCv, referent, "Premier retour", SEP_15);
        comment(inesCv, referent, "Deuxième retour", OCT_26);
        comment(samiCv, null, "Retour orphelin", NOV_03);
        long commentsBefore = jdbc.queryForObject("SELECT count(*) FROM cv_commentaires", Long.class);

        assertThat(CvFeedbackTransfer.run(jdbc).comments()).isEqualTo(3);
        long messages = jdbc.queryForObject("SELECT count(*) FROM conversation_messages", Long.class);
        long conversations = jdbc.queryForObject("SELECT count(*) FROM conversations", Long.class);
        assertThat(CvFeedbackTransfer.run(jdbc)).as("deuxième passage").isEqualTo(new CvFeedbackTransfer.Result(0, 0, 0));
        assertThat(CvFeedbackTransfer.run(jdbc).messages()).as("troisième passage").isZero();

        assertThat(messages).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversation_messages", Long.class)).isEqualTo(messages);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversations", Long.class)).isEqualTo(conversations);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cv_commentaires", Long.class)).isEqualTo(commentsBefore);
    }

    @Test
    @DisplayName("Long retour accentué avec emojis : plusieurs messages de 3 900 octets au plus, dans l'ordre, même date ; le retour pointe sur le premier")
    void longCommentIsSplitInBytes() {
        String sentence = "Très bien : précise l'expérience chez Café Œuvre — résultats chiffrés 👍🏽 ! ";
        String text = sentence.repeat(130).strip(); // ~10 000 caractères, ~11 000 octets
        UUID c = comment(inesCv, referent, text, OCT_26);

        CvFeedbackTransfer.Result result = CvFeedbackTransfer.run(jdbc);
        assertThat(result.comments()).isEqualTo(1);
        assertThat(result.messages()).isGreaterThan(2);

        List<Map<String, Object>> parts = jdbc.queryForList(
                "SELECT id, body, created_at, kind FROM conversation_messages ORDER BY id");
        assertThat(parts).hasSize(result.messages());
        for (int i = 0; i < parts.size(); i++) {
            String body = (String) parts.get(i).get("body");
            assertThat(CvFeedbackTransfer.utf8Length(body)).isLessThanOrEqualTo(3900);
            assertThat(body).endsWith("(" + (i + 1) + "/" + parts.size() + ")").doesNotContain("�");
            assertThat(instant(parts.get(i).get("created_at"))).isEqualTo(OCT_26);
            assertThat(parts.get(i).get("kind")).isEqualTo("CV_FEEDBACK");
        }
        assertThat(((Number) jdbc.queryForObject("SELECT transferred_message_id FROM cv_commentaires WHERE id = ?", Long.class, c)).longValue())
                .isEqualTo(((Number) parts.get(0).get("id")).longValue());
    }

    @Test
    @DisplayName("Auteur supprimé (advisor_id null) : message sans auteur, de type retour CV (écran : « Équipe ITIC ») ; export RGPD signé « Équipe ITIC »")
    void orphanCommentIsSignedIticTeam() throws Exception {
        comment(inesCv, null, "Retour d'un conseiller parti", OCT_26);
        CvFeedbackTransfer.run(jdbc);
        entityManager.clear();

        perform(get("/conversation/me"), ines)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messages", hasSize(1)))
                .andExpect(jsonPath("$.data.messages[0].kind").value("CV_FEEDBACK"))
                .andExpect(jsonPath("$.data.messages[0].formerStaff").value(true))
                .andExpect(jsonPath("$.data.messages[0].authorId").value(nullValue()))
                .andExpect(jsonPath("$.data.unreadCount").value(1));
        perform(get("/gdpr/export"), ines)
                .andExpect(jsonPath("$.data.conversation[0].author").value("Équipe ITIC"))
                .andExpect(jsonPath("$.data.conversation[0].label").value("Retour sur ton CV"));
    }

    @Test
    @DisplayName("Aucun e-mail : les messages repris sont marqués comme déjà signalés, même longtemps après")
    void noEmailForTransferredFeedback() {
        comment(inesCv, referent, "Avec référent", OCT_26);
        comment(samiCv, null, "Sans auteur", NOV_03);
        CvFeedbackTransfer.run(jdbc);
        entityManager.clear();

        assertThat(conversationRepository.findWithPendingNotifications()).as("aucun fil en attente d'avis").isEmpty();
        Instant muchLater = Instant.now().plus(Duration.ofDays(2)).truncatedTo(ChronoUnit.SECONDS);
        for (UUID conversationId : jdbc.queryForList("SELECT id FROM conversations", UUID.class)) {
            notificationService.notifyIfDue(conversationId, muchLater);
        }
        verify(emailService, never()).sendConversationMessageNotification(anyString(), anyString(), anyString(), any(), anyString(), anyBoolean());
        verify(emailService, never()).onCVCommentAdded(any());
    }

    @Test
    @DisplayName("Étudiant anonymisé (RGPD) : son ancien retour n'est pas repris, aucun fil n'est recréé")
    void anonymizedStudentIsSkipped() {
        Student gone = save(new Student(), "deleted_abc@rgpd.deleted", "Anonyme", "Anonyme", RoleEnum.STUDENT);
        CV goneCv = cv(gone);
        comment(goneCv, referent, "Retour à ne pas reprendre", OCT_26);

        CvFeedbackTransfer.Result result = CvFeedbackTransfer.run(jdbc);
        assertThat(result).isEqualTo(new CvFeedbackTransfer.Result(0, 0, 1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversations WHERE student_id = ?", Long.class, gone.getId())).isZero();
    }

    // ─── Outils ─────────────────────────────────────────────────────────────────────

    /** H2 renvoie un OffsetDateTime pour « timestamp with time zone », PostgreSQL un Timestamp. */
    private static Instant instant(Object value) {
        return value instanceof java.time.OffsetDateTime o ? o.toInstant() : ((Timestamp) value).toInstant();
    }

    private UUID comment(CV cv, User advisor, String contenu, Instant createdAt) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO cv_commentaires (id, cv_id, advisor_id, contenu, created_at) VALUES (?, ?, ?, ?, ?)",
                id, cv.getId(), advisor == null ? null : advisor.getId(), contenu, Timestamp.from(createdAt));
        return id;
    }

    private Map<String, Object> messageOf(UUID commentId) {
        Long messageId = jdbc.queryForObject("SELECT transferred_message_id FROM cv_commentaires WHERE id = ?", Long.class, commentId);
        return jdbc.queryForMap("SELECT id, conversation_id, author_id, from_student, body, created_at, kind, cv_section "
                + "FROM conversation_messages WHERE id = ?", messageId);
    }

    private CV cv(Student owner) {
        CV cv = new CV();
        cv.setStudent(owner);
        cv.setFilePath("cvs/" + owner.getId() + "-1700000000000.pdf");
        cv.setStatut(cvStatutRepository.findAllByActifTrueOrderByOrdreAsc().get(0));
        return cvRepository.saveAndFlush(cv);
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
