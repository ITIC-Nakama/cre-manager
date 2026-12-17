package com.itic.paris.platform.cv.model;

import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.*;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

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

    /** Lot 15.9 : message « correction CV » du fil de l'étudiant (même contenu, affiché dans Messages et Correction CV). */
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "message_id")
    private Long messageId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
