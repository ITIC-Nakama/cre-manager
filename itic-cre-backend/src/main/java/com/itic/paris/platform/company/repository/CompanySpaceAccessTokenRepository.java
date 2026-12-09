package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceAccessToken;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompanySpaceAccessTokenRepository extends JpaRepository<CompanySpaceAccessToken, UUID> {

    @EntityGraph(attributePaths = "company")
    Optional<CompanySpaceAccessToken> findByTokenHash(String tokenHash);

    /** Liens encore utilisables d'une entreprise (ni expirés ni révoqués). */
    @Query("SELECT t FROM CompanySpaceAccessToken t WHERE t.company.id = :companyId AND t.revokedAt IS NULL AND t.expiresAt > :now")
    List<CompanySpaceAccessToken> findUsable(@Param("companyId") UUID companyId, @Param("now") Instant now);

    /** Conservation : liens expirés depuis plus d'un an effacés la nuit. */
    @Modifying
    @Query("DELETE FROM CompanySpaceAccessToken t WHERE t.expiresAt < :before")
    int deleteExpiredBefore(@Param("before") Instant before);

    /** Fin de l'accès le plus long encore valable, par entreprise (liste du back-office). */
    @Query("SELECT t.company.id, max(t.expiresAt) FROM CompanySpaceAccessToken t WHERE t.revokedAt IS NULL AND t.expiresAt > :now GROUP BY t.company.id")
    List<Object[]> latestExpiryByCompany(@Param("now") Instant now);
}
