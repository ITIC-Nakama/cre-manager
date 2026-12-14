package com.itic.paris.platform.company.model;

import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
import java.util.UUID;

/**
 * Lot 15.2 : fiche d'une entreprise de l'Espace entreprise. Une seule par adresse e-mail (en minuscules) : un nouveau
 * formulaire avec la même adresse met la fiche à jour au lieu d'en créer une autre.
 */
@Getter
@Setter
@Entity
@Table(name = "company_space_companies")
public class CompanySpaceCompany {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 254, unique = true)
    private String email;

    @Column(name = "company_name", nullable = false, length = 600)
    private String companyName;

    @Column(name = "contact_name", nullable = false, length = 600)
    private String contactName;

    @Column(length = 30)
    private String phone;

    /** Données publiques de l'API « Recherche d'entreprises », ou saisie manuelle (facultatives). */
    @Column(length = 14)
    private String siret;

    @Column(length = 240)
    private String headcount;

    @Column(name = "naf_code", length = 10)
    private String nafCode;

    /** Conventions collectives (IDCC), séparées par des virgules. */
    @Column(length = 60)
    private String idcc;

    /** Case « usage des CV réservé au recrutement d'étudiants d'ITIC Paris » cochée (dernier envoi). */
    @Column(name = "terms_accepted_at", nullable = false)
    private Instant termsAcceptedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "last_visit_at")
    private Instant lastVisitAt;

    /** Lot 15.4 : première demande accordée (automatiquement ou par ITIC). Null : jamais accordée. */
    @Column(name = "approved_at")
    private Instant approvedAt;

    /** Lot 15.4 : bloquée par l'équipe, plus aucune demande d'accès possible tant qu'elle n'est pas débloquée. */
    @Column(name = "blocked_at")
    private Instant blockedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "blocked_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User blockedBy;

    public boolean isBlocked() {
        return blockedAt != null;
    }
}
