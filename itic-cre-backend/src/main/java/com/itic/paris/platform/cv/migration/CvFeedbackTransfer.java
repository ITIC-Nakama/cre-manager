package com.itic.paris.platform.cv.migration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;

import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.text.BreakIterator;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * V66_2 : chaque ancien retour du conseiller sur un CV (table {@code cv_commentaires}) devient un message de l'équipe
 * dans le fil de l'étudiant, de type CV_FEEDBACK (étiquette « Retour sur ton CV »), sans section (le lien mène au CV
 * entier), marqué {@code imported}. Auteur gardé ; auteur supprimé (advisor_id null) : le message est sans auteur, et
 * l'écran le signe « Équipe ITIC ». Le fil est créé s'il n'existe pas.
 * <ul>
 *   <li><b>Date</b> : le message est daté de la reprise (le fil est trié par ordre d'arrivée : un retour d'octobre
 *       daté d'octobre s'afficherait après des messages de novembre) ; sa date d'origine est en tête du texte :
 *       « Retour sur ton CV du JJ/MM/AAAA : » (heure de Paris). La date du dernier message d'un fil existant ne
 *       bouge pas (l'ordre de la liste des fils de l'équipe reste celui d'avant la reprise) ; un fil créé par la
 *       reprise prend la date d'origine du retour le plus récent.</li>
 *   <li><b>Lu</b> : l'étudiant avait déjà ces retours sur sa page CV. S'il avait lu tout ce que l'équipe lui avait
 *       écrit, les messages repris comptent comme lus (sa lecture avance jusqu'au dernier, jamais en arrière) : pas de
 *       « N non lus » chez tous les étudiants le jour du déploiement. S'il lui restait des messages non lus, sa lecture
 *       ne bouge pas (avancer marquerait aussi ces vrais messages comme lus) : les retours repris s'ajoutent à ses
 *       non-lus.</li>
 *   <li><b>Longueur</b> : un message tient en 3 900 octets UTF-8 au plus (la base de production est en SQL_ASCII,
 *       où {@code varchar(4000)} compte des octets). Un retour plus long est découpé en plusieurs messages numérotés
 *       « (1/2) », « (2/2) », sans jamais couper un caractère (ni un emoji composé) en deux, de préférence sur un
 *       espace ou un retour à la ligne.</li>
 *   <li><b>Aucun e-mail</b> : les messages repris sont marqués comme déjà traités pour l'avis à l'étudiant
 *       ({@code student_notified_message_id}), sauf si un message de l'équipe attendait déjà son avis : l'avis prévu
 *       part alors à l'heure prévue (le délai compte depuis ce vrai message, les repris étant datés de la reprise) et
 *       couvre la série. Un nouveau message de l'équipe après la reprise donne un avis, une fois, après le délai
 *       normal.</li>
 *   <li><b>Idempotent</b> : seuls les retours jamais repris ({@code transferred_at} null) le sont ; rejouée, la reprise
 *       ne fait rien. Rien n'est supprimé.</li>
 *   <li>Étudiant anonymisé (RGPD) : son retour n'est pas repris (aucun fil n'est recréé pour lui).</li>
 * </ul>
 * En JDBC simple (PostgreSQL en prod, H2 dans les tests) : appelée par la migration Java {@code V66_2}, sur le modèle
 * de la reprise des demandes d'aide (V64).
 */
public final class CvFeedbackTransfer {

    private static final Logger log = LoggerFactory.getLogger(CvFeedbackTransfer.class);

    /** Type des messages créés (ConversationMessageKind.CV_FEEDBACK). */
    public static final String KIND = "CV_FEEDBACK";
    /** Taille maximale d'un message repris, en octets UTF-8 (colonne varchar(4000) comptée en octets en SQL_ASCII). */
    public static final int MAX_BYTES = 3900;
    /** Place gardée pour la numérotation « (12/12) » d'un retour découpé. */
    private static final int NUMBERING_RESERVE = 16;
    /** Une coupe sur un espace n'est retenue que si elle ne raccourcit pas le message de plus de 400 octets. */
    private static final int WORD_BREAK_WINDOW = 400;
    /** En-tête d'un retour repris : « Retour sur ton CV du 26/10/2026 : ». */
    public static final String MENTION = "Retour sur ton CV";
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(ZoneId.of("Europe/Paris"));

    /** Résultat de la reprise : retours repris, messages créés, retours laissés de côté (étudiant anonymisé). */
    public record Result(int comments, int messages, int skipped) {
    }

    private CvFeedbackTransfer() {
    }

    /** Reprend les retours jamais repris, du plus ancien au plus récent. */
    public static Result run(JdbcTemplate jdbc) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT c.id, c.advisor_id, c.contenu, c.created_at, cv.student_id, u.email AS student_email "
                        + "FROM cv_commentaires c "
                        + "JOIN cvs cv ON cv.id = c.cv_id "
                        + "JOIN users u ON u.id = cv.student_id "
                        + "WHERE c.transferred_at IS NULL ORDER BY c.created_at, c.id");
        Timestamp now = Timestamp.from(Instant.now());
        Set<UUID> createdConversations = new HashSet<>();
        int comments = 0;
        int messages = 0;
        int skipped = 0;
        for (Map<String, Object> row : rows) {
            if (anonymized((String) row.get("student_email"))) {
                skipped++;
                continue;
            }
            UUID commentId = (UUID) row.get("id");
            UUID studentId = (UUID) row.get("student_id");
            UUID advisorId = (UUID) row.get("advisor_id");
            Timestamp createdAt = toTimestamp(row.get("created_at"), now);
            List<String> parts = split(body(createdAt, (String) row.get("contenu")));

            Long firstMessageId = null;
            if (!parts.isEmpty()) {
                UUID conversationId = conversationOf(jdbc, studentId, createdAt, createdConversations);
                Pending before = pending(jdbc, conversationId, studentId);
                long lastId = 0;
                for (String part : parts) {
                    long id = insertMessage(jdbc, conversationId, advisorId, part, now);
                    if (firstMessageId == null) {
                        firstMessageId = id;
                    }
                    lastId = Math.max(lastId, id);
                    messages++;
                }
                updateConversation(jdbc, conversationId, studentId, before, lastId, now,
                        createdConversations.contains(conversationId) ? createdAt : null);
            }

            comments += jdbc.update("UPDATE cv_commentaires SET transferred_at = ?, transferred_message_id = ? "
                    + "WHERE id = ? AND transferred_at IS NULL", now, firstMessageId, commentId);
        }
        log.info("Reprise des retours CV dans la messagerie : {} retour(s) repris, {} message(s) créé(s), "
                + "{} retour(s) d'étudiants anonymisés laissé(s) de côté", comments, messages, skipped);
        return new Result(comments, messages, skipped);
    }

    /**
     * Texte du message repris : « Retour sur ton CV du JJ/MM/AAAA : » (date d'origine, heure de Paris), puis le retour.
     * Retour vide : null (aucun message).
     */
    static String body(Timestamp createdAt, String contenu) {
        String text = contenu == null ? "" : contenu.strip();
        if (text.isEmpty()) {
            return null;
        }
        return MENTION + " du " + DATE.format(createdAt.toInstant()) + " :\n" + text;
    }

    /**
     * Découpe un retour en messages d'au plus {@link #MAX_BYTES} octets UTF-8. Fins de ligne unifiées, espaces de début
     * et de fin retirés ; vide : aucun message. Plusieurs morceaux : chacun se termine par « (i/n) ».
     */
    public static List<String> split(String raw) {
        String text = raw == null ? "" : raw.replace("\r\n", "\n").replace('\r', '\n').strip();
        if (text.isEmpty()) {
            return List.of();
        }
        if (utf8Length(text) <= MAX_BYTES) {
            return List.of(text);
        }
        List<String> chunks = chunks(text, MAX_BYTES - NUMBERING_RESERVE);
        List<String> parts = new ArrayList<>(chunks.size());
        for (int i = 0; i < chunks.size(); i++) {
            parts.add(chunks.get(i) + "\n\n(" + (i + 1) + "/" + chunks.size() + ")");
        }
        return parts;
    }

    /**
     * Morceaux d'au plus {@code limit} octets, coupés entre deux caractères visibles (graphèmes : un emoji composé ou
     * une lettre et son accent restent ensemble), de préférence juste après un espace ou un retour à la ligne.
     */
    static List<String> chunks(String text, int limit) {
        List<String> chunks = new ArrayList<>();
        int start = 0;
        int bytes = 0;
        int lastSpaceEnd = -1;
        for (int[] unit : units(text, limit)) {
            int prev = unit[0];
            int end = unit[1];
            String grapheme = text.substring(prev, end);
            int size = utf8Length(grapheme);
            if (bytes + size > limit && prev > start) {
                int cut = lastSpaceEnd > start && utf8Length(text.substring(lastSpaceEnd, prev)) <= WORD_BREAK_WINDOW
                        ? lastSpaceEnd : prev;
                addChunk(chunks, text.substring(start, cut));
                start = cut;
                bytes = utf8Length(text.substring(start, prev));
                lastSpaceEnd = -1;
            }
            bytes += size;
            if (grapheme.isBlank()) {
                lastSpaceEnd = end;
            }
        }
        addChunk(chunks, text.substring(start));
        return chunks;
    }

    /**
     * Unités de coupe [début, fin[ : les graphèmes ; un graphème plus gros que la limite à lui seul (une lettre suivie
     * de centaines d'accents combinants, par exemple) est coupé entre ses points de code, jamais au milieu d'un octet :
     * sinon le morceau dépasserait la limite, l'insertion échouerait et la migration bloquerait le démarrage.
     */
    private static List<int[]> units(String text, int limit) {
        List<int[]> units = new ArrayList<>();
        BreakIterator graphemes = BreakIterator.getCharacterInstance(Locale.ROOT);
        graphemes.setText(text);
        int prev = graphemes.first();
        for (int end = graphemes.next(); end != BreakIterator.DONE; prev = end, end = graphemes.next()) {
            if (utf8Length(text.substring(prev, end)) <= limit) {
                units.add(new int[]{prev, end});
                continue;
            }
            for (int i = prev; i < end; ) {
                int next = i + Character.charCount(text.codePointAt(i));
                units.add(new int[]{i, next});
                i = next;
            }
        }
        return units;
    }

    private static void addChunk(List<String> chunks, String chunk) {
        String stripped = chunk.strip();
        if (!stripped.isEmpty()) {
            chunks.add(stripped);
        }
    }

    public static int utf8Length(String s) {
        return s.getBytes(StandardCharsets.UTF_8).length;
    }

    private static long insertMessage(JdbcTemplate jdbc, UUID conversationId, UUID advisorId, String body, Timestamp createdAt) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO conversation_messages (conversation_id, author_id, from_student, body, created_at, kind, imported) "
                            + "VALUES (?, ?, false, ?, ?, ?, true)", new String[]{"id"});
            ps.setObject(1, conversationId);
            ps.setObject(2, advisorId);
            ps.setString(3, body);
            ps.setTimestamp(4, createdAt);
            ps.setString(5, KIND);
            return ps;
        }, key);
        return key.getKey().longValue();
    }

    /** État du fil avant l'ajout des messages repris : dernier message de l'équipe, avis, lecture de l'étudiant. */
    private record Pending(long lastStaff, long notified, long studentRead) {
        /** L'étudiant avait lu tout ce que l'équipe lui avait écrit. */
        boolean allRead() {
            return studentRead >= lastStaff;
        }

        /** Un message de l'équipe attendait encore son avis (ni signalé, ni lu, ni traité). */
        boolean noticePending() {
            return lastStaff > notified;
        }
    }

    private static Pending pending(JdbcTemplate jdbc, UUID conversationId, UUID studentId) {
        Map<String, Object> c = jdbc.queryForMap(
                "SELECT last_staff_message_id, student_notified_message_id FROM conversations WHERE id = ?", conversationId);
        List<Long> read = jdbc.queryForList("SELECT last_read_message_id FROM conversation_reads "
                + "WHERE conversation_id = ? AND user_id = ?", Long.class, conversationId, studentId);
        return new Pending(longOf(c.get("last_staff_message_id")), longOf(c.get("student_notified_message_id")),
                read.isEmpty() || read.get(0) == null ? 0 : read.get(0));
    }

    /**
     * Après l'ajout des messages repris (dernier : lastMessageId).
     * <ul>
     *   <li>tout était lu : la lecture de l'étudiant avance jusqu'au dernier repris (jamais en arrière) et la série est
     *       traitée sans e-mail (comme un fil lu) ;</li>
     *   <li>des messages restaient non lus, sans avis en attente (avis déjà parti, ou étudiant injoignable à l'époque) :
     *       les repris rejoignent la série déjà traitée, pas de nouvel avis pour eux ;</li>
     *   <li>un avis était en attente : rien ne change, il part à l'heure prévue et couvre la série.</li>
     * </ul>
     * Date du dernier message : seulement pour un fil créé par la reprise (lastMessageAt non null).
     */
    private static void updateConversation(JdbcTemplate jdbc, UUID conversationId, UUID studentId, Pending before,
                                           long lastMessageId, Timestamp now, Timestamp lastMessageAt) {
        long newLastStaff = Math.max(before.lastStaff(), lastMessageId);
        jdbc.update("UPDATE conversations SET last_staff_message_id = ? WHERE id = ?", newLastStaff, conversationId);
        if (lastMessageAt != null) {
            jdbc.update("UPDATE conversations SET last_message_at = ? WHERE id = ? AND last_message_at < ?",
                    lastMessageAt, conversationId, lastMessageAt);
        }
        if (before.allRead()) {
            markRead(jdbc, conversationId, studentId, newLastStaff, now);
            jdbc.update("UPDATE conversations SET student_notified_message_id = ?, student_notified_at = NULL WHERE id = ?",
                    newLastStaff, conversationId);
        } else if (!before.noticePending()) {
            jdbc.update("UPDATE conversations SET student_notified_message_id = ? WHERE id = ?", newLastStaff, conversationId);
        }
    }

    /** Lecture de l'étudiant avancée jusqu'à upTo (jamais reculée). */
    private static void markRead(JdbcTemplate jdbc, UUID conversationId, UUID studentId, long upTo, Timestamp now) {
        int updated = jdbc.update("UPDATE conversation_reads SET last_read_message_id = ?, read_at = ? "
                + "WHERE conversation_id = ? AND user_id = ? AND last_read_message_id < ?", upTo, now, conversationId, studentId, upTo);
        if (updated == 0 && jdbc.queryForObject("SELECT count(*) FROM conversation_reads WHERE conversation_id = ? AND user_id = ?",
                Long.class, conversationId, studentId) == 0) {
            jdbc.update("INSERT INTO conversation_reads (conversation_id, user_id, last_read_message_id, read_at) VALUES (?, ?, ?, ?)",
                    conversationId, studentId, upTo, now);
        }
    }

    private static long longOf(Object value) {
        return value == null ? 0 : ((Number) value).longValue();
    }

    /**
     * Fil de l'étudiant (un par étudiant, partagé par l'équipe) ; s'il n'existe pas, il est créé à la date d'origine du
     * retour et noté dans created (sa date de dernier message suivra les retours repris).
     */
    private static UUID conversationOf(JdbcTemplate jdbc, UUID studentId, Timestamp createdAt, Set<UUID> created) {
        List<UUID> existing = jdbc.queryForList("SELECT id FROM conversations WHERE student_id = ?", UUID.class, studentId);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO conversations (id, student_id, created_at, last_message_at) VALUES (?, ?, ?, ?)",
                id, studentId, createdAt, createdAt);
        created.add(id);
        return id;
    }

    /** Même règle que User.isAnonymized : compte anonymisé par le RGPD. */
    private static boolean anonymized(String email) {
        if (email == null) {
            return false;
        }
        String e = email.toLowerCase(Locale.ROOT);
        return e.endsWith("@rgpd.deleted") || e.startsWith("deleted_");
    }

    private static Timestamp toTimestamp(Object value, Timestamp fallback) {
        if (value instanceof Timestamp t) return t;
        if (value instanceof java.time.OffsetDateTime o) return Timestamp.from(o.toInstant());
        if (value instanceof Instant i) return Timestamp.from(i);
        return fallback;
    }
}
