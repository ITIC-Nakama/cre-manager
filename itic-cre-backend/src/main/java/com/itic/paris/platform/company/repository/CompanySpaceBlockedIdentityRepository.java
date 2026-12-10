package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceBlockedIdentity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

/** Lot 15.4 (corrections) : entreprises bloquées puis supprimées (SIRET et empreinte de l'e-mail). */
public interface CompanySpaceBlockedIdentityRepository extends JpaRepository<CompanySpaceBlockedIdentity, UUID> {

    boolean existsByEmailSha256(String emailSha256);

    boolean existsBySiret(String siret);

    List<CompanySpaceBlockedIdentity> findAllByOrderByDeletedAtDesc();
}
