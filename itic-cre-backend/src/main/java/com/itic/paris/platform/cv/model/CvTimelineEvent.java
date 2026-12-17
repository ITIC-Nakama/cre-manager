package com.itic.paris.platform.cv.model;

import com.itic.paris.platform.auth.model.Student;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

/**
 * Lot 15.9 : ligne discrète du fil « Correction CV » (« CV version 2 déposé », « Statut : En relecture »,
 * « CV validé · +30 XP »). Jamais un message : elle ne compte pas dans les non-lus.
 */
@Getter
@Setter
@Entity
@Table(name = "cv_timeline_events")
public class CvTimelineEvent {

    public enum Kind { UPLOADED, STATUS }

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Student student;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Kind kind;

    @Column(nullable = false, length = 200)
    private String label;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
