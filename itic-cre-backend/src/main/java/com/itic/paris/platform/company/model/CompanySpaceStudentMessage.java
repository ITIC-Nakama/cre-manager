package com.itic.paris.platform.company.model;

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

/** Lot 15.8 : un message d'une conversation entreprise ↔ étudiant (texte seul, sans pièce jointe). */
@Getter
@Setter
@Entity
@Table(name = "company_space_student_messages")
public class CompanySpaceStudentMessage {

    public enum Author { COMPANY, STUDENT }

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "thread_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private CompanySpaceStudentThread thread;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Author author;

    /** Objet (messages de l'entreprise seulement). */
    @Column(length = 200)
    private String subject;

    @Column(nullable = false, length = 4000)
    private String body;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
