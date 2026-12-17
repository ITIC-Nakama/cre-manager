package com.itic.paris.platform.portfolio;

import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.portfolio.StudentLinksService.Links;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** Lot 15.9 : « Mes liens » (GitHub, portfolio, portfolio en PDF) de l'étudiant connecté. */
@RestController
@RequestMapping("/me/liens")
@PreAuthorize("hasRole('STUDENT')")
@RequiredArgsConstructor
@Tag(name = "Mes liens (étudiant)", description = "GitHub, portfolio (lien ou PDF)")
public class StudentLinksController {

    private final StudentLinksService service;

    @GetMapping
    @Operation(summary = "Mes liens")
    public ResponseEntity<Links> mine() {
        return ResponseEntity.ok(service.get(SecurityContextHelper.currentUserId()));
    }

    @PutMapping
    @Operation(summary = "Enregistrer mes liens (vide = retiré ; https obligatoire ; GitHub : https://github.com/…)")
    public ResponseEntity<Links> update(@RequestBody StudentLinksService.LinksForm form) {
        return ResponseEntity.ok(service.update(SecurityContextHelper.currentUserId(), form));
    }

    @PostMapping(value = "/portfolio-pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Déposer (ou remplacer) mon portfolio en PDF, 10 Mo au plus")
    public ResponseEntity<Links> upload(@RequestParam("file") MultipartFile file) throws IOException {
        return ResponseEntity.ok(service.uploadPortfolio(SecurityContextHelper.currentUserId(), file));
    }

    @DeleteMapping("/portfolio-pdf")
    @Operation(summary = "Retirer mon portfolio en PDF")
    public ResponseEntity<Links> delete() {
        return ResponseEntity.ok(service.deletePortfolio(SecurityContextHelper.currentUserId()));
    }

    @GetMapping("/portfolio-pdf")
    @Operation(summary = "Voir mon portfolio en PDF")
    public ResponseEntity<InputStreamResource> file() {
        StudentLinksService.PortfolioFile f = service.myPortfolioFile(SecurityContextHelper.currentUserId());
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + f.fileName() + "\"")
                .body(new InputStreamResource(f.content()));
    }
}
