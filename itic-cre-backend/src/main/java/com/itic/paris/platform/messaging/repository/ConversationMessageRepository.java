package com.itic.paris.platform.messaging.repository;

import com.itic.paris.platform.messaging.model.ConversationMessage;
import com.itic.paris.platform.messaging.model.ConversationMessageKind;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ConversationMessageRepository extends JpaRepository<ConversationMessage, Long> {

    /**
     * Derniers messages d'un fil, du plus recent au plus ancien, par (date, identifiant) : ordre total, sans doublon ni
     * trou quand « Afficher les messages precedents » redemande avec un limit plus grand (Pageable : combien).
     */
    @Query("SELECT m FROM ConversationMessage m LEFT JOIN FETCH m.author "
            + "WHERE m.conversation.id = :conversationId ORDER BY m.createdAt DESC, m.id DESC")
    List<ConversationMessage> findLatest(@Param("conversationId") UUID conversationId, Pageable pageable);

    /** Tout le fil, dans l'ordre d'affichage (date, identifiant) (export RGPD). */
    @Query("SELECT m FROM ConversationMessage m LEFT JOIN FETCH m.author "
            + "WHERE m.conversation.id = :conversationId ORDER BY m.createdAt ASC, m.id ASC")
    List<ConversationMessage> findAllInOrder(@Param("conversationId") UUID conversationId);

    /**
     * Date du plus ancien message d'un cote posterieur au message afterId (le plus ancien non lu), null s'il n'y en a pas.
     * Sans les anciens retours repris (V66_2, date d'origine : ils ne doivent jamais avancer un avis) ni les retours
     * supprimes (aucun avis pour eux).
     */
    @Query("SELECT MIN(m.createdAt) FROM ConversationMessage m WHERE m.conversation.id = :conversationId "
            + "AND m.fromStudent = :fromStudent AND m.id > :afterId AND m.imported = false AND m.deletedAt IS NULL")
    java.time.Instant oldestFromSideAfter(@Param("conversationId") UUID conversationId,
                                          @Param("fromStudent") boolean fromStudent,
                                          @Param("afterId") long afterId);

    /** Messages d'un cote (etudiant ou equipe) posterieurs au message afterId : les non-lus de l'autre cote (sans les supprimes). */
    @Query("SELECT COUNT(m) FROM ConversationMessage m WHERE m.conversation.id = :conversationId "
            + "AND m.fromStudent = :fromStudent AND m.id > :afterId AND m.deletedAt IS NULL")
    long countFromSideAfter(@Param("conversationId") UUID conversationId,
                            @Param("fromStudent") boolean fromStudent,
                            @Param("afterId") long afterId);

    /**
     * Apercu de la liste : dernier message de chaque fil qui n'est pas un ancien retour repris (V66_2), par fil :
     * [conversationId, id]. Un fil qui n'a que des retours repris est absent.
     */
    @Query("SELECT m.conversation.id, MAX(m.id) FROM ConversationMessage m "
            + "WHERE m.conversation.id IN :conversationIds AND m.imported = false GROUP BY m.conversation.id")
    List<Object[]> findLastNotImportedIds(@Param("conversationIds") Collection<UUID> conversationIds);

    /**
     * « Lu jusqu'au message affiche X » : plus grand identifiant des messages affiches jusqu'a X compris, dans l'ordre
     * (date, identifiant). Un ancien retour repris (date ancienne, identifiant recent) affiche avant X est donc lu aussi.
     */
    @Query("SELECT MAX(m.id) FROM ConversationMessage m WHERE m.conversation.id = :conversationId "
            + "AND (m.createdAt < :createdAt OR (m.createdAt = :createdAt AND m.id <= :id))")
    Long maxIdDisplayedUpTo(@Param("conversationId") UUID conversationId,
                            @Param("createdAt") java.time.Instant createdAt,
                            @Param("id") long id);

    /** Morceaux d'un ancien retour repris (V66_2), dans l'ordre. */
    List<ConversationMessage> findAllByCvCommentIdOrderByIdAsc(UUID cvCommentId);

    /** Retours sur le CV ecrits par cet auteur (suppression d'un compte de l'equipe : desactive au lieu de supprime). */
    boolean existsByAuthorIdAndKind(UUID authorId, ConversationMessageKind kind);

    /** Apercu de la liste : les derniers messages des fils affiches. */
    @Query("SELECT m FROM ConversationMessage m LEFT JOIN FETCH m.author WHERE m.id IN :ids")
    List<ConversationMessage> findAllWithAuthorByIdIn(@Param("ids") Collection<Long> ids);

    /**
     * Messages de l'etudiant non lus par userId, par fil : [conversationId, nombre]. Les fils sans non-lu sont absents.
     */
    @Query("SELECT m.conversation.id, COUNT(m) FROM ConversationMessage m "
            + "WHERE m.conversation.id IN :conversationIds AND m.fromStudent = true "
            + "AND m.id > COALESCE((SELECT r.lastReadMessageId FROM ConversationRead r "
            + "    WHERE r.id.conversationId = m.conversation.id AND r.id.userId = :userId), 0) "
            + "GROUP BY m.conversation.id")
    List<Object[]> countUnreadFromStudent(@Param("conversationIds") Collection<UUID> conversationIds,
                                          @Param("userId") UUID userId);

    @Modifying
    @Query("DELETE FROM ConversationMessage m WHERE m.conversation.id = :conversationId")
    void deleteByConversationId(@Param("conversationId") UUID conversationId);
}
