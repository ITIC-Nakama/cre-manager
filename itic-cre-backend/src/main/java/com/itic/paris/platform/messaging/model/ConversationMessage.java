package com.itic.paris.platform.messaging.model;

import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

/**
 * Message d'un fil. Affichage dans l'ordre (date, identifiant) : un message ecrit dans l'application a toujours une
 * date et un identifiant plus grands que les precedents ; seuls les messages repris (demandes d'aide V64, anciens
 * retours sur le CV V66_2) gardent leur date d'origine avec un identifiant recent. Les non-lus restent comptes par
 * identifiant (« lu jusqu'au message n ») : lire le fil jusqu'a un message affiche marque lu tout ce qui est affiche
 * avant lui (voir ConversationService.markRead).
 */
@Getter
@Setter
@Entity
@Table(name = "conversation_messages")
public class ConversationMessage {

    /** Longueur maximale d'un message (la fenetre « Envoyer un message » acceptait deja 4000 caracteres). */
    public static final int MAX_LENGTH = 4000;

    /**
     * Taille maximale d'un message en octets UTF-8 : la base de production est en SQL_ASCII, ou {@code varchar(4000)}
     * compte des octets (une lettre accentuee en prend 2, un emoji 4). Au-dela, l'insertion echouerait.
     */
    public static final int MAX_BYTES = 4000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "conversation_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Conversation conversation;

    /**
     * Auteur ; null si son compte a ete supprime : le message reste, signe « Compte supprimé ».
     * (Cle etrangere ON DELETE SET NULL, voir V51.)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User author;

    /** Ecrit par l'etudiant (sinon par l'equipe) : garde meme si l'auteur disparait. */
    @Column(name = "from_student", nullable = false)
    private boolean fromStudent;

    @Column(nullable = false, length = MAX_LENGTH)
    private String body;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /**
     * Type du message (V66.1) : MESSAGE ou CV_FEEDBACK (« Retour sur ton CV »). Defaut en base : MESSAGE, pour les
     * insertions directes qui ne le precisent pas (reprise V64).
     */
    @Enumerated(EnumType.STRING)
    @ColumnDefault("'MESSAGE'")
    @Column(nullable = false, length = 32)
    private ConversationMessageKind kind = ConversationMessageKind.MESSAGE;

    /** Retour sur le CV : cle de la section visee (assistant de CV), null pour le CV entier. */
    @Column(name = "cv_section", length = 64)
    private String cvSection;

    /**
     * Message repris d'un ancien retour sur le CV (reprise V66_2). Il ne remplace jamais le dernier vrai message dans
     * l'apercu de la liste des fils de l'equipe : une question de l'etudiant restee sans reponse y reste visible.
     */
    @ColumnDefault("false")
    @Column(nullable = false)
    private boolean imported;

    /** Message repris (V66_2) : ancien retour d'origine ; ses morceaux se suppriment ensemble. null sinon. */
    @Column(name = "cv_comment_id")
    private UUID cvCommentId;

    /**
     * Retour sur le CV supprime (par son auteur ou un admin) : le message reste dans le fil, texte efface. null : pas
     * supprime.
     */
    @Column(name = "deleted_at")
    private Instant deletedAt;

    /** Supprime par son auteur (« Retour supprimé par le conseiller ») ; false : par un admin (« … par l'équipe ITIC »). */
    @Column(name = "deleted_by_author")
    private Boolean deletedByAuthor;

    public boolean isDeleted() {
        return deletedAt != null;
    }
}
