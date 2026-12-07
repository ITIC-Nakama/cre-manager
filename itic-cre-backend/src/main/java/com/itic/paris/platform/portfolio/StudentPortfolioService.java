package com.itic.paris.platform.portfolio;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;
import java.util.UUID;

/** Lot 14 : lien vers le portfolio, saisi par l'étudiant dans son profil ou corrigé par l'équipe. */
@Service
@RequiredArgsConstructor
public class StudentPortfolioService {

    public record Portfolio(String url) {
    }

    private final StudentRepository studentRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public Portfolio get(UUID studentId) {
        return new Portfolio(student(studentId).getPortfolioUrl());
    }

    /** Vide ou null : efface le lien. Sinon une adresse web valide (voir PortfolioUrl), sinon 400. */
    @Transactional
    public Portfolio update(UUID studentId, String url, boolean byStaff) {
        Student s = student(studentId);
        if (s.isAnonymized()) {
            // Compte anonymisé (RGPD) : plus aucune donnée personnelle n'y est rattachée.
            throw new AppException(HttpStatus.FORBIDDEN, MessageKey.ACCOUNT_ALREADY_ANONYMIZED);
        }
        String value;
        try {
            value = PortfolioUrl.normalize(url).orElse(null);
        } catch (IllegalArgumentException e) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.PORTFOLIO_URL_INVALID);
        }
        if (Objects.equals(value, s.getPortfolioUrl())) {
            return new Portfolio(value);
        }
        s.setPortfolioUrl(value);
        studentRepository.save(s);
        if (byStaff) {
            auditLogService.log(AuditAction.OTHER, userRepository.findById(SecurityContextHelper.currentUserId()).orElse(null),
                    "STUDENT", s.getId(), value == null
                            ? "Lien du portfolio de l'étudiant effacé par l'équipe"
                            : "Lien du portfolio de l'étudiant modifié par l'équipe");
        }
        return new Portfolio(value);
    }

    private Student student(UUID id) {
        return studentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.STUDENT_NOT_FOUND));
    }
}
