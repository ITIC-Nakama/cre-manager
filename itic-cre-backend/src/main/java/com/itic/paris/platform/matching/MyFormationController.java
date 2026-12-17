package com.itic.paris.platform.matching;

import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.shared.local.MessageKey;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** « Ma fiche formation » : la formation de l'étudiant (annuaire de l'Espace entreprise) et sa page pédagogique. */
@RestController
@RequiredArgsConstructor
@Tag(name = "Ma formation", description = "Formation de l'étudiant et page du site pédagogique")
public class MyFormationController {

    private final StudentRepository studentRepository;
    private final StudentFormationResolver formations;

    /**
     * formation : nom court (« BTS SIO - 1A ») ; lot 15.9 : fullName (nom complet, « Services informatiques aux
     * organisations (SIO) · 1re année »), levelName (« BTS · Bac+2 ») et badge (« BTS SIO · Bac+2 ») pour la pastille.
     */
    public record MyFormation(String formation, String pedagogyUrl, String fullName, String levelName, String badge) {
    }

    @GetMapping("/me/formation")
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    @Operation(summary = "Ma formation et sa fiche sur le site pédagogique (pedagogyUrl absent : pas de bouton)")
    public ResponseEntity<MyFormation> mine() {
        Student s = studentRepository.findById(SecurityContextHelper.currentUserId())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.STUDENT_NOT_FOUND));
        List<CompanySpaceProgram> programs = s.getPromotion() == null ? List.of()
                : StudentFormationResolver.programsFor(formations.snapshot(), s.getPromotion().getId(), s.getStudyYear());
        CompanySpaceProgram withPage = programs.stream().filter(p -> p.getPedagogyUrl() != null).findFirst().orElse(null);
        CompanySpaceProgram first = withPage != null ? withPage : programs.stream().findFirst().orElse(null);
        if (first == null) {
            return ResponseEntity.ok(new MyFormation(null, null, null, null, null));
        }
        String levelName = com.itic.paris.platform.company.model.ProgramPublicNames.levelName(first.getLevel());
        String prefix = levelName.substring(0, levelName.indexOf(' '));
        String abbreviation = first.getLabel() == null ? "" : first.getLabel().split(" - ")[0].trim();
        String bac = levelName.substring(levelName.lastIndexOf("Bac+")); // « Bachelor · Bac+3 » : pas le « Bac » de Bachelor
        return ResponseEntity.ok(new MyFormation(first.shortName(), withPage != null ? withPage.getPedagogyUrl() : null,
                first.displayName(), levelName, (prefix + " " + abbreviation).trim() + " · " + bac));
    }
}
