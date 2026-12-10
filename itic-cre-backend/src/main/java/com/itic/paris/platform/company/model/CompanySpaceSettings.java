package com.itic.paris.platform.company.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** Textes et accès de l'Espace entreprise : une seule ligne (id = 1), modifiable dans le back-office. */
@Getter
@Setter
@Entity
@Table(name = "company_space_settings")
public class CompanySpaceSettings {

    public static final int SINGLETON_ID = 1;
    public static final String DEFAULT_COLOR_BTS = "#06b6d4";
    public static final String DEFAULT_COLOR_BACHELOR = "#3b82f6";
    public static final String DEFAULT_COLOR_MASTERE = "#8b5cf6";
    public static final int DEFAULT_ACCESS_LINK_DAYS = 30;
    public static final int DEFAULT_OFFER_DAILY_CAP = 3;

    @Id
    private Integer id = SINGLETON_ID;

    @Column(name = "home_title", nullable = false, length = 150)
    private String homeTitle;

    @Column(name = "home_intro", length = 2000)
    private String homeIntro;

    @Column(name = "contact_title", nullable = false, length = 150)
    private String contactTitle;

    @Column(name = "contact_text", length = 2000)
    private String contactText;

    @Column(length = 300)
    private String address;

    @Column(length = 40)
    private String phone;

    /** « {formation} » est remplacé par le nom de la formation. */
    @Column(name = "promotion_intro", nullable = false, length = 500)
    private String promotionIntro;

    @Column(name = "warning_text", length = 500)
    private String warningText;

    /** Adresse prévenue à chaque demande d'entreprise (vide : badge du back-office seulement). */
    @Column(name = "notification_email", length = 254)
    private String notificationEmail;

    /** Accès par lien privé : sans la clé dans l'adresse, l'Espace entreprise répond « introuvable ». */
    @Column(name = "private_access", nullable = false)
    private boolean privateAccess;

    @Column(name = "access_key", nullable = false, length = 64)
    private String accessKey;

    /** Annuaire prérempli une fois : supprimer des formations ne les fait pas revenir au redémarrage. */
    @Column(name = "programs_initialized", nullable = false)
    private boolean programsInitialized;

    /** Codes ROME et mots-clés préremplis une fois (V57) : une valeur effacée par l'équipe ne revient pas. */
    @Column(name = "matching_initialized", nullable = false)
    private boolean matchingInitialized;

    /** Pages du site pédagogique préremplies une fois (V59). */
    @Column(name = "pedagogy_initialized", nullable = false)
    private boolean pedagogyInitialized;

    /** Offres existantes rattachées une fois à leurs formations (V61, lot 9), sans alerte. */
    @Column(name = "offers_linked_initialized", nullable = false)
    private boolean offersLinkedInitialized;

    /** Lot 15.1 : formation sans aucun CV visible retirée de l'annuaire, en continu (elle revient dès qu'un CV apparaît). */
    @Column(name = "hide_empty_programs", nullable = false)
    private boolean hideEmptyPrograms = true;

    /** Lot 15.1 : couleur de chaque niveau dans l'annuaire (#rrggbb). */
    @Column(name = "level_color_bts", nullable = false, length = 7)
    private String levelColorBts = DEFAULT_COLOR_BTS;

    @Column(name = "level_color_bachelor", nullable = false, length = 7)
    private String levelColorBachelor = DEFAULT_COLOR_BACHELOR;

    @Column(name = "level_color_mastere", nullable = false, length = 7)
    private String levelColorMastere = DEFAULT_COLOR_MASTERE;

    /** Lot 15.2 : durée de validité (jours) du lien d'accès envoyé par e-mail aux entreprises. */
    @Column(name = "access_link_days", nullable = false)
    private int accessLinkDays = DEFAULT_ACCESS_LINK_DAYS;

    // ─── Lot 15.3 : validation des offres déposées par les entreprises ────────────────

    /** Rôles qui valident (ADVISOR, ADMIN, séparés par des virgules). Rien de choisi nulle part : toute l'équipe valide. */
    @Column(name = "offer_validator_roles", length = 40)
    private String offerValidatorRoles;

    /** Fonctions (champ « Fonction » des conseillers) qui valident, une par ligne, casse ignorée. */
    @Column(name = "offer_validator_job_titles", columnDefinition = "TEXT")
    private String offerValidatorJobTitles;

    /** Offres au plus par entreprise sur 24 heures glissantes (formulaire et « Proposer une offre » confondus). */
    @Column(name = "offer_daily_cap", nullable = false)
    private int offerDailyCap = DEFAULT_OFFER_DAILY_CAP;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
