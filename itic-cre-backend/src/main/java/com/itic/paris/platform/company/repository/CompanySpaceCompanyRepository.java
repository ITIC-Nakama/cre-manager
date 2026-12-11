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
     * Lot 15.2 : fiches sans visite (ni nouveau formulaire) depuis `before` (hors entreprises bloquées). Lot 15.4 : la
     * purge les efface comme une suppression (CompanyAccessService.erase : demandes et offres publiées avec l'adresse du
     * contact comprises).
     */
    @Query("SELECT c.id FROM CompanySpaceCompany c WHERE coalesce(c.lastVisitAt, c.updatedAt) < :before AND c.updatedAt < :before "
            + "AND c.blockedAt IS NULL")
    List<UUID> findInactiveIdsSince(@Param("before") Instant before);

    /** Lot 15.4 : SIRET d'une entreprise bloquée (le blocage ne se contourne pas en changeant d'adresse e-mail). */
    @Query("SELECT count(c) > 0 FROM CompanySpaceCompany c WHERE c.siret = :siret AND c.blockedAt IS NOT NULL")
    boolean existsBlockedSiret(@Param("siret") String siret);

    /** Lot 15.4 : suppression à la demande (liens, consultations et offres en attente effacés en cascade). */
    @Modifying
    @Query("DELETE FROM CompanySpaceCompany c WHERE c.id = :id")
    int deleteOne(@Param("id") java.util.UUID id);
}
