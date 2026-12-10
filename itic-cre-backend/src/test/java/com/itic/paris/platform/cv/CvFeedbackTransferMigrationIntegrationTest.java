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
import org.springframework.http.MediaType;
import com.jayway.jsonpath.JsonPath;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * V66_2 : chaque ancien retour sur un CV (cv_commentaires) devient un message « Retour sur ton CV » de l'équipe dans
 * le fil de l'étudiant (auteur d'origine, « Équipe ITIC » si l'auteur a été supprimé), à sa date d'origine (le fil est
 * trié par date puis identifiant : il se place à sa date parmi les autres messages), texte tel quel, découpé en
 * morceaux de 3 900 octets au plus s'il est long. Lu si l'étudiant avait tout lu ; lire le fil jusqu'au dernier message
 * affiché le marque lu. Aucun doublon si la reprise est rejouée, rien de supprimé, aucun e-mail au déploiement ; un
 * nouveau message de l'équipe donne ensuite un avis, une fois, après le délai normal. Aperçu de la liste de l'équipe
 * inchangé.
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
    @DisplayName("Un message par retour : le texte tel quel, à la date d'origine du retour, auteur d'origine, de l'équipe, "
            + "type CV_FEEDBACK, repris, relié à son retour, sans section ; retour marqué repris et gardé")
    void eachCommentBecomesOneMessage() {
        UUID c1 = comment(inesCv, referent, "  Ajoute tes compétences en SQL.  ", OCT_26);
        UUID c2 = comment(inesCv, referent, "Vu tard le soir.", NOV_03);

        CvFeedbackTransfer.Result result = CvFeedbackTransfer.run(jdbc);
        assertThat(result.comments()).isEqualTo(2);
        assertThat(result.messages()).isEqualTo(2);

        Map<String, Object> m = messageOf(c1);
        assertThat(m.get("body")).as("sans mention « Retour sur ton CV du … » en tête").isEqualTo("Ajoute tes compétences en SQL.");
        assertThat(messageOf(c2).get("body")).isEqualTo("Vu tard le soir.");
        assertThat(instant(m.get("created_at"))).as("date d'origine du retour").isEqualTo(OCT_26);
        assertThat(instant(messageOf(c2).get("created_at"))).isEqualTo(NOV_03);
        assertThat(m.get("cv_comment_id")).isEqualTo(c1);
        assertThat(m.get("imported")).isEqualTo(true);
        assertThat(m.get("from_student")).isEqualTo(false);
        assertThat(m.get("author_id")).isEqualTo(referent.getId());
        assertThat(m.get("kind")).isEqualTo("CV_FEEDBACK");
        assertThat(m.get("cv_section")).isNull();
        assertThat(jdbc.queryForObject("SELECT student_id FROM conversations WHERE id = ?", UUID.class, m.get("conversation_id")))
                .isEqualTo(ines.getId());

        Map<String, Object> c = jdbc.queryForMap("SELECT contenu, transferred_at FROM cv_commentaires WHERE id = ?", c1);
        assertThat(c.get("contenu")).as("rien n'est effacé").isEqualTo("  Ajoute tes compétences en SQL.  ");
        assertThat(c.get("transferred_at")).isNotNull();
    }

    @Test
    @DisplayName("Fil créé s'il n'existe pas (à la date d'origine du retour le plus récent), réutilisé sinon : sa date de "
            + "dernier message avance jusqu'à un retour plus récent, et ne recule jamais pour un retour plus ancien")
    void conversationIsCreatedOrReused() {
        UUID existing = UUID.randomUUID();
        jdbc.update("INSERT INTO conversations (id, student_id, created_at, last_message_at) VALUES (?, ?, ?, ?)",
                existing, ines.getId(), Timestamp.from(OCT_26), Timestamp.from(OCT_26));
        UUID onExisting = comment(inesCv, referent, "Sur un fil existant, plus récent que son dernier message", NOV_03);
        comment(samiCv, referent, "Sans fil", SEP_15);
        comment(samiCv, referent, "Sans fil, plus tard", OCT_26);
        Student lea = save(new Student(), "lea.reprisecv@itic.fr", "Léa", "Petit", RoleEnum.STUDENT);
        entityManager.flush();
        UUID leaConversation = UUID.randomUUID();
        jdbc.update("INSERT INTO conversations (id, student_id, created_at, last_message_at) VALUES (?, ?, ?, ?)",
                leaConversation, lea.getId(), Timestamp.from(SEP_15), Timestamp.from(NOV_03));
        comment(cv(lea), referent, "Plus ancien que le dernier message du fil", SEP_15);

        CvFeedbackTransfer.run(jdbc);

        assertThat(messageOf(onExisting).get("conversation_id")).isEqualTo(existing);
        assertThat(jdbc.queryForObject("SELECT last_message_at FROM conversations WHERE id = ?", Timestamp.class, existing).toInstant())
                .as("avance jusqu'au retour de novembre").isEqualTo(NOV_03);
        assertThat(jdbc.queryForObject("SELECT last_message_at FROM conversations WHERE id = ?", Timestamp.class, leaConversation).toInstant())
                .as("ne recule pas").isEqualTo(NOV_03);
        Map<String, Object> created = jdbc.queryForMap("SELECT created_at, last_message_at FROM conversations WHERE student_id = ?", sami.getId());
        assertThat(instant(created.get("created_at"))).isEqualTo(SEP_15);
        assertThat(instant(created.get("last_message_at"))).isEqualTo(OCT_26);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversations", Long.class)).isEqualTo(3L);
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
    @DisplayName("Long retour accentué avec emojis : plusieurs messages de 3 900 octets au plus, dans l'ordre, à la date du "
            + "retour, tous reliés à lui ; le retour pointe sur le premier")
    void longCommentIsSplitInBytes() {
        String sentence = "Très bien : précise l'expérience chez Café Œuvre — résultats chiffrés 👍🏽 ! ";
        String text = sentence.repeat(130).strip(); // ~10 000 caractères, ~11 000 octets
        UUID c = comment(inesCv, referent, text, OCT_26);

        CvFeedbackTransfer.Result result = CvFeedbackTransfer.run(jdbc);
        assertThat(result.comments()).isEqualTo(1);
        assertThat(result.messages()).isGreaterThan(2);

        List<Map<String, Object>> parts = jdbc.queryForList(
                "SELECT id, body, created_at, kind, cv_comment_id FROM conversation_messages ORDER BY id");
        assertThat(parts).hasSize(result.messages());
        assertThat((String) parts.get(0).get("body")).startsWith("Très bien");
        for (int i = 0; i < parts.size(); i++) {
            String body = (String) parts.get(i).get("body");
            assertThat(CvFeedbackTransfer.utf8Length(body)).isLessThanOrEqualTo(3900);
            assertThat(body).endsWith("(" + (i + 1) + "/" + parts.size() + ")").doesNotContain("�");
            assertThat(instant(parts.get(i).get("created_at"))).isEqualTo(OCT_26);
            assertThat(parts.get(i).get("kind")).isEqualTo("CV_FEEDBACK");
            assertThat(parts.get(i).get("cv_comment_id")).isEqualTo(c);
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
                .andExpect(jsonPath("$.data.unreadCount").value(0)) // lu : elle l'avait déjà sur sa page CV
                .andExpect(status().isOk());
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

    // ─── Avis par e-mail après la reprise ───────────────────────────────────────────

    @Test
    @DisplayName("Étudiante déjà prévenue par e-mail une fois puis qui a lu (avis non nul) : retours repris lus ; "
            + "un nouveau message de l'équipe donne UN avis, après le délai, et un seul")
    void afterTransferNewMessageNotifiesOnceAfterDelayWhenAlreadyNotified() throws Exception {
        long m1 = sendTo(ines, referent, "Bonjour Inès");
        age(m1, OCT_26);
        UUID conversation = conversationId(ines);
        assertThat(notificationService.notifyIfDue(conversation, Instant.now())).as("avis d'octobre").isEqualTo(1);
        read(ines, m1);
        clearInvocations(emailService);
        comment(inesCv, referent, "Ancien retour", SEP_15);

        transfer();

        assertThat(conversationRepository.findById(conversation).orElseThrow().getStudentNotifiedAt())
                .as("série traitée sans e-mail").isNull();
        perform(get("/conversation/me"), ines).andExpect(jsonPath("$.data.unreadCount").value(0));
        assertNewStaffMessageNotifiedOnceAfterDelay(conversation);
    }

    @Test
    @DisplayName("Fil lu, série traitée sans e-mail (avis nul) : le retour repris d'octobre ne fait pas partir l'avis d'un "
            + "nouveau message avant le délai")
    void afterTransferNewMessageWaitsForTheDelayWhenNeverNotified() throws Exception {
        long m1 = sendTo(ines, referent, "Bonjour Inès");
        read(ines, m1);
        UUID conversation = conversationId(ines);
        assertThat(notificationService.notifyIfDue(conversation, Instant.now().plus(Duration.ofHours(2)))).isZero();
        comment(inesCv, referent, "Ancien retour", OCT_26);

        transfer();

        perform(get("/conversation/me"), ines).andExpect(jsonPath("$.data.unreadCount").value(0));
        assertNewStaffMessageNotifiedOnceAfterDelay(conversation);
    }

    @Test
    @DisplayName("Série déjà en attente d'avis (message non lu de 10 min) : l'avis part à l'heure prévue (pas tout de suite "
            + "à cause d'un retour d'octobre), une seule fois ; non lus : le vrai message ET le retour repris (lecture inchangée)")
    void pendingSeriesKeepsItsScheduleAndTheReadMarkDoesNotMove() throws Exception {
        long m1 = sendTo(ines, referent, "Tu as eu l'entreprise ?");
        Instant t = Instant.now();
        age(m1, t.minus(Duration.ofMinutes(10)));
        UUID conversation = conversationId(ines);
        comment(inesCv, referent, "Ancien retour", OCT_26);

        transfer();

        perform(get("/conversation/me"), ines)
                .andExpect(jsonPath("$.data.unreadCount").value(2))
                .andExpect(jsonPath("$.data.lastReadMessageId").value(0));
        assertThat(notificationService.notifyIfDue(conversation, t)).as("au déploiement").isZero();
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofMinutes(49)))).isZero();
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofMinutes(51)))).isEqualTo(1);
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofHours(5)))).isZero();
        verify(emailService, times(1)).sendConversationMessageNotification(anyString(), anyString(), anyString(), any(), anyString(), anyBoolean());
    }

    @Test
    @DisplayName("Lecture plus récente que les repris : jamais reculée")
    void readMarkNeverMovesBack() throws Exception {
        long m1 = sendTo(ines, referent, "Bonjour Inès");
        read(ines, m1);
        comment(inesCv, referent, "Ancien retour", OCT_26);
        transfer();
        long repris = ((Number) messageOf(jdbc.queryForObject("SELECT id FROM cv_commentaires", UUID.class)).get("id")).longValue();

        perform(get("/conversation/me"), ines).andExpect(jsonPath("$.data.lastReadMessageId").value(repris));
        jdbc.update("UPDATE cv_commentaires SET transferred_at = NULL");
        jdbc.update("UPDATE conversation_reads SET last_read_message_id = ?", repris + 1000);
        transfer();
        assertThat(jdbc.queryForObject("SELECT last_read_message_id FROM conversation_reads", Long.class)).isEqualTo(repris + 1000);
    }

    // ─── Liste des fils de l'équipe ─────────────────────────────────────────────────

    @Test
    @DisplayName("Liste de l'équipe : une question de l'étudiante restée sans réponse reste l'aperçu (« de l'étudiant ») ; "
            + "un fil créé par la reprise montre le retour")
    void listPreviewKeepsAnUnansweredStudentQuestion() throws Exception {
        sendTo(ines, referent, "Bonjour Inès");
        send(ines, "J'ai une question sur ma convention de stage.");
        comment(inesCv, referent, "Ancien retour", OCT_26);
        comment(samiCv, referent, "Retour pour Sami", SEP_15);

        transfer();

        perform(get("/dashboard/conversations?q=reprisecv"), referent)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[?(@.studentFirstName == 'Inès')].lastMessagePreview")
                        .value("J'ai une question sur ma convention de stage."))
                .andExpect(jsonPath("$.data.content[?(@.studentFirstName == 'Inès')].lastMessageFromStudent").value(true))
                .andExpect(jsonPath("$.data.content[?(@.studentFirstName == 'Inès')].unreadCount").value(1))
                .andExpect(jsonPath("$.data.content[?(@.studentFirstName == 'Sami')].lastMessagePreview")
                        .value("Retour pour Sami"))
                .andExpect(jsonPath("$.data.content[?(@.studentFirstName == 'Sami')].lastMessageFromStudent").value(false));

        // Une vraie réponse de l'équipe redevient l'aperçu.
        sendTo(ines, referent, "Je regarde ta convention.");
        perform(get("/dashboard/conversations?q=ines.reprisecv"), referent)
                .andExpect(jsonPath("$.data.content[0].lastMessagePreview").value("Je regarde ta convention."));
    }

    // ─── RGPD ───────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Export RGPD : un retour repris n'apparaît qu'une fois (dans « conversation ») ; un retour non repris reste dans « cv.commentes »")
    void gdprExportHasTransferredFeedbackOnce() throws Exception {
        comment(inesCv, referent, "Retour repris", OCT_26);
        transfer();
        comment(inesCv, referent, "Retour pas encore repris", NOV_03);

        perform(get("/gdpr/export"), ines)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cv.commentes", hasSize(1)))
                .andExpect(jsonPath("$.data.cv.commentes[0]").value("Retour pas encore repris"))
                .andExpect(jsonPath("$.data.conversation", hasSize(1)))
                .andExpect(jsonPath("$.data.conversation[0].message").value("Retour repris"))
                .andExpect(jsonPath("$.data.conversation[0].deleted").value(false));
    }

    // ─── Ordre du fil : anciens retours à leur date ─────────────────────────────────

    @Test
    @DisplayName("Fil mélangé (message de septembre, retour repris d'octobre, message de novembre) : affiché dans l'ordre "
            + "des dates, côté étudiant comme côté équipe, et dans l'export RGPD")
    void mixedThreadIsInDateOrder() throws Exception {
        long sep = sendTo(ines, referent, "Message de septembre");
        long nov = send(ines, "Message de novembre");
        age(sep, SEP_15);
        age(nov, NOV_03);
        comment(inesCv, referent, "Retour d'octobre", OCT_26);

        transfer();

        perform(get("/conversation/me"), ines)
                .andExpect(jsonPath("$.data.messages[*].body").value(org.hamcrest.Matchers.contains(
                        "Message de septembre", "Retour d'octobre", "Message de novembre")));
        perform(get("/dashboard/conversations/students/" + ines.getId()), referent)
                .andExpect(jsonPath("$.data.messages[*].body").value(org.hamcrest.Matchers.contains(
                        "Message de septembre", "Retour d'octobre", "Message de novembre")));
        perform(get("/gdpr/export"), ines)
                .andExpect(jsonPath("$.data.conversation[*].message").value(org.hamcrest.Matchers.contains(
                        "Message de septembre", "Retour d'octobre", "Message de novembre")));
    }

    @Test
    @DisplayName("« Afficher les messages précédents » (limit croissant) sur un fil mélangé : chaque page prolonge la "
            + "précédente vers le passé, sans doublon ni trou")
    void paginationHasNoDuplicateNorGap() throws Exception {
        long sep = sendTo(ines, referent, "A septembre");
        long nov1 = send(ines, "D novembre");
        long nov2 = sendTo(ines, referent, "E novembre, plus tard");
        age(sep, SEP_15);
        age(nov1, NOV_03);
        age(nov2, NOV_03.plus(Duration.ofHours(1)));
        comment(inesCv, referent, "B retour du 15 octobre", Instant.parse("2026-10-15T10:00:00Z"));
        comment(inesCv, referent, "C retour du 26 octobre", OCT_26);
        transfer();

        List<String> expected = List.of("A septembre", "B retour du 15 octobre", "C retour du 26 octobre", "D novembre",
                "E novembre, plus tard");
        for (int limit = 1; limit <= 5; limit++) {
            perform(get("/conversation/me?limit=" + limit), ines)
                    .andExpect(jsonPath("$.data.messages[*].body").value(org.hamcrest.Matchers.contains(
                            expected.subList(5 - limit, 5).toArray())))
                    .andExpect(jsonPath("$.data.hasMore").value(limit < 5));
        }
    }

    @Test
    @DisplayName("Non-lus sur un fil mélangé : le retour repris compte tant que le fil n'est pas lu ; lire jusqu'au dernier "
            + "message affiché le marque lu, même s'il n'est pas dans la page affichée")
    void readingUpToTheLastShownMessageReadsOlderDatedImports() throws Exception {
        long sep = sendTo(ines, referent, "Message de septembre, non lu");
        long nov = send(ines, "Message de novembre");
        age(sep, SEP_15);
        age(nov, NOV_03);
        comment(inesCv, referent, "Retour d'octobre", OCT_26);
        transfer();
        long repris = ((Number) messageOf(jdbc.queryForObject("SELECT id FROM cv_commentaires", UUID.class)).get("id")).longValue();
        assertThat(repris).as("identifiant plus grand que le message de novembre").isGreaterThan(nov);

        perform(get("/conversation/me?limit=1"), ines)
                .andExpect(jsonPath("$.data.messages[*].body").value(org.hamcrest.Matchers.contains("Message de novembre")))
                .andExpect(jsonPath("$.data.unreadCount").value(2));
        read(ines, nov); // le front envoie le dernier message affiché

        perform(get("/conversation/me"), ines)
                .andExpect(jsonPath("$.data.unreadCount").value(0))
                .andExpect(jsonPath("$.data.lastReadMessageId").value(repris));
        perform(get("/conversation/me/unread-count"), ines).andExpect(jsonPath("$.data").value(0));
    }

    @Test
    @DisplayName("Lire jusqu'à un message affiché ne marque pas lu un message affiché après lui")
    void readingUpToAMessageDoesNotReadLaterOnes() throws Exception {
        long sep = sendTo(ines, referent, "Septembre");
        long dec = sendTo(ines, referent, "Décembre, après le retour");
        age(sep, SEP_15);
        comment(inesCv, referent, "Retour d'octobre", OCT_26);
        transfer();
        long repris = ((Number) messageOf(jdbc.queryForObject("SELECT id FROM cv_commentaires", UUID.class)).get("id")).longValue();
        // La reprise n'a rien marqué lu (deux messages de l'équipe n'étaient pas lus) : retour d'octobre non lu.
        perform(get("/conversation/me"), ines).andExpect(jsonPath("$.data.unreadCount").value(3));

        read(ines, sep);
        perform(get("/conversation/me"), ines)
                .andExpect(jsonPath("$.data.unreadCount").value(2))
                .andExpect(jsonPath("$.data.lastReadMessageId").value(sep));
        assertThat(repris).isGreaterThan(dec);
    }

    /** Après la reprise : un nouveau message de l'équipe, rien avant le délai, un avis après, puis plus rien. */
    private void assertNewStaffMessageNotifiedOnceAfterDelay(UUID conversation) throws Exception {
        Instant t = Instant.now();
        assertThat(notificationService.notifyIfDue(conversation, t)).as("au déploiement").isZero();
        sendTo(ines, referent, "Nouveau message après la reprise");
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofMinutes(59)))).as("avant le délai").isZero();
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofMinutes(62)))).as("après le délai").isEqualTo(1);
        assertThat(notificationService.notifyIfDue(conversation, t.plus(Duration.ofHours(5)))).as("pas de relance").isZero();
        verify(emailService, times(1)).sendConversationMessageNotification(eq("ines.reprisecv@itic.fr"), anyString(), anyString(),
                eq("Romain Référent"), anyString(), eq(true));
        verify(emailService, times(1)).sendConversationMessageNotification(anyString(), anyString(), anyString(), any(), anyString(), anyBoolean());
    }

    /** La reprise tourne en JDBC : l'état JPA est écrit avant, et oublié après (sinon il écraserait la reprise). */
    private void transfer() {
        entityManager.flush();
        CvFeedbackTransfer.run(jdbc);
        entityManager.clear();
    }

    private void age(long messageId, Instant createdAt) {
        entityManager.flush();
        jdbc.update("UPDATE conversation_messages SET created_at = ? WHERE id = ?", Timestamp.from(createdAt), messageId);
    }

    private void read(Student s, long lastMessageId) throws Exception {
        perform(post("/conversation/me/read").contentType(MediaType.APPLICATION_JSON).content("{\"lastMessageId\":" + lastMessageId + "}"), s)
                .andExpect(status().isNoContent());
    }

    private UUID conversationId(Student s) {
        entityManager.flush();
        return jdbc.queryForObject("SELECT id FROM conversations WHERE student_id = ?", UUID.class, s.getId());
    }

    private long send(Student author, String body) throws Exception {
        return id(perform(post("/conversation/me/messages").contentType(MediaType.APPLICATION_JSON).content(json(body)), author)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private long sendTo(Student target, User staff, String body) throws Exception {
        return id(perform(post("/dashboard/conversations/students/" + target.getId() + "/messages")
                .contentType(MediaType.APPLICATION_JSON).content(json(body)), staff)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private static long id(String response) {
        return ((Number) JsonPath.read(response, "$.data.id")).longValue();
    }

    private static String json(String body) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of("body", body));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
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
        return jdbc.queryForMap("SELECT id, conversation_id, author_id, from_student, body, created_at, kind, cv_section, imported, cv_comment_id "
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
