package com.itic.paris.platform.cv.model;

import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.*;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

/**
 * Ancien retour du conseiller sur un CV. Depuis V66.1, les retours passent par la messagerie (message de type
 * CV_FEEDBACK) : cette table n'est plus alimentee, elle est gardee pour l'historique. Chaque ligne a ete reprise dans
 * la messagerie par la migration V66_2 (transferredAt, transferredMessageId).
 */
@Data
@Entity
@Table(name = "cv_commentaires")
public class CVCommentaire {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cv_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private CV cv;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "advisor_id")
    private User advisor;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String contenu;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    /** Reprise dans la messagerie (V66_2) : date de la reprise, null tant que le retour n'a pas ete repris. */
    @Column(name = "transferred_at")
    private Instant transferredAt;

    /** Premier message cree par la reprise (un long retour peut donner plusieurs messages). */
    @Column(name = "transferred_message_id")
    private Long transferredMessageId;
}
