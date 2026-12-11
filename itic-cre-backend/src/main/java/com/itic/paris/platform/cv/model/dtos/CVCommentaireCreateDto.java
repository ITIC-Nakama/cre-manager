package com.itic.paris.platform.cv.model.dtos;

import com.itic.paris.platform.messaging.model.ConversationMessage;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Retour de l'equipe sur un CV : il part dans la messagerie de l'etudiant (message « Retour sur ton CV »). */
@Data
public class CVCommentaireCreateDto {

    /** Meme limite qu'un message de la messagerie (4000 caracteres). */
    @NotBlank
    @Size(min = 2, max = ConversationMessage.MAX_LENGTH)
    @Schema(description = "Texte du retour (4000 caracteres au plus)")
    private String contenu;

    /**
     * Section visee (facultative) : identite, accroche, experiences, formations, projets, competences, langues,
     * certifications ou centresInteret. Ignoree pour un CV depose en PDF (pas de sections) : le lien mene au CV entier.
     */
    @Size(max = 64)
    @Schema(description = "Section du CV visee (cle de l'assistant de CV), facultative", example = "experiences")
    private String section;
}
