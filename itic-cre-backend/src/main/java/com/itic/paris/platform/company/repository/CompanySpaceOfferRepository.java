package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceOffer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.Optional;


import java.util.List;
import java.util.UUID;

public interface CompanySpaceOfferRepository extends JpaRepository<CompanySpaceOffer, UUID> {

    List<CompanySpaceOffer> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    /** Corrections du 22/12 : l'entreprise a déjà proposé une offre (e-mail prouvé) : photos des cartes nettes. */
    boolean existsByCompanyIdAndConfirmedAtIsNotNull(UUID companyId);

    /** Offres en attente de la preuve de l'e-mail (lien pas encore ouvert). */
    List<CompanySpaceOffer> findByCompanyIdAndConfirmedAtIsNull(UUID companyId);

    /** Nombre d'offres déposées par entreprise, e-mail prouvé (liste du back-office). */
    @Query("SELECT o.company.id, count(o) FROM CompanySpaceOffer o WHERE o.confirmedAt IS NOT NULL GROUP BY o.company.id")
    List<Object[]> countByCompany();

    // ─── Lot 15.3 : file « Offres à valider » ──────────────────────────────────────────

    /** Offres d'un statut, e-mail prouvé, de la plus récente à la plus ancienne (fiche, formation, candidat chargés). */
    @Query("SELECT o FROM CompanySpaceOffer o JOIN FETCH o.company LEFT JOIN FETCH o.program LEFT JOIN FETCH o.student "
            + "LEFT JOIN FETCH o.decidedBy WHERE o.status = :status AND o.confirmedAt IS NOT NULL "
            + "ORDER BY coalesce(o.decidedAt, o.createdAt) DESC, o.createdAt DESC")
    List<CompanySpaceOffer> findQueue(@Param("status") CompanySpaceOffer.Status status, Pageable pageable);

    /** Pastille : offres à valider (e-mail prouvé). */
    long countByStatusAndConfirmedAtIsNotNull(CompanySpaceOffer.Status status);

    /** Décision : une seule à la fois sur une offre (deux valideurs en même temps). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM CompanySpaceOffer o WHERE o.id = :id")
    Optional<CompanySpaceOffer> findForDecision(@Param("id") UUID id);

    /** Anonymisation d'un étudiant : les offres qui le visaient ne le désignent plus. */
    @Modifying
    @Query("UPDATE CompanySpaceOffer o SET o.student = null WHERE o.student.id = :studentId")
    int detachStudent(@Param("studentId") UUID studentId);

    /** Export RGPD : offres proposées à cet étudiant. */
    @Query("SELECT o FROM CompanySpaceOffer o JOIN FETCH o.company WHERE o.student.id = :studentId ORDER BY o.createdAt DESC")
    List<CompanySpaceOffer> findByStudent(@Param("studentId") UUID studentId);

    /**
     * Lot 15.3 : offres du lien ouvert encore à confirmer, verrouillées (deux ouvertures simultanées du même lien : la
     * seconde attend, puis ne les retrouve plus, d'où une seule alerte).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM CompanySpaceOffer o WHERE o.accessToken.id = :tokenId AND o.confirmedAt IS NULL")
    List<CompanySpaceOffer> findToConfirm(@Param("tokenId") UUID tokenId);

    /** Plafond par jour : offres confirmées (dans la file) depuis `after`. */
    long countByCompanyIdAndConfirmedAtIsNotNullAndCreatedAtAfter(UUID companyId, Instant after);

    /** Lot 15.4 : offres envoyées avec un lien (titre affiché dans la file des demandes d'accès). */
    List<CompanySpaceOffer> findByAccessTokenId(UUID accessTokenId);

    /** Lot 15.4 : offres d'une entreprise dans un statut (blocage : celles en attente sont refusées). */
    List<CompanySpaceOffer> findByCompanyIdAndStatus(UUID companyId, CompanySpaceOffer.Status status);
    /**
     * Lot 15.4 (verification du 10/12) : effacement d'une fiche. Ses offres publiees dont l'adresse de candidature est
     * celle de son contact (adresse proposee par defaut a la validation) sont retirees des « Offres d'emploi » et perdent
     * cette adresse : elle ne s'affiche plus nulle part. Une offre publiee avec une autre adresse reste en ligne.
     */
    @Modifying
    @Query("UPDATE JobOffer j SET j.active = false, j.emailCandidature = NULL "
            + "WHERE LOWER(j.emailCandidature) = LOWER(:email) "
            + "AND j.id IN (SELECT o.jobOffer.id FROM CompanySpaceOffer o WHERE o.company.id = :companyId)")
    int retirePublishedWithContactEmail(@Param("companyId") UUID companyId, @Param("email") String email);
}
