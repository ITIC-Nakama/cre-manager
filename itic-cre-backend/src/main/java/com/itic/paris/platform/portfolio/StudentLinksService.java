package com.itic.paris.platform.portfolio;

import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * Lot 15.9 (espace talent, demandes du 16/12) : « Mes liens » de l'onglet « Déposer un CV / Portfolio / GitHub ».
 * GitHub (https://github.com/…), portfolio (lien https) et portfolio en PDF (10 Mo au plus), tous facultatifs. Visibles
 * par le conseiller, l'équipe ITIC et, si le talent apparaît dans la CVthèque, les entreprises qui ont un accès
 * (chaque ouverture est enregistrée côté Espace entreprise).
 */
@Service
@RequiredArgsConstructor
public class StudentLinksService {

    public static final long MAX_PORTFOLIO_BYTES = 10L * 1024 * 1024;

    public record Links(String githubUrl, String portfolioUrl, boolean portfolioFile) {
    }

    public record LinksForm(String githubUrl, String portfolioUrl) {
    }

    public record PortfolioFile(InputStream content, String fileName) {
    }

    private final StudentRepository studentRepository;
    private final ICloudStorage cloudStorage;

    @Transactional(readOnly = true)
    public Links get(UUID studentId) {
        return links(student(studentId));
    }

    @Transactional
    public Links update(UUID studentId, LinksForm form) {
        Student s = writable(studentId);
        String github = https(form.githubUrl(), MessageKey.GITHUB_URL_INVALID);
        if (github != null && !isGithub(github)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.GITHUB_URL_INVALID);
        }
        String portfolio = https(form.portfolioUrl(), MessageKey.PORTFOLIO_URL_INVALID);
        if (!Objects.equals(github, s.getGithubUrl()) || !Objects.equals(portfolio, s.getPortfolioUrl())) {
            s.setGithubUrl(github);
            s.setPortfolioUrl(portfolio);
            studentRepository.save(s);
        }
        return links(s);
    }

    @Transactional
    public Links uploadPortfolio(UUID studentId, MultipartFile file) throws IOException {
        Student s = writable(studentId);
        if (file == null || file.isEmpty() || !isPdf(file)) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.CV_INVALID_FILE_TYPE);
        }
        if (file.getSize() > MAX_PORTFOLIO_BYTES) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.PORTFOLIO_FILE_TOO_LARGE);
        }
        String path = "portfolios/" + s.getId() + "-" + System.currentTimeMillis() + ".pdf";
        if (!cloudStorage.uploadFile(file, path)) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, MessageKey.CV_UPLOAD_FAILED);
        }
        String previous = s.getPortfolioFilePath();
        s.setPortfolioFilePath(path);
        studentRepository.save(s);
        if (previous != null) {
            cloudStorage.deleteFile(previous);
        }
        return links(s);
    }

    @Transactional
    public Links deletePortfolio(UUID studentId) {
        Student s = writable(studentId);
        String previous = s.getPortfolioFilePath();
        if (previous != null) {
            s.setPortfolioFilePath(null);
            studentRepository.save(s);
            cloudStorage.deleteFile(previous);
        }
        return links(s);
    }

    /** Le PDF du portfolio (404 s'il n'y en a pas). */
    @Transactional(readOnly = true)
    public PortfolioFile portfolioFile(Student s) {
        if (s.getPortfolioFilePath() == null) {
            throw new AppException(HttpStatus.NOT_FOUND, MessageKey.CV_NOT_FOUND);
        }
        try {
            String name = "Portfolio-" + ascii(s.getFirstName()) + "-" + ascii(s.getLastName()) + ".pdf";
            return new PortfolioFile(cloudStorage.downloadFile(s.getPortfolioFilePath()), name);
        } catch (IOException e) {
            throw new AppException(HttpStatus.NOT_FOUND, MessageKey.CV_NOT_FOUND);
        }
    }

    @Transactional(readOnly = true)
    public PortfolioFile myPortfolioFile(UUID studentId) {
        return portfolioFile(student(studentId));
    }

    public static Links links(Student s) {
        return new Links(s.getGithubUrl(), s.getPortfolioUrl(), s.getPortfolioFilePath() != null);
    }

    /** Adresse https valide (PortfolioUrl), ou null si vide. http:// refusé (« https obligatoire »). */
    static String https(String raw, MessageKey invalid) {
        String value;
        try {
            value = PortfolioUrl.normalize(raw).orElse(null);
        } catch (IllegalArgumentException e) {
            throw new AppException(HttpStatus.BAD_REQUEST, invalid);
        }
        if (value != null && !value.toLowerCase(Locale.ROOT).startsWith("https://")) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.LINK_HTTPS_REQUIRED);
        }
        return value;
    }

    static boolean isGithub(String url) {
        String v = url.toLowerCase(Locale.ROOT);
        return (v.startsWith("https://github.com/") || v.startsWith("https://www.github.com/"))
                && v.replaceFirst("^https://(www\\.)?github\\.com/", "").replace("/", "").length() > 0;
    }

    private static boolean isPdf(MultipartFile file) {
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        return "application/pdf".equalsIgnoreCase(file.getContentType()) || name.endsWith(".pdf");
    }

    private static String ascii(String v) {
        return v == null ? "" : java.text.Normalizer.normalize(v, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").replaceAll("[^A-Za-z0-9]+", "");
    }

    private Student writable(UUID id) {
        Student s = student(id);
        if (s.isAnonymized()) {
            throw new AppException(HttpStatus.FORBIDDEN, MessageKey.ACCOUNT_ALREADY_ANONYMIZED);
        }
        return s;
    }

    private Student student(UUID id) {
        return studentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.STUDENT_NOT_FOUND));
    }
}
