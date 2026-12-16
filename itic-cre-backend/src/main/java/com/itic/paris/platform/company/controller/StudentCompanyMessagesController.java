package com.itic.paris.platform.company.controller;

import com.itic.paris.platform.company.service.CompanyContactService;
import com.itic.paris.platform.company.service.CompanyContactService.StudentMessage;
import com.itic.paris.platform.company.service.CompanyContactService.StudentThread;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Lot 15.8 : conversations de l'étudiant connecté avec les entreprises de l'Espace entreprise. */
@RestController
@RequestMapping("/me/messages-entreprises")
@RequiredArgsConstructor
@PreAuthorize("hasRole('STUDENT')")
@Tag(name = "Messages des entreprises (étudiant)", description = "Messages directs des entreprises qui ont un accès aux profils")
public class StudentCompanyMessagesController {

    public record ReplyForm(String body) {
    }

    private final CompanyContactService contactService;

    @GetMapping
    @Operation(summary = "Mes conversations avec les entreprises (la plus récente en haut)")
    public ResponseEntity<List<StudentThread>> threads() {
        return ResponseEntity.ok(contactService.myThreads());
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Conversations avec un message d'entreprise non lu")
    public ResponseEntity<Long> unreadCount() {
        return ResponseEntity.ok(contactService.myUnreadCount());
    }

    @PostMapping("/{id}/lu")
    @Operation(summary = "Marquer une conversation comme lue")
    public ResponseEntity<Void> markRead(@PathVariable UUID id) {
        contactService.markRead(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/reponses")
    @Operation(summary = "Répondre à l'entreprise (texte seul, 4000 caractères ; envoyé par e-mail à l'entreprise)")
    public ResponseEntity<StudentMessage> reply(@PathVariable UUID id, @RequestBody ReplyForm form) {
        return ResponseEntity.status(HttpStatus.CREATED).body(contactService.reply(id, form.body()));
    }
}
