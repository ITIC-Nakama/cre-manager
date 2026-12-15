package com.itic.paris.platform.company.model;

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
import java.time.LocalDate;
import java.util.UUID;

/** Lot 15.7 : inscription d'une entreprise au Forum alternance (une par adresse e-mail et par date de forum). */
@Getter
@Setter
@Entity
@Table(name = "company_space_forum_registrations")
public class CompanySpaceForumRegistration {

    @Id
    private UUID id;

    /** Date du forum au moment de l'inscription : une nouvelle édition repart de zéro. */
    @Column(name = "forum_date", nullable = false)
    private LocalDate forumDate;

    @Column(nullable = false, length = 150)
    private String company;

    @Column(name = "contact_name", nullable = false, length = 150)
    private String contactName;

    @Column(name = "job_title", length = 150)
    private String jobTitle;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(length = 30)
    private String phone;

    /** Nombre de personnes attendues sur le stand (1 par défaut). */
    @Column(nullable = false)
    private int attendees = 1;

    /** Secteurs ou métiers recherchés (texte libre court). */
    @Column(length = 500)
    private String sectors;

    @Column(length = 2000)
    private String message;

    /** Fiche de l'entreprise quand l'inscription vient d'un navigateur qui a un accès valable (sinon null). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "company_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceCompany companyAccount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
