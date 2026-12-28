package com.itic.paris.platform.company.service;

import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.model.CompanySpaceRequest;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.model.CompanySpaceStudentMessage;
import com.itic.paris.platform.company.model.CompanySpaceStudentThread;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.repository.CompanySpaceRequestRepository;
import com.itic.paris.platform.company.repository.CompanySpaceStudentMessageRepository;
import com.itic.paris.platform.company.repository.CompanySpaceStudentThreadRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Lot 15.8 (corrections du 16/12, point 6) : « Ce profil m'intéresse », formulaire à deux onglets, pour une entreprise
 * qui a un accès valable.
 * <ul>
 *   <li>« Contacter le Pôle Entreprises » : demande de rendez-vous (visio ou présentiel, 1 à 3 créneaux), rangée dans
 *   l'onglet « Demandes » du back-office (statuts : nouvelle, créneau confirmé, annulée). E-mails au Pôle Entreprises et
 *   au conseiller du talent, accusé de réception à l'entreprise.</li>
 *   <li>« Contacter l'étudiant » : message direct, qui ouvre une conversation « [Entreprise] » dans les Messages du
 *   talent. Alerte par e-mail au talent (sans le contenu), copie au Pôle Entreprises (les profils sont soumis à un
 *   contrat avec l'école). 10 messages par jour et par entreprise au plus. Les réponses du talent partent par e-mail à
 *   l'adresse « Répondre à » de l'entreprise, avec la même copie.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class CompanyContactService {

    public static final int MAX_SLOTS = 3;
    public static final int MESSAGES_PER_DAY = 10;
    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final DateTimeFormatter SLOT_DAY = DateTimeFormatter.ofPattern("EEE dd/MM/yyyy", Locale.FRENCH);
    private static final String KICKER = CompanyOfferValidators.KICKER;

    /** Un créneau proposé : jour, heure de début et de fin (« 2027-01-06 », « 10:00 », « 12:00 »). */
    public record Slot(String date, String from, String to) {
    }

    public record MeetingForm(String slug, UUID studentId, String format, List<Slot> slots, String message,
                              String company, String contactName, String email, String phone) {
    }

    /**
     * Lot 20 (retour du 28/12) : phone, format et slots sont facultatifs. L'entreprise ne peut pas répondre dans la
     * messagerie : elle laisse donc de quoi être jointe et peut proposer 1 à 3 créneaux dès son message.
     */
    public record DirectMessageForm(String slug, UUID studentId, String subject, String message, String replyTo,
                                    String phone, String format, List<Slot> slots) {
    }

    /** Côté talent : une conversation et ses messages. contactEmail et contactPhone : où joindre l'entreprise. */
    public record StudentThread(UUID id, String companyName, String contactName, String contactEmail,
                                String contactPhone, Instant lastMessageAt, boolean unread,
                                List<StudentMessage> messages) {
    }

    /** Un créneau proposé, prêt à lire ; past : le jour est passé, le talent ne peut plus le choisir. */
    public record ProposedSlot(String label, boolean past) {
    }

    /** meetingFormat (VISIO, ONSITE) et meetingSlots : seulement si l'entreprise a proposé un rendez-vous. */
    public record StudentMessage(UUID id, String author, String subject, String body, Instant createdAt,
                                 String meetingFormat, List<ProposedSlot> meetingSlots) {
    }

    private final CompanySpaceSettingsService settingsService;
    private final CompanySpaceProgramRepository programRepository;
    private final CompanySpaceRequestRepository requestRepository;
    private final CompanySpaceStudentThreadRepository threadRepository;
    private final CompanySpaceStudentMessageRepository messageRepository;
    private final CompanySpaceService companySpaceService;
    private final StudentRepository studentRepository;
    private final NotificationEmailService notificationEmailService;
    private final FixedWindowRateLimiter rateLimiter;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    // ─── Onglet 1 : rendez-vous par le Pôle Entreprises ───────────────────────────────

    @Transactional
    public void requestMeeting(CompanySpaceCompany company, MeetingForm form, String clientIp) {
        CompanySpaceSettings settings = settingsService.getOrCreate();
        if (!rateLimiter.tryAcquire("company-space-meeting:company:" + company.getId(), 20, Duration.ofDays(1))
                || !rateLimiter.tryAcquire("company-space-meeting:ip:" + clientIp, 20, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        CompanySpaceProgram program = program(form.slug());
        Student student = candidate(program, form.studentId());
        CompanySpaceRequest.MeetingFormat format = format(form.format());
        List<String> slots = slots(form.slots());
        String message = optional(form.message(), 2000);
        String companyName = required(form.company(), 150);
        String contactName = required(form.contactName(), 150);
        String email = required(form.email(), 254).toLowerCase(Locale.ROOT);
        String phone = optional(form.phone(), 30);
        if (!EMAIL.matcher(email).matches()) {
            throw invalid();
        }

        CompanySpaceRequest r = new CompanySpaceRequest();
        r.setKind(CompanySpaceRequest.Kind.MEETING);
        r.setProgram(program);
        r.setStudent(student);
        r.setCompany(companyName);
        r.setContactName(contactName);
        r.setEmail(email);
        r.setPhone(phone);
        r.setMeetingFormat(format);
        r.setMeetingSlots(String.join("\n", slots));
        // La colonne message est obligatoire : le texte de l'entreprise, sinon un résumé de la demande.
        r.setMessage(message != null ? message : "Demande de rendez-vous (" + formatLabel(format) + ").");
        r.setCompanyAccount(company);
        r.setCreatedAt(Instant.now());
        requestRepository.save(r);

        String studentName = student.getFirstName() + " " + student.getLastName();
        List<String> details = new ArrayList<>();
        details.add("Entreprise : " + companyName);
        details.add("Contact : " + contactName + " · " + email + (phone != null ? " · " + phone : ""));
        details.add("Talent : " + studentName + " · " + program.fullName());
        details.add("Format : " + formatLabel(format)
                + (format == CompanySpaceRequest.MeetingFormat.ONSITE ? " (dans les locaux de l'entreprise)" : ""));
        slots.forEach(s -> details.add("Créneau : " + slotLabel(s)));
        String adminUrl = frontendUrl + "/supervisor/espace-entreprise?onglet=demandes";
        OfferMail staffMail = new OfferMail(KICKER, "Demande de rendez-vous", null,
                List.of(companyName + " souhaite rencontrer " + studentName + ". Confirmez un créneau avec l'entreprise et "
                        + "l'étudiant, puis notez-le dans l'onglet « Demandes »."),
                details, message, adminUrl, "Ouvrir les demandes");
        String subject = "Espace entreprise : " + companyName + " demande un rendez-vous avec " + studentName;
        Set<String> staff = new LinkedHashSet<>();
        if (settings.getNotificationEmail() != null && !settings.getNotificationEmail().isBlank()) {
            staff.add(settings.getNotificationEmail().trim().toLowerCase(Locale.ROOT));
        }
        User advisor = student.getAdvisor();
        if (advisor != null && advisor.getEmail() != null && !advisor.getEmail().isBlank()) {
            staff.add(advisor.getEmail().trim().toLowerCase(Locale.ROOT));
        }
        staff.forEach(to -> notificationEmailService.sendCompanySpaceOfferMail(to, subject, staffMail));

        notificationEmailService.sendCompanySpaceOfferMail(email, "Votre demande de rendez-vous a bien été reçue",
                new OfferMail(KICKER, "Demande bien reçue", contactName,
                        List.of("Merci pour votre intérêt pour le profil de " + CompanySpaceService.cardName(student)
                                + " (" + program.fullName() + ").", "Le Pôle Entreprises organise le rendez-vous avec "
                                + "l'étudiant et vous confirme le créneau par e-mail."),
                        slots.stream().map(s -> "Créneau proposé : " + slotLabel(s)).toList(), null, null, null));
    }

    // ─── Onglet 2 : message direct à l'étudiant ───────────────────────────────────────

    @Transactional
    public void sendDirectMessage(CompanySpaceCompany company, DirectMessageForm form, String clientIp) {
        if (!rateLimiter.tryAcquire("company-space-student-message:company:" + company.getId(), MESSAGES_PER_DAY,
                Duration.ofDays(1))
                || !rateLimiter.tryAcquire("company-space-student-message:ip:" + clientIp, 30, Duration.ofHours(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        CompanySpaceProgram program = program(form.slug());
        Student student = candidate(program, form.studentId());
        String subject = required(form.subject(), 200);
        String body = required(form.message(), 4000);
        String replyTo = required(form.replyTo(), 254).toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(replyTo).matches()) {
            throw invalid();
        }
        String phone = optional(form.phone(), 30);
        // Créneaux facultatifs ; s'il y en a, le format (visio ou présentiel) est obligatoire.
        boolean proposes = form.slots() != null && !form.slots().isEmpty();
        List<String> proposed = proposes ? slots(form.slots()) : List.of();
        CompanySpaceRequest.MeetingFormat meetingFormat = proposes ? format(form.format()) : null;
        Instant now = Instant.now();
        CompanySpaceStudentThread thread = threadRepository.findByCompanyIdAndStudentId(company.getId(), student.getId())
                .orElseGet(() -> {
                    CompanySpaceStudentThread t = new CompanySpaceStudentThread();
                    t.setId(UUID.randomUUID());
                    t.setCompany(company);
                    t.setStudent(student);
                    t.setCompanyName(company.getCompanyName());
                    t.setCreatedAt(now);
                    return t;
                });
        thread.setContactName(company.getContactName());
        thread.setReplyTo(replyTo);
        if (phone != null) {
            thread.setPhone(phone); // un message sans téléphone n'efface pas celui déjà donné
        }
        thread.setLastMessageAt(now);
        threadRepository.save(thread);
        CompanySpaceStudentMessage m = new CompanySpaceStudentMessage();
        m.setId(UUID.randomUUID());
        m.setThread(thread);
        m.setAuthor(CompanySpaceStudentMessage.Author.COMPANY);
        m.setSubject(subject);
        m.setBody(body);
        if (proposes) {
            m.setMeetingFormat(meetingFormat.name());
            m.setMeetingSlots(String.join("\n", proposed));
        }
        m.setCreatedAt(now);
        messageRepository.save(m);

        // Alerte au talent, sans le contenu : il lit le message sur la plateforme.
        notificationEmailService.sendCompanySpaceOfferMail(student.getEmail(),
                "Nouveau message de " + thread.getCompanyName(),
                new OfferMail(KICKER, "Une entreprise vous a écrit", student.getFirstName(),
                        List.of(thread.getCompanyName() + " a vu votre profil sur l'Espace entreprise d'ITIC Paris et vous a "
                                + "envoyé un message.", "Lisez-le et répondez depuis vos Messages, sur la plateforme."),
                        List.of(), null, frontendUrl + "/student/messages", "Lire le message"));
        copyToStaff("Espace entreprise : " + thread.getCompanyName() + " a écrit à "
                        + student.getFirstName() + " " + student.getLastName(),
                "Message direct d'une entreprise", thread, student, program, subject, body,
                thread.getCompanyName() + " a écrit directement à l'étudiant depuis l'Espace entreprise. Copie pour le suivi "
                        + "de la mise en relation.",
                proposes ? proposed.stream().map(s -> "Créneau proposé (" + formatLabel(meetingFormat) + ") : "
                        + slotLabel(s)).toList() : List.of());
    }

    // ─── Côté talent : ses conversations avec les entreprises ─────────────────────────

    @Transactional(readOnly = true)
    public List<StudentThread> myThreads() {
        UUID studentId = SecurityContextHelper.currentUserId();
        List<CompanySpaceStudentThread> threads = threadRepository.findByStudentIdOrderByLastMessageAtDesc(studentId);
        if (threads.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<CompanySpaceStudentMessage>> byThread = messageRepository
                .findByThreadIdInOrderByCreatedAtAsc(threads.stream().map(CompanySpaceStudentThread::getId).toList())
                .stream().collect(Collectors.groupingBy(m -> m.getThread().getId()));
        return threads.stream().map(t -> {
            List<CompanySpaceStudentMessage> messages = byThread.getOrDefault(t.getId(), List.of());
            boolean unread = messages.stream().anyMatch(m -> m.getAuthor() == CompanySpaceStudentMessage.Author.COMPANY
                    && (t.getStudentReadAt() == null || m.getCreatedAt().isAfter(t.getStudentReadAt())));
            return new StudentThread(t.getId(), t.getCompanyName(), t.getContactName(), t.getReplyTo(), t.getPhone(),
                    t.getLastMessageAt(), unread, messages.stream().map(CompanyContactService::view).toList());
        }).toList();
    }

    @Transactional(readOnly = true)
    public long myUnreadCount() {
        return threadRepository.countUnreadForStudent(SecurityContextHelper.currentUserId());
    }

    @Transactional
    public void markRead(UUID threadId) {
        CompanySpaceStudentThread t = ownThread(threadId);
        t.setStudentReadAt(Instant.now());
        threadRepository.save(t);
    }

    /** Réponse du talent : gardée dans la conversation, envoyée par e-mail à l'entreprise, copie au Pôle Entreprises. */
    @Transactional
    public StudentMessage reply(UUID threadId, String text) {
        CompanySpaceStudentThread t = ownThread(threadId);
        String body = required(text, 4000);
        if (!rateLimiter.tryAcquire("company-space-student-reply:" + t.getStudent().getId(), 30, Duration.ofDays(1))) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, MessageKey.TOO_MANY_REQUESTS);
        }
        Instant now = Instant.now();
        CompanySpaceStudentMessage m = new CompanySpaceStudentMessage();
        m.setId(UUID.randomUUID());
        m.setThread(t);
        m.setAuthor(CompanySpaceStudentMessage.Author.STUDENT);
        m.setBody(body);
        m.setCreatedAt(now);
        messageRepository.save(m);
        t.setLastMessageAt(now);
        t.setStudentReadAt(now);
        threadRepository.save(t);

        Student s = t.getStudent();
        String name = s.getFirstName() + " " + s.getLastName();
        notificationEmailService.sendCompanySpaceOfferMail(t.getReplyTo(), "Réponse de " + name + " (ITIC Paris)",
                new OfferMail(KICKER, "L'étudiant vous a répondu", t.getContactName(),
                        List.of(name + " a répondu à votre message envoyé depuis l'Espace entreprise d'ITIC Paris.",
                                "Pour lui écrire à nouveau, ouvrez son profil dans l'Espace entreprise, puis « Ce profil "
                                        + "m'intéresse » › « Contacter l'étudiant ». Le Pôle Entreprises reste à votre "
                                        + "disposition pour organiser un rendez-vous."),
                        List.of(), body, frontendUrl + "/entreprise", "Ouvrir l'Espace entreprise"));
        copyToStaff("Espace entreprise : " + name + " a répondu à " + t.getCompanyName(), "Réponse d'un étudiant", t, s,
                null, null, body, name + " a répondu à " + t.getCompanyName() + " (réponse envoyée à " + t.getReplyTo() + ").",
                List.of());
        return new StudentMessage(m.getId(), m.getAuthor().name(), null, body, now, null, List.of());
    }

    /** Suppression du compte du talent : ses conversations avec les entreprises partent avec lui. */
    @Transactional
    public void deleteFor(Student student) {
        messageRepository.deleteByStudentId(student.getId());
        threadRepository.deleteByStudentId(student.getId());
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    private static StudentMessage view(CompanySpaceStudentMessage m) {
        LocalDate today = LocalDate.now(PARIS);
        List<ProposedSlot> proposed = m.getMeetingSlots() == null || m.getMeetingSlots().isBlank() ? List.of()
                : m.getMeetingSlots().lines().map(s -> new ProposedSlot(slotLabel(s), isPast(s, today))).toList();
        return new StudentMessage(m.getId(), m.getAuthor().name(), m.getSubject(), m.getBody(), m.getCreatedAt(),
                proposed.isEmpty() ? null : m.getMeetingFormat(), proposed);
    }

    /** « 2027-01-06 10:00-12:00 » : le jour est-il passé ? Illisible : considéré comme encore valable. */
    public static boolean isPast(String stored, LocalDate today) {
        try {
            return LocalDate.parse(stored.split(" ", 2)[0]).isBefore(today);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private void copyToStaff(String subject, String heading, CompanySpaceStudentThread t, Student student,
                             CompanySpaceProgram program, String messageSubject, String body, String intro,
                             List<String> extra) {
        CompanySpaceSettings settings = settingsService.getOrCreate();
        if (settings.getNotificationEmail() == null || settings.getNotificationEmail().isBlank()) {
            return;
        }
        List<String> details = new ArrayList<>();
        details.add("Entreprise : " + t.getCompanyName() + (t.getContactName() != null ? " · " + t.getContactName() : "")
                + " · " + t.getReplyTo() + (t.getPhone() != null ? " · " + t.getPhone() : ""));
        details.add("Talent : " + student.getFirstName() + " " + student.getLastName()
                + (program != null ? " · " + program.fullName() : ""));
        if (messageSubject != null) {
            details.add("Objet : " + messageSubject);
        }
        details.addAll(extra);
        notificationEmailService.sendCompanySpaceOfferMail(settings.getNotificationEmail().trim(), subject,
                new OfferMail(KICKER, heading, null, List.of(intro), details, body, null, null));
    }

    private CompanySpaceStudentThread ownThread(UUID threadId) {
        UUID studentId = SecurityContextHelper.currentUserId();
        return threadRepository.findById(threadId).filter(t -> t.getStudent().getId().equals(studentId))
                .orElseThrow(CompanySpaceSettingsService::notFound);
    }

    private CompanySpaceProgram program(String slug) {
        if (slug == null || slug.isBlank()) {
            throw CompanySpaceSettingsService.notFound();
        }
        return programRepository.findBySlug(slug.trim()).filter(CompanySpaceProgram::isVisible)
                .orElseThrow(CompanySpaceSettingsService::notFound);
    }

    private Student candidate(CompanySpaceProgram program, UUID studentId) {
        return companySpaceService.visibleCandidate(program, studentId).orElseThrow(CompanySpaceSettingsService::notFound);
    }

    private static CompanySpaceRequest.MeetingFormat format(String value) {
        try {
            return CompanySpaceRequest.MeetingFormat.valueOf(value == null ? "" : value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw invalid();
        }
    }

    static String formatLabel(CompanySpaceRequest.MeetingFormat format) {
        return format == CompanySpaceRequest.MeetingFormat.VISIO ? "visio" : "en présentiel";
    }

    /** 1 à 3 créneaux valables, à partir d'aujourd'hui et dans l'année, fin après le début, sans doublon. */
    static List<String> slots(List<Slot> slots) {
        if (slots == null || slots.isEmpty() || slots.size() > MAX_SLOTS) {
            throw invalid();
        }
        LocalDate today = LocalDate.now(PARIS);
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (Slot s : slots) {
            if (s == null) {
                throw invalid();
            }
            try {
                LocalDate day = LocalDate.parse(s.date().trim());
                LocalTime from = LocalTime.parse(s.from().trim());
                LocalTime to = LocalTime.parse(s.to().trim());
                if (day.isBefore(today) || day.isAfter(today.plusYears(1)) || !to.isAfter(from)) {
                    throw invalid();
                }
                out.add(day + " " + from + "-" + to);
            } catch (DateTimeParseException | NullPointerException e) {
                throw invalid();
            }
        }
        return List.copyOf(out);
    }

    /** « 2027-01-06 10:00-12:00 » → « mer. 06/01/2027, 10:00 – 12:00 ». */
    public static String slotLabel(String stored) {
        try {
            String[] parts = stored.split(" ", 2);
            String[] hours = parts[1].split("-", 2);
            return LocalDate.parse(parts[0]).format(SLOT_DAY) + ", " + hours[0] + " – " + hours[1];
        } catch (RuntimeException e) {
            return stored;
        }
    }

    private static String required(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty() || v.length() > max) {
            throw invalid();
        }
        return v;
    }

    private static String optional(String value, int max) {
        String v = value == null ? "" : value.trim();
        if (v.length() > max) {
            throw invalid();
        }
        return v.isEmpty() ? null : v;
    }

    private static AppException invalid() {
        return new AppException(HttpStatus.BAD_REQUEST, MessageKey.COMPANY_SPACE_REQUEST_INVALID);
    }
}
