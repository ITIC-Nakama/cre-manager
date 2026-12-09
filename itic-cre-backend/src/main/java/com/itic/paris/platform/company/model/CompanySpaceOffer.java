package com.itic.paris.platform.company.model;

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
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Lot 15.2 : offre déposée par une entreprise (« J'ai un poste à pourvoir »). Toujours créée en attente : rien n'est
 * publié ni envoyé à un étudiant avant la validation par l'équipe (file « Offres à valider » : lot 15.3).
 */
@Getter
@Setter
@Entity
@Table(name = "company_space_offers")
public class CompanySpaceOffer {

    public enum Status { PENDING, APPROVED, REFUSED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private CompanySpaceCompany company;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceProgram program;

    @Column(nullable = false, length = 600)
    private String title;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(nullable = false, length = 600)
    private String location;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /**
     * Première ouverture du lien d'accès envoyé à l'adresse du formulaire : l'e-mail est prouvé. Avant, l'offre n'est
     * ni comptée, ni signalée à l'équipe, ni proposée à la validation (n'importe qui peut saisir n'importe quelle adresse).
     */
    @Column(name = "confirmed_at")
    private Instant confirmedAt;
}
