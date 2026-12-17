package com.itic.paris.platform.cv.controller;

import com.itic.paris.platform.cv.service.CvCorrectionService;
import com.itic.paris.platform.messaging.model.dtos.ConversationMessageDto;
import com.itic.paris.platform.messaging.service.ConversationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Lot 15.9 : onglet « Correction CV » de l'étudiant (fil relié à Messages). */
@RestController
@RequestMapping("/cv/me/corrections")
@PreAuthorize("hasRole('STUDENT')")
@RequiredArgsConstructor
@Tag(name = "Correction CV (étudiant)", description = "Retours du conseiller sur le CV, réponses de l'étudiant et étapes du CV")
public class CvCorrectionController {

    public record ReplyForm(String body) {
    }

    private final CvCorrectionService corrections;
    private final ConversationService conversations;

    @GetMapping
    @Operation(summary = "Le fil : carte du CV, retours du conseiller, réponses, lignes d'événements (dans l'ordre)")
    public ResponseEntity<CvCorrectionService.Thread> thread() {
        return ResponseEntity.ok(corrections.myThread());
    }

    @GetMapping("/resume")
    @Operation(summary = "Badge du menu (non lus) et bandeau du tableau de bord (points, CV à corriger)")
    public ResponseEntity<CvCorrectionService.Summary> summary() {
        return ResponseEntity.ok(corrections.mySummary());
    }

    @PostMapping("/lu")
    @Operation(summary = "Lu dans « Correction CV » = lu dans Messages")
    public ResponseEntity<Void> read() {
        conversations.markCvCorrectionsRead();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reponses")
    @Operation(summary = "Répondre au conseiller depuis l'onglet (même fil que Messages, étiquette « Correction CV »)")
    public ResponseEntity<ConversationMessageDto> reply(@RequestBody ReplyForm form) {
        return ResponseEntity.status(HttpStatus.CREATED).body(conversations.replyToCvCorrection(form.body()));
    }
}
