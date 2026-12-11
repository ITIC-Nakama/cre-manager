package com.itic.paris.platform.cv;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.model.AuditLog;
import com.itic.paris.platform.audit.repository.AuditLogRepository;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Admin;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.cv.migration.CvFeedbackTransfer;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVCommentaire;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.repository.CVCommentaireRepository;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.messaging.model.ConversationMessage;
import com.itic.paris.platform.messaging.repository.ConversationMessageRepository;
import com.itic.paris.platform.messaging.repository.ConversationRepository;
import com.itic.paris.platform.messaging.service.ConversationNotificationService;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Suppression d'un retour sur le CV (décision du 10/12) : seulement par son auteur ou un admin (sinon 403), seulement un
 * retour sur le CV. Le message reste dans le fil à sa place, son texte est effacé en base ; l'écran affiche « Retour
 * supprimé par le conseiller » (son auteur) ou « Retour supprimé par l'équipe ITIC » (un admin qui n'en est pas
 * l'auteur). Trace au journal d'audit (qui, quand, quel message, sans le texte). Aucun avis par e-mail, rien à lire.
 * Même règle sur l'ancienne route DELETE /cv/comments/{id}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CvFeedbackDeletionIntegrationTest {

    private static final String TEXT = "Ton accroche est trop longue, vise deux lignes.";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private CVCommentaireRepository commentRepository;
    @Autowired private ConversationRepository conversationRepository;
    @Autowired private ConversationMessageRepository messageRepository;
    @Autowired private ConversationNotificationService notificationService;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;
    @Autowired private JdbcTemplate jdbc;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;

    private Admin admin;
    private Advisor referent;
    private Advisor colleague;
    private Student student;
    private CV cv;

    @BeforeEach
    void setUp() {
        admin = save(new Admin(), "admin.suppretour@itic.fr", "Alice", "Admin", RoleEnum.ADMIN);
        referent = save(new Advisor(), "referent.suppretour@itic.fr", "Romain", "Référent", RoleEnum.ADVISOR);
        colleague = save(new Advisor(), "collegue.suppretour@itic.fr", "Claire", "Collègue", RoleEnum.ADVISOR);
        student = save(new Student(), "ines.suppretour@itic.fr", "Inès", "Martin", RoleEnum.STUDENT);
        student.setAdvisor(referent);
        student = studentRepository.save(student);
        cv = cv(student);
    }

    @Test
    @DisplayName("Son auteur supprime son retour : 204 ; le message reste à sa place, texte et section effacés en base, "
            + "« supprimé par le conseiller » (AUTHOR) côté équipe comme côté étudiant")
    void authorDeletesHisFeedback() throws Exception {
        long before = sendMessage("Bonjour Inès");
        long feedback = feedback(referent, TEXT, "accroche");
        long after = sendMessage("Dis-moi si c'est plus clair.");

        perform(deleteFeedback(feedback), referent).andExpect(status().isNoContent());

        flushAndClear();
        ConversationMessage m = messageRepository.findById(feedback).orElseThrow();
        assertThat(m.getBody()).as("texte effacé en base").isEmpty();
        assertThat(m.getCvSection()).isNull();
        assertThat(m.getDeletedAt()).isNotNull();
        assertThat(m.getDeletedByAuthor()).isTrue();
        perform(get("/dashboard/conversations/students/" + student.getId()), colleague)
                .andExpect(jsonPath("$.data.messages[*].id").value(org.hamcrest.Matchers.contains(
                        (int) before, (int) feedback, (int) after)))
                .andExpect(jsonPath("$.data.messages[1].kind").value("CV_FEEDBACK"))
                .andExpect(jsonPath("$.data.messages[1].body").value(""))
                .andExpect(jsonPath("$.data.messages[1].cvSection").value(nullValue()))
                .andExpect(jsonPath("$.data.messages[1].deletion").value("AUTHOR"))
                .andExpect(jsonPath("$.data.messages[0].deletion").value(nullValue()));
        perform(get("/conversation/me"), student)
                .andExpect(jsonPath("$.data.messages[1].deletion").value("AUTHOR"))
                .andExpect(jsonPath("$.data.messages[1].body").value(""));
    }

    @Test
    @DisplayName("Un admin qui n'en est pas l'auteur peut le supprimer : « supprimé par l'équipe ITIC » (TEAM)")
    void adminDeletesSomeoneElsesFeedback() throws Exception {
        long feedback = feedback(referent, TEXT, null);

        perform(deleteFeedback(feedback), admin).andExpect(status().isNoContent());

        perform(get("/conversation/me"), student)
                .andExpect(jsonPath("$.data.messages[0].deletion").value("TEAM"));
    }

    @Test
    @DisplayName("Un autre conseiller (même le référent, pour le retour d'un collègue) ne peut pas : 403, rien ne change ; "
            + "un étudiant non plus")
    void otherAdvisorAndStudentAreForbidden() throws Exception {
        long feedback = feedback(colleague, TEXT, "accroche");

        perform(deleteFeedback(feedback), referent)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.messageKey").value("access-denied"));
        perform(deleteFeedback(feedback), student).andExpect(status().isForbidden());

        flushAndClear();
        ConversationMessage m = messageRepository.findById(feedback).orElseThrow();
        assertThat(m.getBody()).isEqualTo(TEXT);
        assertThat(m.isDeleted()).isFalse();
        assertThat(auditLogRepository.findAll()).noneMatch(a -> a.getDescription() != null && a.getDescription().contains("supprimé"));
    }

    @Test
    @DisplayName("Un message ordinaire ne se supprime pas (400) ; un message d'un autre fil : 404")
    void onlyCvFeedbackOfThisThread() throws Exception {
        long ordinary = sendMessage("Bonjour Inès");
        perform(deleteFeedback(ordinary), referent)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("conversation-message-not-deletable"));

        Student other = save(new Student(), "lina.suppretour@itic.fr", "Lina", "Durand", RoleEnum.STUDENT);
        long feedback = feedback(referent, TEXT, null);
        perform(delete("/dashboard/conversations/students/" + other.getId() + "/messages/" + feedback), referent)
                .andExpect(status().isNotFound());
        assertThat(messageRepository.findById(feedback).orElseThrow().isDeleted()).isFalse();
    }

    @Test
    @DisplayName("Journal d'audit : qui (l'acteur), quel message, quel étudiant, sans le texte ; une seule trace même si on "
            + "supprime deux fois (la seconde ne change rien)")
    void auditTraceWithoutText() throws Exception {
        long feedback = feedback(referent, TEXT, null);

        perform(deleteFeedback(feedback), admin).andExpect(status().isNoContent());
        perform(deleteFeedback(feedback), admin).andExpect(status().isNoContent());

        List<AuditLog> traces = auditLogRepository.findAll().stream()
                .filter(a -> a.getDescription() != null && a.getDescription().startsWith("Retour sur le CV supprimé")).toList();
        assertThat(traces).hasSize(1);
        AuditLog trace = traces.get(0);
        assertThat(trace.getAction()).isEqualTo(AuditAction.OTHER);
        assertThat(trace.getActorId()).isEqualTo(admin.getId());
        assertThat(trace.getTargetId()).isEqualTo(student.getId());
        assertThat(trace.getCreatedAt()).isNotNull();
        assertThat(trace.getDescription()).contains("n° " + feedback).contains("Inès Martin").contains("admin")
                .doesNotContain("accroche").doesNotContain("deux lignes");
    }

    @Test
    @DisplayName("Un retour supprimé avant son avis : aucun e-mail, pas non lu pour l'étudiant (badge, fil)")
    void deletedFeedbackIsNeitherNotifiedNorUnread() throws Exception {
        long feedback = feedback(referent, TEXT, null);
        perform(get("/conversation/me/unread-count"), student).andExpect(jsonPath("$.data").value(1));

        perform(deleteFeedback(feedback), referent).andExpect(status().isNoContent());

        perform(get("/conversation/me/unread-count"), student).andExpect(jsonPath("$.data").value(0));
        perform(get("/conversation/me"), student).andExpect(jsonPath("$.data.unreadCount").value(0));
        flushAndClear();
        UUID conversation = conversationRepository.findByStudentId(student.getId()).orElseThrow().getId();
        assertThat(notificationService.notifyIfDue(conversation, Instant.now().plus(Duration.ofHours(3)))).isZero();
        verify(emailService, never()).sendConversationMessageNotification(anyString(), anyString(), anyString(), any(), anyString(), anyBoolean());
    }

    @Test
    @DisplayName("Liste des fils de l'équipe : un retour supprimé en dernier message n'a pas d'aperçu, et dit qui l'a supprimé")
    void listPreviewOfDeletedFeedback() throws Exception {
        long feedback = feedback(referent, TEXT, null);
        perform(deleteFeedback(feedback), admin).andExpect(status().isNoContent());

        perform(get("/dashboard/conversations?q=ines.suppretour"), referent)
                .andExpect(jsonPath("$.data.content[0].lastMessagePreview").value(nullValue()))
                .andExpect(jsonPath("$.data.content[0].lastMessageDeletion").value("TEAM"));
    }

    @Test
    @DisplayName("Liste des fils de l'équipe : un retour sur le CV en dernier message est signalé (badge « Retour CV »), un message ordinaire non, un retour supprimé non plus (il a sa propre mention)")
    void listPreviewFlagsCvFeedback() throws Exception {
        long feedback = feedback(referent, TEXT, null);
        perform(get("/dashboard/conversations?q=ines.suppretour"), referent)
                .andExpect(jsonPath("$.data.content[0].lastMessageCvFeedback").value(true));
        perform(deleteFeedback(feedback), referent).andExpect(status().isNoContent());
        perform(get("/dashboard/conversations?q=ines.suppretour"), referent)
                .andExpect(jsonPath("$.data.content[0].lastMessageCvFeedback").value(false));
        sendMessage("Bonjour, pense à relancer l'entreprise.");
        perform(get("/dashboard/conversations?q=ines.suppretour"), referent)
                .andExpect(jsonPath("$.data.content[0].lastMessageCvFeedback").value(false));
    }

    @Test
    @DisplayName("Export RGPD : un retour supprimé y figure comme supprimé, sans son texte")
    void gdprExportShowsDeletedFeedback() throws Exception {
        long feedback = feedback(referent, TEXT, "accroche");
        feedback(colleague, "Ajoute tes langues.", null);
        perform(deleteFeedback(feedback), referent).andExpect(status().isNoContent());

        String export = perform(get("/gdpr/export"), student).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(export).doesNotContain("deux lignes");
        perform(get("/gdpr/export"), student)
                .andExpect(jsonPath("$.data.conversation[0].message").value("Retour supprimé par le conseiller"))
                .andExpect(jsonPath("$.data.conversation[0].deleted").value(true))
                .andExpect(jsonPath("$.data.conversation[0].label").value("Retour sur ton CV"))
                .andExpect(jsonPath("$.data.conversation[0].author").value("Romain Référent"))
                .andExpect(jsonPath("$.data.conversation[1].message").value("Ajoute tes langues."))
                .andExpect(jsonPath("$.data.conversation[1].deleted").value(false));
    }

    // ─── Anciens retours repris (V66_2) ─────────────────────────────────────────────

    @Test
    @DisplayName("Ancien retour long, repris en plusieurs messages : supprimer un morceau supprime tout le retour, et sa "
            + "ligne d'origine dans cv_commentaires (le texte n'est plus nulle part en base)")
    void transferredFeedbackIsDeletedWhole() throws Exception {
        UUID comment = oldComment(referent, "Très bien, précise tes résultats chiffrés. ".repeat(250));
        transfer();
        List<ConversationMessage> parts = messageRepository.findAllByCvCommentIdOrderByIdAsc(comment);
        assertThat(parts).hasSizeGreaterThan(1);

        perform(deleteFeedback(parts.get(1).getId()), referent).andExpect(status().isNoContent());

        flushAndClear();
        assertThat(messageRepository.findAllByCvCommentIdOrderByIdAsc(comment))
                .hasSize(parts.size())
                .allMatch(ConversationMessage::isDeleted)
                .allMatch(m -> m.getBody().isEmpty());
        assertThat(commentRepository.findById(comment)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversation_messages WHERE body LIKE '%chiffr%'", Long.class)).isZero();
    }

    @Test
    @DisplayName("Ancienne route DELETE /cv/comments/{id}, retour repris : même règle (un collègue : 403 ; son auteur : "
            + "supprimé dans la messagerie, plus de 410)")
    void oldRouteOnTransferredFeedback() throws Exception {
        UUID comment = oldComment(referent, TEXT);
        transfer();

        perform(delete("/cv/comments/" + comment), colleague).andExpect(status().isForbidden());
        flushAndClear();
        assertThat(messageRepository.findAllByCvCommentIdOrderByIdAsc(comment)).noneMatch(ConversationMessage::isDeleted);

        perform(delete("/cv/comments/" + comment), referent).andExpect(status().isOk());
        flushAndClear();
        assertThat(messageRepository.findAllByCvCommentIdOrderByIdAsc(comment))
                .singleElement().satisfies(m -> {
                    assertThat(m.isDeleted()).isTrue();
                    assertThat(m.getDeletedByAuthor()).isTrue();
                });
        assertThat(commentRepository.findById(comment)).isEmpty();
    }

    @Test
    @DisplayName("Ancienne route, retour pas encore repris : son auteur ou un admin le supprime ; un collègue : 403")
    void oldRouteOnNotTransferredComment() throws Exception {
        CVCommentaire byReferent = new CVCommentaire();
        byReferent.setCv(cv);
        byReferent.setAdvisor(referent);
        byReferent.setContenu("Retour pas encore repris");
        byReferent = commentRepository.save(byReferent);

        perform(delete("/cv/comments/" + byReferent.getId()), colleague).andExpect(status().isForbidden());
        assertThat(commentRepository.findById(byReferent.getId())).isPresent();
        perform(delete("/cv/comments/" + byReferent.getId()), admin).andExpect(status().isOk());
        assertThat(commentRepository.findById(byReferent.getId())).isEmpty();
    }

    // ─── Outils ─────────────────────────────────────────────────────────────────────

    private MockHttpServletRequestBuilder deleteFeedback(long messageId) {
        return delete("/dashboard/conversations/students/" + student.getId() + "/messages/" + messageId);
    }

    private long feedback(User author, String contenu, String section) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("contenu", contenu);
        body.put("section", section);
        return id(perform(post("/cv/" + cv.getId() + "/comments").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)), author)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private long sendMessage(String text) throws Exception {
        return id(perform(post("/dashboard/conversations/students/" + student.getId() + "/messages")
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(Map.of("body", text))), referent)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private UUID oldComment(User advisor, String contenu) {
        flushAndClear();
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO cv_commentaires (id, cv_id, advisor_id, contenu, created_at) VALUES (?, ?, ?, ?, ?)",
                id, cv.getId(), advisor.getId(), contenu, Timestamp.from(Instant.parse("2026-10-26T09:30:00Z")));
        return id;
    }

    /** La reprise tourne en JDBC : l'état JPA est écrit avant, et oublié après. */
    private void transfer() {
        entityManager.flush();
        CvFeedbackTransfer.run(jdbc);
        entityManager.clear();
    }

    private void flushAndClear() {
        entityManager.flush();
        entityManager.clear();
    }

    private static long id(String response) {
        return ((Number) JsonPath.read(response, "$.data.id")).longValue();
    }

    private CV cv(Student owner) {
        CV c = new CV();
        c.setStudent(owner);
        c.setFilePath("cvs/" + owner.getId() + "-1700000000000.pdf");
        c.setStatut(cvStatutRepository.findAllByActifTrueOrderByOrdreAsc().get(0));
        c.setSource(CvSource.BUILDER);
        return cvRepository.saveAndFlush(c);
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
