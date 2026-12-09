package com.itic.paris.platform.jobboard.model;

import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Data
@Entity
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "job_offers")
public class JobOffer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // Champ calcule en lecture seule (jamais persiste), expose uniquement pour permettre
    // Sort.by("applicationCount") sur /jobboard/offers/all — la valeur affichee au client continue
    // de venir de JobOfferService.mapToDTO (requete dediee), independant de ce champ.
    @Formula("(select count(*) from job_applications ja where ja.job_offer_id = id)")
    private int applicationCount;

    // Champ calcule en lecture seule, expose uniquement pour permettre de trier les offres par
    // date reelle (Sort.by("effectiveDate")) sans que les offres MANUAL (published_at toujours
    // null) se retrouvent artificiellement groupees en tete ou en queue de liste : coalesce vers
    // created_at pour elles, comme le fait deja le reste du code (voir commentaire sur publishedAt
    // plus bas).
    // staff_published_at (V54) : un brouillon publie plus tard remonte a sa date de publication.
    @Formula("coalesce(published_at, staff_published_at, created_at)")
    private Instant effectiveDate;

    /** Tri par formation (V60) : rang de la première formation rattachée dans l'annuaire ; sans formation : en dernier. */
    @Formula("(select coalesce(min(p.sort_order), 9999) from job_offer_programs jop "
            + "join company_space_programs p on p.id = jop.program_id where jop.offer_id = id)")
    private int formationSort;

    /**
     * Lot 15.3 : offre déposée par une entreprise dans l'Espace entreprise, puis validée par l'équipe. Elle reste une offre
     * ITIC (source MANUAL : onglet des offres ITIC, mêmes règles) ; ce drapeau donne l'étiquette « Espace entreprise ».
     */
    @Formula("(select count(*) from company_space_offers cso where cso.job_offer_id = id)")
    private int companySpaceOrigin;

    /** Code ROME donné par la source (France Travail), pour rattacher l'offre importée à une formation (V60). */
    @jakarta.persistence.Column(name = "rome_code", length = 10)
    private String romeCode;

    // Champ calcule en lecture seule, expose uniquement pour permettre de prioriser Stage/Alternance
    // dans le tri (Sort.by("priorityContract", "effectiveDate"), les deux en DESC) sans changer le
    // tri chronologique au sein de chaque groupe — 1 = Stage/Alternance, 0 = tout le reste.
    @Formula("(select case when ct.label in ('Stage','Alternance') then 1 else 0 end " +
            "from contract_types ct where ct.id = contract_type_id)")
    private int priorityContract;

    @NotNull
    @Size(min = 5, max = 200)
    @Column(nullable = false)
    private String title;

    @NotNull
    @Size(min = 2, max = 100)
    @Column(nullable = false)
    private String company;

    @NotNull
    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Size(max = 500)
    @Column(length = 500)
    private String location;

    @NotNull
    @ManyToOne
    @JoinColumn(name = "contract_type_id", nullable = false)
    private ContractType contractType;

    // Rempli uniquement pour les offres creees manuellement par un conseiller/admin.
    // Les offres importees depuis des sources externes restent sans secteur.
    @ManyToOne
    @JoinColumn(name = "sector_id")
    private Sector sector;

    @Size(max = 2048)
    @Column(name = "external_link", length = 2048)
    private String externalLink;

    /**
     * Adresse e-mail de candidature, extraite de la description (ApplicationEmailExtractor) à la
     * création, à la modification et à l'import. Null si la description n'en contient pas.
     */
    @Size(max = 320)
    @Column(name = "email_candidature", length = 320)
    private String emailCandidature;

    /**
     * Identifiant de la source de l'offre : MANUAL (créée par un conseiller)
     * ou source externe (FRANCE_TRAVAIL, BONNE_ALTERNANCE, ADZUNA, ...).
     * String volontairement (pas d'enum) pour ajouter des sources sans migration.
     */
    @NotNull
    @Size(max = 50)
    @Column(nullable = false, length = 50)
    private String source = "MANUAL";

    /** ID de l'offre dans le système source (ex: "ft:123456"). Unique hors NULL. */
    @Size(max = 255)
    @Column(name = "source_id")
    private String sourceId;

    @Size(max = 2048)
    @Column(name = "company_logo_url", length = 2048)
    private String companyLogoUrl;

    /** Date d'expiration fournie par la source externe. */
    @Column(name = "expires_at")
    private Instant expiresAt;

    /** Date de publication réelle de l'offre chez la source externe (distincte de createdAt,
      * qui est la date d'insertion dans notre base — peut être bien postérieure si l'offre était
      * déjà en ligne avant de matcher nos filtres de synchro). Null pour les offres MANUAL,
      * où createdAt fait déjà foi. */
    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "is_active", nullable = false)
    private Boolean active = true;

    /** Brouillon (V54) : visible de l'equipe seulement ; le moyen de postuler n'est controle qu'a la publication. */
    @Column(nullable = false)
    private boolean draft = false;

    /** Publication par l'equipe (creation publiee ou publication d'un brouillon), null pour un brouillon. */
    @Column(name = "staff_published_at")
    private Instant staffPublishedAt;

    /**
     * Promotions ciblees (V54) : leurs etudiants recoivent l'offre dans l'e-mail du soir. JAMAIS exposees aux etudiants
     * (JobOfferService.mapToDTO ne les renseigne que pour l'equipe).
     */
    @lombok.EqualsAndHashCode.Exclude
    @lombok.ToString.Exclude
    @ManyToMany
    @JoinTable(name = "job_offer_target_promotions",
            joinColumns = @JoinColumn(name = "job_offer_id"),
            inverseJoinColumns = @JoinColumn(name = "promotion_id"))
    private java.util.Set<com.itic.paris.platform.auth.model.Promotion> targetPromotions = new java.util.HashSet<>();

    @ManyToOne
    @JoinColumn(name = "created_by_id")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private Instant updatedAt;
}
