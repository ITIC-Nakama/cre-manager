package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceCompany;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompanySpaceCompanyRepository extends JpaRepository<CompanySpaceCompany, UUID> {

    Optional<CompanySpaceCompany> findByEmail(String email);

    List<CompanySpaceCompany> findAllByOrderByUpdatedAtDesc();

    /**
     * Lot 15.2 : fiches sans visite (ni nouveau formulaire) depuis `before`. Liens, consultations et offres partent avec
     * elles (clés en cascade) ; les demandes « Ce profil m'intéresse » restent, détachées (purge des demandes à un an).
     */
    @Modifying
    @Query("DELETE FROM CompanySpaceCompany c WHERE coalesce(c.lastVisitAt, c.updatedAt) < :before AND c.updatedAt < :before")
    int deleteInactiveSince(@Param("before") Instant before);
}
