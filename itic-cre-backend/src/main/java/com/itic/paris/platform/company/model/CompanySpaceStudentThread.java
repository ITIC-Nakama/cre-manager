package com.itic.paris.platform.company.model;

import com.itic.paris.platform.auth.model.Student;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
 * Lot 15.8 (corrections du 16/12, point 6) : conversation « [Entreprise] » dans les Messages de l'étudiant, ouverte par
 * une entreprise qui a un accès (« Ce profil m'intéresse » › « Contacter l'étudiant »). Une conversation par entreprise
 * et par étudiant. L'entreprise n'a pas de compte : ses messages arrivent par l'Espace entreprise, les réponses de
 * l'étudiant lui partent par e-mail (adresse « Répondre à »), avec une copie au Pôle Entreprises.
 */
@Getter
@Setter
@Entity
@Table(name = "company_space_student_threads")
public class CompanySpaceStudentThread {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private CompanySpaceCompany company;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Student student;

    /** Nom de l'entreprise au moment du premier message (titre de la conversation). */
    @Column(name = "company_name", nullable = false, length = 150)
    private String companyName;

    @Column(name = "contact_name", length = 150)
    private String contactName;

    /** Adresse où partent les réponses de l'étudiant (la dernière donnée par l'entreprise). */
    @Column(name = "reply_to", nullable = false, length = 254)
    private String replyTo;

    /** Lot 20 : téléphone laissé par l'entreprise (facultatif, le dernier donné), montré au talent. */
    @Column(length = 30)
    private String phone;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "last_message_at", nullable = false)
    private Instant lastMessageAt;

    /** Dernière lecture par l'étudiant (null : jamais ouverte). */
    @Column(name = "student_read_at")
    private Instant studentReadAt;
}
