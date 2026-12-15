package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceOfferValidator;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Lot 15.3 : valideurs nommés des offres déposées par les entreprises. */
public interface CompanySpaceOfferValidatorRepository extends JpaRepository<CompanySpaceOfferValidator, UUID> {
}
