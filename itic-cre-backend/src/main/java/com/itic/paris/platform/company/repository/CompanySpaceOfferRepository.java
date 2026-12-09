package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceOffer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface CompanySpaceOfferRepository extends JpaRepository<CompanySpaceOffer, UUID> {

    List<CompanySpaceOffer> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    /** Offres en attente de la preuve de l'e-mail (lien pas encore ouvert). */
    List<CompanySpaceOffer> findByCompanyIdAndConfirmedAtIsNull(UUID companyId);

    /** Nombre d'offres déposées par entreprise, e-mail prouvé (liste du back-office). */
    @Query("SELECT o.company.id, count(o) FROM CompanySpaceOffer o WHERE o.confirmedAt IS NOT NULL GROUP BY o.company.id")
    List<Object[]> countByCompany();
}
