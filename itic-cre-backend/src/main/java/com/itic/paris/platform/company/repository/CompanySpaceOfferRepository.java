package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceOffer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface CompanySpaceOfferRepository extends JpaRepository<CompanySpaceOffer, UUID> {

    List<CompanySpaceOffer> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    /** Nombre d'offres déposées par entreprise (liste du back-office). */
    @Query("SELECT o.company.id, count(o) FROM CompanySpaceOffer o GROUP BY o.company.id")
    List<Object[]> countByCompany();
}
