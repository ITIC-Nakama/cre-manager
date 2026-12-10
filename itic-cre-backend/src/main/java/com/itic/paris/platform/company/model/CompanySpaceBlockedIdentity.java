package com.itic.paris.platform.company.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Lot 15.4 (corrections) : trace minimale d'une entreprise bloquée puis supprimée, pour que le blocage dure. Seulement
 * le SIRET (donnée publique) et l'empreinte SHA-256 de l'adresse e-mail en minuscules : ni nom, ni contact, ni adresse.
 */
@Getter
@Setter
@Entity
@Table(name = "company_space_blocked_identities")
public class CompanySpaceBlockedIdentity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(length = 14)
    private String siret;

    @Column(name = "email_sha256", nullable = false, length = 64)
    private String emailSha256;

    @Column(name = "blocked_at", nullable = false)
    private Instant blockedAt;

    @Column(name = "deleted_at", nullable = false)
    private Instant deletedAt;
}
