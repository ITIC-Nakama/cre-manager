package com.itic.paris.platform.jobboard.model.dtos;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class JobOfferDTO {

    @Schema(accessMode = Schema.AccessMode.READ_ONLY)
    private UUID id;

    private String title;

    private String company;

    private String description;

    private String location;

    private ContractTypeDTO contractType;

    private SectorDTO sector;

    private String externalLink;

    private String source;

    private String companyLogoUrl;

    private Instant expiresAt;

    @Schema(description = "Date de publication réelle chez la source externe, null pour les offres MANUAL")
    private Instant publishedAt;

    private Boolean active;

    @Schema(accessMode = Schema.AccessMode.READ_ONLY)
    private Instant createdAt;

    @Schema(accessMode = Schema.AccessMode.READ_ONLY)
    private Instant updatedAt;

    @Schema(accessMode = Schema.AccessMode.READ_ONLY)
    private Integer applicationCount;

    @Schema(description = "Conseiller/admin ayant cree l'offre, null pour les offres externes (source != MANUAL)", accessMode = Schema.AccessMode.READ_ONLY)
    private String createdByFirstName;

    @Schema(accessMode = Schema.AccessMode.READ_ONLY)
    private String createdByLastName;

    @Schema(description = "Adresse e-mail de candidature trouvée dans la description, null sinon (bouton « Postuler » par e-mail)",
            accessMode = Schema.AccessMode.READ_ONLY)
    private String emailCandidature;

    /** Brouillon : visible de l'equipe seulement. */
    private Boolean draft;

    /** Publication par l'equipe (null pour un brouillon et pour une offre externe). */
    private Instant staffPublishedAt;

    /** Promotions ciblees, renseignees pour l'equipe seulement (null cote etudiant). */
    private java.util.List<TargetPromotion> targetPromotions;

    public record TargetPromotion(UUID id, String name) {
    }

    /** Formations rattachées (lot 8) : choisies par l'équipe (manual) ou déduites à l'import. */
    private java.util.List<com.itic.paris.platform.alerts.service.OfferProgramService.ProgramRef> programs;

    /** Lot 15.3 : offre déposée par une entreprise (Espace entreprise) et validée par l'équipe. */
    private boolean fromCompanySpace;
}
