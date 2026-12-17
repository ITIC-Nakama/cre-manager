package com.itic.paris.platform.cv.service;

import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVCommentaire;
import com.itic.paris.platform.cv.model.CVStatut;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.model.CvTimelineEvent;
import com.itic.paris.platform.cv.repository.CVCommentaireRepository;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.cv.repository.CvTimelineEventRepository;
import com.itic.paris.platform.messaging.model.ConversationMessage;
import com.itic.paris.platform.messaging.model.dtos.ConversationMessageDto;
import com.itic.paris.platform.messaging.service.ConversationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lot 15.9 (espace talent, demandes du 16/12) : onglet « Correction CV ».
 * <ul>
 *   <li>Le retour du conseiller sur le CV est un message du fil de l'étudiant marqué « correction CV » : un seul
 *   enregistrement, affiché dans Messages (étiquette) et dans l'onglet ; lu à un endroit = lu partout ;</li>
 *   <li>statut automatique : correction envoyée › « À corriger » ; nouvelle version › premier statut (en relecture) ;
 *   validation par le conseiller › « Validé » (XP comme avant) ;</li>
 *   <li>lignes discrètes dans le fil : CV déposé (version N), changement de statut (avec l'XP gagné) ;</li>
 *   <li>les retours envoyés avant ce lot (sans message) sont repris dans le fil, à leur date.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class CvCorrectionService {

    /** Un point de correction : « Section / Problème / Correction », ou une ligne numérotée. */
    private static final Pattern CORRECTION_LINE = Pattern.compile("(?im)^\\s*correction\\s*:");
    private static final Pattern NUMBERED_LINE = Pattern.compile("(?m)^\\s*\\d{1,2}\\s*[.)\\-]\\s+\\S");

    /** Un élément du fil : message (conseiller ou étudiant) ou ligne d'événement. */
    public record Item(String type, Instant createdAt, ConversationMessageDto message, boolean read, String label) {
    }

    /** La carte du CV en haut de l'onglet. */
    public record CvCard(UUID id, String fileName, Instant uploadedAt, int version, String statusName, String statusCode,
                         String statusColor) {
    }

    public record Thread(CvCard cv, List<Item> items, long unread) {
    }

    /**
     * Badge du menu et bandeau du tableau de bord. points : points de la dernière correction non lue (0 : inconnu) ;
     * total : corrections du conseiller dans le fil, anciens retours compris (« Voir les corrections (N) »).
     */
    public record Summary(long unread, int points, boolean toCorrect, long total) {
    }

    private final ConversationService conversationService;
    private final CvTimelineEventRepository eventRepository;
    private final CVRepository cvRepository;
    private final CVStatutRepository statutRepository;
    private final CVCommentaireRepository commentaireRepository;

    // ─── Côté conseiller (appelé par CVService) ──────────────────────────────────────

    /**
     * Un retour vient d'être enregistré : il part dans le fil (« correction CV ») et le statut passe à « À corriger »
     * (s'il existe et si le CV n'y est pas déjà). Renvoie le statut appliqué (vide : inchangé).
     */
    @Transactional
    public Optional<CVStatut> onCorrectionSent(CV cv, CVCommentaire comment, User advisor) {
        ConversationMessage message = conversationService.postCvCorrection(cv.getStudent(), advisor, comment.getContenu());
        if (message != null) {
            comment.setMessageId(message.getId());
            commentaireRepository.save(comment);
        }
        Optional<CVStatut> toCorrect = statutRepository.findByCode(CVStatutCode.A_CORRIGER);
        if (toCorrect.isPresent() && (cv.getStatut() == null || !toCorrect.get().getId().equals(cv.getStatut().getId()))) {
            cv.setStatut(toCorrect.get());
            cv.setUpdatedAt(Instant.now());
            cvRepository.save(cv);
            recordStatus(cv.getStudent(), toCorrect.get(), 0);
            return toCorrect;
        }
        return Optional.empty();
    }

    /** Retour supprimé par le conseiller : son message quitte aussi le fil. */
    @Transactional
    public void onCorrectionDeleted(CVCommentaire comment) {
        conversationService.deleteMessage(comment.getMessageId());
    }

    @Transactional
    public void recordUpload(Student student) {
        long version = eventRepository.countByStudentIdAndKind(student.getId(), CvTimelineEvent.Kind.UPLOADED) + 1;
        record(student, CvTimelineEvent.Kind.UPLOADED, "CV version " + version + " déposé");
    }

    @Transactional
    public void recordStatus(Student student, CVStatut statut, int xpGained) {
        String label = "Statut : " + statut.getNom() + (xpGained > 0 ? " · +" + xpGained + " XP" : "");
        record(student, CvTimelineEvent.Kind.STATUS, label.length() > 200 ? label.substring(0, 200) : label);
    }

    private void record(Student student, CvTimelineEvent.Kind kind, String label) {
        CvTimelineEvent e = new CvTimelineEvent();
        e.setId(UUID.randomUUID());
        e.setStudent(student);
        e.setKind(kind);
        e.setLabel(label);
        e.setCreatedAt(Instant.now());
        eventRepository.save(e);
    }

    // ─── Côté étudiant ────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Thread myThread() {
        UUID studentId = SecurityContextHelper.currentUserId();
        Optional<CV> cv = cvRepository.findByStudentId(studentId);
        List<Item> items = new ArrayList<>();
        long unread = 0;
        for (ConversationService.CvCorrectionMessage m : conversationService.myCvCorrections()) {
            items.add(new Item("MESSAGE", m.message().createdAt(), m.message(), m.read(), null));
            if (!m.read()) {
                unread++;
            }
        }
        // Retours envoyés avant ce lot (aucun message) : repris à leur date, comme des messages lus du conseiller.
        cv.ifPresent(c -> commentaireRepository.findAllByCvIdOrderByCreatedAtDesc(c.getId()).stream()
                .filter(x -> x.getMessageId() == null)
                .forEach(x -> items.add(new Item("MESSAGE", x.getCreatedAt(), legacy(x), true, null))));
        for (CvTimelineEvent e : eventRepository.findByStudentIdOrderByCreatedAtAsc(studentId)) {
            items.add(new Item("EVENT", e.getCreatedAt(), null, true, e.getLabel()));
        }
        items.sort(Comparator.comparing(Item::createdAt));
        return new Thread(cv.map(this::card).orElse(null), items, unread);
    }

    @Transactional(readOnly = true)
    public Summary mySummary() {
        UUID studentId = SecurityContextHelper.currentUserId();
        List<ConversationService.CvCorrectionMessage> messages = conversationService.myCvCorrections();
        long unread = messages.stream().filter(m -> !m.read()).count();
        int points = messages.stream().filter(m -> !m.read() && !m.message().fromStudent())
                .reduce((a, b) -> b).map(m -> points(m.message().body())).orElse(0);
        Optional<CV> cv = cvRepository.findByStudentId(studentId);
        boolean toCorrect = cv.map(c -> c.getStatut() != null && c.getStatut().getCode() == CVStatutCode.A_CORRIGER).orElse(false);
        long legacy = cv.map(c -> commentaireRepository.findAllByCvIdOrderByCreatedAtDesc(c.getId()).stream()
                .filter(x -> x.getMessageId() == null).count()).orElse(0L);
        long total = messages.stream().filter(m -> !m.message().fromStudent()).count() + legacy;
        return new Summary(unread, points, toCorrect, total);
    }

    /** Nombre de points d'une correction : lignes « Correction : », sinon lignes numérotées (0 : texte libre). */
    static int points(String body) {
        if (body == null) {
            return 0;
        }
        int corrections = count(CORRECTION_LINE.matcher(body));
        return corrections > 0 ? corrections : count(NUMBERED_LINE.matcher(body));
    }

    private static int count(Matcher m) {
        int n = 0;
        while (m.find()) {
            n++;
        }
        return n;
    }

    private CvCard card(CV c) {
        int version = (int) Math.max(1, eventRepository.countByStudentIdAndKind(c.getStudent().getId(), CvTimelineEvent.Kind.UPLOADED));
        String path = c.getFilePath();
        Student s = c.getStudent();
        String name = path == null ? null : CvFileNames.friendlyPdfName(s.getLastName(), s.getFirstName(),
                s.getPromotion() != null ? s.getPromotion().getName() : null);
        return new CvCard(c.getId(), name, c.getUploadedAt(), version,
                c.getStatut() != null ? c.getStatut().getNom() : null,
                c.getStatut() != null && c.getStatut().getCode() != null ? c.getStatut().getCode().name() : null,
                c.getStatut() != null ? c.getStatut().getCouleur() : null);
    }

    private static ConversationMessageDto legacy(CVCommentaire x) {
        User a = x.getAdvisor();
        return new ConversationMessageDto(null, x.getContenu(), x.getCreatedAt(), false, false,
                a != null ? a.getId() : null, a != null ? a.getFirstName() : null, a != null ? a.getLastName() : null,
                null, a == null, null, false, true);
    }
}
