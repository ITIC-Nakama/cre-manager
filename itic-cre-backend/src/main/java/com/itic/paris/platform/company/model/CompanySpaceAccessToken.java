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

/** Lot 15.2 : lien d'accès (« lien magique ») d'une entreprise. Seul le hachage SHA-256 du jeton est gardé. */
@Getter
@Setter
@Entity
@Table(name = "company_space_access_tokens")
public class CompanySpaceAccessToken {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private CompanySpaceCompany company;

    @Column(name = "token_hash", nullable = false, length = 64, unique = true)
    private String tokenHash;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "revoked_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User revokedBy;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    /**
     * Coordonnées saisies dans le formulaire pour une entreprise déjà connue (JSON). Elles ne remplacent celles de la fiche
     * qu'à l'ouverture du lien, quand l'e-mail est prouvé : un inconnu ne peut pas réécrire la fiche d'une autre entreprise.
     */
    @Column(name = "pending_details", length = 4000)
    private String pendingDetails;

    /**
     * Lot 15.4 : demande en attente de validation par ITIC (réglage « après validation »). Le jeton haché n'a jamais été
     * envoyé : à la validation, un nouveau jeton remplace le hachage et part par e-mail.
     */
    @Column(name = "awaiting_approval", nullable = false)
    private boolean awaitingApproval;

    public boolean isUsable(Instant now) {
        return !awaitingApproval && revokedAt == null && expiresAt.isAfter(now)
                && (company == null || !company.isBlocked());
    }
}
