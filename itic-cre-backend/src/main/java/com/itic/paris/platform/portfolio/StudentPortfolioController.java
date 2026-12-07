package com.itic.paris.platform.portfolio;

import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.portfolio.StudentPortfolioService.Portfolio;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Lot 14 : lien vers le portfolio (étudiant : le sien ; équipe : celui d'un étudiant). */
@RestController
@RequiredArgsConstructor
@Tag(name = "Portfolio", description = "Lien vers le portfolio d'un étudiant")
public class StudentPortfolioController {

    private final StudentPortfolioService service;

    public record PortfolioRequest(String url) {
    }

    @GetMapping("/me/portfolio")
    @PreAuthorize("hasRole('STUDENT')")
    @Operation(summary = "Mon lien de portfolio")
    public ResponseEntity<Portfolio> mine() {
        return ResponseEntity.ok(service.get(SecurityContextHelper.currentUserId()));
    }

    @PutMapping("/me/portfolio")
    @PreAuthorize("hasRole('STUDENT')")
    @Operation(summary = "Modifier mon lien de portfolio (vide : effacé ; sans https://, il est ajouté)")
    public ResponseEntity<Portfolio> updateMine(@RequestBody PortfolioRequest body) {
        return ResponseEntity.ok(service.update(SecurityContextHelper.currentUserId(), body == null ? null : body.url(), false));
    }

    @PutMapping("/dashboard/students/{studentId}/portfolio")
    @PreAuthorize("hasAnyRole('ADVISOR','ADMIN')")
    @Operation(summary = "Modifier le lien de portfolio d'un étudiant (équipe)")
    public ResponseEntity<Portfolio> update(@PathVariable UUID studentId, @RequestBody PortfolioRequest body) {
        return ResponseEntity.ok(service.update(studentId, body == null ? null : body.url(), true));
    }
}
