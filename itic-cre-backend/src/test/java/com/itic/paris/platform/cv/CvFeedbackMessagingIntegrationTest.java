package com.itic.paris.platform.cv;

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
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVCommentaire;
import com.itic.paris.platform.cv.model.CvSource;
import com.itic.paris.platform.cv.repository.CVCommentaireRepository;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.messaging.event.ConversationMessagePostedEvent;
import com.itic.paris.platform.messaging.repository.ConversationMessageRepository;
import com.itic.paris.platform.messaging.repository.ConversationRepository;
import com.itic.paris.platform.shared.notification.event.CVCommentAddedEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Retours du conseiller sur le CV, passés dans la messagerie (V66.1) : chaque retour est un message de l'équipe dans
 * le fil de l'étudiant, de type CV_FEEDBACK (« Retour sur ton CV »), avec la section visée facultative. Mêmes droits
 * que la messagerie et que les anciens retours (tout conseiller ou admin) ; plus d'e-mail immédiat ; plus de
 * suppression ; RGPD (export, anonymisation).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@RecordApplicationEvents
class CvFeedbackMessagingIntegrationTest {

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
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;
    @Autowired private ApplicationEvents events;

    @MockitoBean private JavaMailSender javaMailSender;

    private Admin admin;
    private Advisor referent;
    /** Conseiller qui n'est pas le référent de l'étudiante : la messagerie est partagée, il peut envoyer un retour. */
    private Advisor colleague;
    private Student student;
    private CV builderCv;

    @BeforeEach
    void setUp() {
        admin = save(new Admin(), "admin.retourcv@itic.fr", "Alice", "Admin", RoleEnum.ADMIN);
        referent = save(new Advisor(), "referent.retourcv@itic.fr", "Romain", "Référent", RoleEnum.ADVISOR);
        colleague = save(new Advisor(), "collegue.retourcv@itic.fr", "Claire", "Collègue", RoleEnum.ADVISOR);
        student = student("ines.retourcv@itic.fr", "Inès", "Martin", referent);
        builderCv = cv(student, CvSource.BUILDER);
    }

    @Test
    @DisplayName("Un retour sur le CV devient un message « Retour sur ton CV » du fil de l'étudiant, avec sa section ; rien dans cv_commentaires")
    void feedbackBecomesMessageWithSection() throws Exception {
        perform(feedback(builderCv, "  Ajoute un résultat chiffré à ton expérience.  ", "experiences"), referent)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.kind").value("CV_FEEDBACK"))
                .andExpect(jsonPath("$.data.cvSection").value("experiences"))
                .andExpect(jsonPath("$.data.body").value("Ajoute un résultat chiffré à ton expérience."))
                .andExpect(jsonPath("$.data.fromStudent").value(false));

        perform(get("/conversation/me"), student)
                .andExpect(jsonPath("$.data.messages", hasSize(1)))
                .andExpect(jsonPath("$.data.messages[0].kind").value("CV_FEEDBACK"))
                .andExpect(jsonPath("$.data.messages[0].cvSection").value("experiences"))
                .andExpect(jsonPath("$.data.messages[0].authorFirstName").value("Romain"))
                .andExpect(jsonPath("$.data.unreadCount").value(1));
        perform(get("/dashboard/conversations/students/" + student.getId()), colleague)
                .andExpect(jsonPath("$.data.messages[0].kind").value("CV_FEEDBACK"));
        assertThat(commentRepository.count()).isZero();
    }

    @Test
    @DisplayName("Sans section : le retour vise le CV entier ; un message ordinaire reste de type MESSAGE")
    void feedbackWithoutSectionAndOrdinaryMessage() throws Exception {
        perform(feedback(builderCv, "Très bon CV dans l'ensemble.", null), referent)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cvSection").value(nullValue()));
        perform(post("/dashboard/conversations/students/" + student.getId() + "/messages")
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"Bonjour\"}"), referent)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.kind").value("MESSAGE"))
                .andExpect(jsonPath("$.data.cvSection").value(nullValue()));
    }

    @Test
    @DisplayName("CV déposé en PDF : pas de sections, la section demandée est ignorée (lien vers le CV entier)")
    void uploadedCvHasNoSection() throws Exception {
        Student hugo = student("hugo.retourcv@itic.fr", "Hugo", "Moreau", null);
        CV pdf = cv(hugo, CvSource.UPLOAD);
        perform(feedback(pdf, "Mets ton e-mail en haut du CV.", "identite"), referent)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.kind").value("CV_FEEDBACK"))
                .andExpect(jsonPath("$.data.cvSection").value(nullValue()));
    }

    @Test
    @DisplayName("Section inconnue : 400, aucun message")
    void unknownSectionRejected() throws Exception {
        perform(feedback(builderCv, "Retour", "salaire"), referent)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("cv-feedback-section-invalid"));
        assertThat(messageRepository.count()).isZero();
    }

    @Test
    @DisplayName("Droits : un conseiller qui n'est pas le référent et un admin peuvent envoyer ; un étudiant ne peut pas (403)")
    void accessRules() throws Exception {
        perform(feedback(builderCv, "Retour du collègue", "accroche"), colleague).andExpect(status().isOk());
        perform(feedback(builderCv, "Retour de l'admin", null), admin).andExpect(status().isOk());

        Student other = student("lina.retourcv@itic.fr", "Lina", "Durand", referent);
        perform(feedback(builderCv, "Je me fais un retour", null), student).andExpect(status().isForbidden());
        perform(feedback(builderCv, "Retour sur le CV d'une autre", null), other).andExpect(status().isForbidden());
        assertThat(messageRepository.count()).isEqualTo(2);
    }

    @Test
    @DisplayName("Compte étudiant désactivé : 409, comme pour un message ; 4001 caractères : 400")
    void inactiveStudentAndTooLong() throws Exception {
        perform(feedback(builderCv, "a".repeat(4001), null), referent).andExpect(status().isBadRequest());
        student.setActive(false);
        studentRepository.save(student);
        perform(feedback(builderCv, "Retour", null), referent)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("conversation-student-inactive"));
        assertThat(messageRepository.count()).isZero();
    }

    @Test
    @DisplayName("Limite en octets (base de production en SQL_ASCII) : 2 000 « é » (4 000 octets) passent ; 2 001 « é » (4 002 octets, "
            + "2 001 caractères) : 400 clair, pour un retour comme pour un message ordinaire de l'équipe ou de l'étudiant")
    void byteLimitForEveryMessage() throws Exception {
        String atLimit = "é".repeat(2000);
        String overLimit = "é".repeat(2001);
        String staffMessages = "/dashboard/conversations/students/" + student.getId() + "/messages";

        perform(feedback(builderCv, overLimit, null), referent)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("conversation-message-too-long-bytes"));
        perform(post(staffMessages).contentType(MediaType.APPLICATION_JSON).content(body(overLimit)), referent)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("conversation-message-too-long-bytes"));
        perform(post("/conversation/me/messages").contentType(MediaType.APPLICATION_JSON).content(body("👍".repeat(1001))), student)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("conversation-message-too-long-bytes"));
        assertThat(messageRepository.count()).isZero();

        perform(feedback(builderCv, atLimit, null), referent).andExpect(status().isOk());
        perform(post(staffMessages).contentType(MediaType.APPLICATION_JSON).content(body(atLimit)), referent)
                .andExpect(status().isCreated());
        perform(post("/conversation/me/messages").contentType(MediaType.APPLICATION_JSON).content(body("👍".repeat(1000))), student)
                .andExpect(status().isCreated());
        assertThat(messageRepository.count()).isEqualTo(3);
    }

    @Test
    @DisplayName("Suppression d'un conseiller qui n'a fait que des retours dans la messagerie : désactivé, pas supprimé ; "
            + "un conseiller qui n'a écrit que des messages ordinaires reste supprimable (ses messages : « Ancien conseiller »)")
    void advisorWithCvFeedbackIsDeactivatedNotDeleted() throws Exception {
        perform(feedback(builderCv, "Ajoute tes langues.", "langues"), colleague).andExpect(status().isOk());
        Advisor chatter = save(new Advisor(), "bavard.retourcv@itic.fr", "Paul", "Bavard", RoleEnum.ADVISOR);
        perform(post("/dashboard/conversations/students/" + student.getId() + "/messages")
                .contentType(MediaType.APPLICATION_JSON).content(body("Bonjour Inès")), chatter)
                .andExpect(status().isCreated());
        assertThat(commentRepository.count()).as("aucun ancien commentaire").isZero();

        perform(delete("/auth/users/" + colleague.getId()), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(false));
        entityManager.flush();
        entityManager.clear();
        assertThat(userRepository.findById(colleague.getId())).get().extracting(User::isActive).isEqualTo(false);

        perform(delete("/auth/users/" + chatter.getId()), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(true));
    }

    private String body(String text) throws Exception {
        return objectMapper.writeValueAsString(java.util.Map.of("body", text));
    }

    @Test
    @DisplayName("Plus d'e-mail immédiat « nouveau commentaire » : seul l'avis habituel de la messagerie est prévu")
    void noImmediateEmailEvent() throws Exception {
        perform(feedback(builderCv, "Retour", "langues"), referent).andExpect(status().isOk());
        assertThat(events.stream(CVCommentAddedEvent.class)).isEmpty();
        assertThat(events.stream(ConversationMessagePostedEvent.class)).hasSize(1);
    }

    @Test
    @DisplayName("Un retour ne se supprime plus : l'ancienne route répond 410 et ne supprime rien")
    void deletionRetired() throws Exception {
        CVCommentaire old = new CVCommentaire();
        old.setCv(builderCv);
        old.setAdvisor(referent);
        old.setContenu("Ancien retour");
        old = commentRepository.save(old);

        perform(delete("/cv/comments/" + old.getId()), admin)
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.messageKey").value("cv-comment-delete-retired"));
        assertThat(commentRepository.findById(old.getId())).isPresent();
    }

    @Test
    @DisplayName("RGPD : l'export contient les retours (étiquette « Retour sur ton CV », section) ; l'anonymisation les supprime")
    void gdprExportAndAnonymization() throws Exception {
        perform(feedback(builderCv, "Précise ton niveau d'anglais.", "langues"), referent).andExpect(status().isOk());

        perform(get("/gdpr/export"), student)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.conversation", hasSize(1)))
                .andExpect(jsonPath("$.data.conversation[0].label").value("Retour sur ton CV"))
                .andExpect(jsonPath("$.data.conversation[0].cvSection").value("langues"))
                .andExpect(jsonPath("$.data.conversation[0].message").value("Précise ton niveau d'anglais."))
                .andExpect(jsonPath("$.data.conversation[0].author").value("Romain Référent"));

        perform(patch("/gdpr/students/" + student.getId() + "/anonymize"), admin).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertThat(conversationRepository.findByStudentId(student.getId())).isEmpty();
        assertThat(messageRepository.count()).isZero();
    }

    // ─── Outils ─────────────────────────────────────────────────────────────────────

    private MockHttpServletRequestBuilder feedback(CV cv, String contenu, String section) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("contenu", contenu);
        body.put("section", section);
        return post("/cv/" + cv.getId() + "/comments").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body));
    }

    private CV cv(Student owner, CvSource source) {
        CV cv = new CV();
        cv.setStudent(owner);
        cv.setFilePath("cvs/" + owner.getId() + "-1700000000000.pdf");
        cv.setStatut(cvStatutRepository.findAllByActifTrueOrderByOrdreAsc().get(0));
        cv.setSource(source);
        return cvRepository.save(cv);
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

    private Student student(String email, String firstName, String lastName, User advisor) {
        Student s = save(new Student(), email, firstName, lastName, RoleEnum.STUDENT);
        s.setAdvisor(advisor);
        return studentRepository.save(s);
    }
}
