package com.itic.paris.platform.auth.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.hibernate.annotations.Formula;

import java.time.Instant;
import java.util.UUID;

@Data
@EqualsAndHashCode(callSuper = true)
@Entity
@Table(name = "students")
@PrimaryKeyJoinColumn(name = "user_id")
public class Student extends User {

    @Column(name = "xp_total", nullable = false)
    private Integer xpTotal = 0;

    // Champ calcule en lecture seule (jamais persiste), expose uniquement pour permettre
    // Sort.by("hasCv") sur /dashboard/students — la valeur affichee au client continue de
    // venir de StudentReportingService.buildStudentRows (batch), independant de ce champ.
    @Formula("(select case when exists (select 1 from cvs c where c.student_id = user_id) then true else false end)")
    private boolean hasCv;

    @Column(name = "last_activity")
    private Instant lastActivity;

    @Column(name = "study_year")
    private Integer studyYear;

    // Grade atteint par le dernier gain d'XP mais pas encore "consomme" par le frontend (voir
    // GamificationService.awardXP / GamificationStudentService.consumePendingLevelUp) — permet
    // de declencher l'animation de changement de niveau de maniere fiable meme si l'action qui a
    // fait gagner l'XP (quiz, candidature...) n'est pas celle qui affiche l'animation.
    @Column(name = "pending_level_up_grade_id")
    private UUID pendingLevelUpGradeId;

    // Le proxy Hibernate lazy expose des proprietes internes (hibernateLazyInitializer,
    // handler) que Jackson ne sait pas serialiser quand cette entite est renvoyee
    // directement (ex: PUT /auth/users/me) — on les ignore explicitement.
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "promotion_id")
    private Promotion promotion;

    // Un ADVISOR ou un ADMIN peut etre affecte comme "conseiller referent" d'un etudiant
    // (les deux roles sont symetriques pour cette affectation) — d'ou le type User plutot
    // que Advisor. Voir V8__widen_student_advisor_to_any_staff.sql.
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "advisor_id")
    private User advisor;

    // Note manuelle conseiller/admin (0 a 3 etoiles), jamais visible ni modifiable par l'etudiant —
    // simple champ libre, delibere : pas de calcul automatique ni de referentiel de criteres, pour
    // eviter les problematiques RGPD/equite d'un score derive du comportement de l'etudiant.
    // null = jamais note (distinct de 0, une note explicite).
    @Column(name = "star_rating")
    private Integer starRating;

    /** Derniere note de l'equipe (1 a 5, table student_ratings), null si jamais note. Remplace star_rating (V53). */
    @Column(name = "latest_rating")
    private Integer latestRating;

    /** Abonnement a l'e-mail du soir des offres ciblees (V54), active par defaut ; lien de desinscription dans l'e-mail. */
    @Column(name = "email_targeted_offers", nullable = false)
    private boolean emailTargetedOffers = true;

    /** Alertes instantanées des nouvelles offres de sa formation (V60), activées par défaut. */
    @Column(name = "email_instant_offers", nullable = false)
    private boolean emailInstantOffers = true;

    /** Abonnement au récapitulatif du lundi (V57), activé par défaut ; lien de désinscription dans l'e-mail. */
    @Column(name = "email_weekly_digest", nullable = false)
    private boolean emailWeeklyDigest = true;

    /** Apparaître dans l'Espace entreprise (V55), oui par défaut ; l'étudiant peut le couper dans son profil. */
    @Column(name = "company_space_visible", nullable = false)
    private boolean companySpaceVisible = true;

    /** Montrer ma photo aux entreprises (V78). null : pas encore choisi, la case du générateur de CV décide. */
    @Column(name = "company_space_photo")
    private Boolean companySpacePhoto;

    /** Adresse postale (V62) : n° et rue. Obligatoire à l'inscription, jamais montrée aux entreprises ni au public. */
    @JsonIgnore
    @Column(name = "address_line1", length = 120)
    private String addressLine1;

    /** Complément d'adresse (V62), facultatif. */
    @JsonIgnore
    @Column(name = "address_line2", length = 120)
    private String addressLine2;

    /** Ville (V62). */
    @JsonIgnore
    @Column(name = "city", length = 80)
    private String city;

    /** Code postal (V56), saisi par l'étudiant ou l'équipe ; fait partie de l'adresse depuis V62. */
    @Column(name = "postal_code", length = 5)
    private String postalCode;

    /** Département déduit du code postal (« 75 », « 2A », « 974 ») : seul niveau affiché sur la carte. */
    @Column(name = "department", length = 3)
    private String department;

    /**
     * Lien vers le portfolio (V66, lot 14), facultatif : adresse web en http(s), 300 caractères au plus. Montré à
     * l'équipe et, si l'étudiant apparaît dans la CVthèque, aux entreprises. Voir PortfolioUrl pour les règles.
     */
    @Column(name = "portfolio_url", length = 300)
    private String portfolioUrl;

    /** Lot 15.9 : lien GitHub (https://github.com/…), facultatif, mêmes règles de visibilité que le portfolio. */
    @Column(name = "github_url", length = 300)
    private String githubUrl;

    /** Lot 15.9 : portfolio en PDF (chemin du fichier stocké), facultatif. */
    @JsonIgnore
    @Column(name = "portfolio_file_path", length = 500)
    private String portfolioFilePath;

    /**
     * Lot 15.2 : trois compétences clés au plus (une par ligne), choisies par l'étudiant. Affichées sur sa carte
     * anonymisée de l'Espace entreprise quand son CV n'a pas été fait sur la plateforme.
     */
    @JsonIgnore
    @Column(name = "key_skills", length = 500)
    private String keySkills;

    /** Adresse complète : rue, code postal et ville renseignés (sinon bandeau « Complète ton adresse »). */
    public boolean hasCompleteAddress() {
        return addressLine1 != null && !addressLine1.isBlank() && postalCode != null && !postalCode.isBlank()
                && city != null && !city.isBlank();
    }
}
