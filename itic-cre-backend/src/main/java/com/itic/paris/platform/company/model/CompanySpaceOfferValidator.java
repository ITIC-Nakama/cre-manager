package com.itic.paris.platform.company.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

/** Lot 15.3 : valideur nommé des offres déposées par les entreprises (en plus des rôles et des fonctions choisis). */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "company_space_offer_validators")
public class CompanySpaceOfferValidator {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    public CompanySpaceOfferValidator(UUID userId) {
        this.userId = userId;
    }
}
