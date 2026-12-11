package com.itic.paris.platform.messaging.model.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

/** Un message, tel que le voit la personne connectee. */
public record ConversationMessageDto(
        Long id,
        String body,
        Instant createdAt,
        @Schema(description = "Ecrit par l'etudiant (sinon par l'equipe CRE)")
        boolean fromStudent,
        @Schema(description = "Ecrit par la personne connectee")
        boolean mine,
        @Schema(description = "null si le compte de l'auteur a ete supprime")
        UUID authorId,
        String authorFirstName,
        String authorLastName,
        @Schema(description = "STUDENT, ADVISOR ou ADMIN ; null si le compte a ete supprime")
        String authorRole,
        @Schema(description = "Membre de l'equipe dont le compte a ete supprime ou anonymise : afficher « Compte supprimé » "
                + "(« Équipe ITIC » pour un retour sur le CV)")
        boolean formerStaff,
        @Schema(description = "MESSAGE (message ordinaire) ou CV_FEEDBACK (étiquette « Retour sur ton CV »)")
        String kind,
        @Schema(description = "Retour sur le CV : section visée (clé de l'assistant de CV, ex. experiences) ; null = CV entier")
        String cvSection,
        @Schema(description = "Retour sur le CV supprimé (texte effacé) : AUTHOR (par son auteur, « Retour supprimé par le "
                + "conseiller ») ou TEAM (par un admin, « Retour supprimé par l'équipe ITIC ») ; null s'il n'est pas supprimé")
        String deletion
) {
}
