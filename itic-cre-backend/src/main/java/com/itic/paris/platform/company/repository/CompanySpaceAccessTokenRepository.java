package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceAccessToken;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompanySpaceAccessTokenRepository extends JpaRepository<CompanySpaceAccessToken, UUID> {

    @EntityGraph(attributePaths = "company")
    Optional<CompanySpaceAccessToken> findByTokenHash(String tokenHash);

    /** Liens encore utilisables d'une entreprise (ni expirés ni révoqués). */
    @Query("SELECT t FROM CompanySpaceAccessToken t WHERE t.company.id = :companyId AND t.revokedAt IS NULL "
            + "AND t.awaitingApproval = false AND t.expiresAt > :now")
    List<CompanySpaceAccessToken> findUsable(@Param("companyId") UUID companyId, @Param("now") Instant now);

    /** Conservation : liens expirés depuis plus d'un an effacés la nuit. */
    @Modifying
    @Query("DELETE FROM CompanySpaceAccessToken t WHERE t.expiresAt < :before")
    int deleteExpiredBefore(@Param("before") Instant before);

    /** Fin de l'accès le plus long encore valable, par entreprise (liste du back-office). */
    @Query("SELECT t.company.id, max(t.expiresAt) FROM CompanySpaceAccessToken t WHERE t.revokedAt IS NULL "
            + "AND t.awaitingApproval = false AND t.expiresAt > :now GROUP BY t.company.id")
    List<Object[]> latestExpiryByCompany(@Param("now") Instant now);

    /** Lot 15.4 : demandes d'accès en attente de validation par ITIC, la plus ancienne d'abord. */
    @EntityGraph(attributePaths = "company")
    @Query("SELECT t FROM CompanySpaceAccessToken t WHERE t.awaitingApproval = true AND t.revokedAt IS NULL ORDER BY t.createdAt")
    List<CompanySpaceAccessToken> findAwaitingApproval();

    @Query("SELECT count(t) FROM CompanySpaceAccessToken t WHERE t.awaitingApproval = true AND t.revokedAt IS NULL")
    long countAwaitingApproval();

    /** Lot 15.4 : décision sur une demande d'accès, une seule à la fois (deux valideurs en même temps). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM CompanySpaceAccessToken t WHERE t.id = :id")
    Optional<CompanySpaceAccessToken> findForDecision(@Param("id") UUID id);

    /** Lot 15.4 : demandes en attente d'une entreprise (blocage : elles sont refusées avec elle). */
    @Query("SELECT t FROM CompanySpaceAccessToken t WHERE t.company.id = :companyId AND t.awaitingApproval = true "
            + "AND t.revokedAt IS NULL")
    List<CompanySpaceAccessToken> findAwaitingFor(@Param("companyId") UUID companyId);

    /** Corrections du 12/12 : l'entreprise a une demande d'accès en attente de validation. */
    @Query("SELECT count(t) > 0 FROM CompanySpaceAccessToken t WHERE t.company.id = :companyId "
            + "AND t.awaitingApproval = true AND t.revokedAt IS NULL")
    boolean existsAwaitingFor(@Param("companyId") UUID companyId);

    /**
     * Corrections du 12/12 : une entreprise jamais validée, au même SIRET, attend la validation d'ITIC. Un nouveau
     * formulaire avec une autre adresse e-mail ne doit pas recevoir de lien tant que la demande n'est pas tranchée.
     */
    @Query("SELECT count(t) > 0 FROM CompanySpaceAccessToken t WHERE t.company.siret = :siret "
            + "AND t.company.approvedAt IS NULL AND t.awaitingApproval = true AND t.revokedAt IS NULL")
    boolean existsAwaitingForUnapprovedSiret(@Param("siret") String siret);
}
