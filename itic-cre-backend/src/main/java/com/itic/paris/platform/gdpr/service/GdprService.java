package com.itic.paris.platform.gdpr.service;

import com.itic.paris.platform.audit.model.AuditAction;
import com.itic.paris.platform.audit.service.AuditLogService;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.model.mapper.UserMapper;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.crm.model.Application;
import com.itic.paris.platform.crm.repository.ApplicationRepository;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVCommentaire;
import com.itic.paris.platform.cv.repository.CVCommentaireRepository;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CvDraftRepository;
import com.itic.paris.platform.cv.service.CvPhotoService;
import com.itic.paris.platform.gamification.repository.XPHistoryRepository;
import com.itic.paris.platform.gdpr.dto.GdprDataExportDto;
import com.itic.paris.platform.jobboard.repository.JobApplicationRepository;
import com.itic.paris.platform.messaging.service.ConversationService;
import com.itic.paris.platform.rating.service.StudentRatingService;
import com.itic.paris.platform.mailing.repository.ScheduledMailingRepository;
import com.itic.paris.platform.reclamation.repository.ReclamationRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import com.itic.paris.platform.skill.repository.ArticleReadRepository;
import com.itic.paris.platform.skill.repository.QuizValidationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class GdprService {

    private final UserRepository userRepository;
    private final CVRepository cvRepository;
    private final CVCommentaireRepository cvCommentaireRepository;
    private final CvDraftRepository cvDraftRepository;
    private final CvPhotoService cvPhotoService;
    private final ReclamationRepository reclamationRepository;
    private final ConversationService conversationService;
    private final StudentRatingService studentRatingService;
    private final com.itic.paris.platform.alerts.service.OfferAlertService offerAlertService;
    private final com.itic.paris.platform.company.service.CompanySpaceAdminService companySpaceAdminService;
    private final ScheduledMailingRepository scheduledMailingRepository;
    private final ApplicationRepository applicationRepository;
    private final JobApplicationRepository jobApplicationRepository;
    private final QuizValidationRepository quizValidationRepository;
    private final ArticleReadRepository articleReadRepository;
    private final XPHistoryRepository xpHistoryRepository;
    private final ICloudStorage cloudStorage;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public GdprDataExportDto exportUserData(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.USER_NOT_FOUND));

        GdprDataExportDto.UserProfileData userProfile = GdprDataExportDto.UserProfileData.builder()
                .id(user.getId().toString())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .phoneNumber(user.getPhoneNumber())
                .lang(user.getLang())
                .role(user.getRole() != null ? user.getRole().getName().name() : null)
                .privacyAccepted(user.isPrivacyAccepted())
                .privacyAcceptedAt(user.getPrivacyAcceptedAt())
                .privacyPolicyVersion(user.getPrivacyPolicyVersion())
                .createdAt(user.getCreatedAt())
                .build();

        GdprDataExportDto.CvData cvData = null;
        GdprDataExportDto.CvDraftData cvDraftData = null;
        List<GdprDataExportDto.ApplicationData> crmApplications = List.of();
        List<GdprDataExportDto.JobApplicationData> jobboardApplications = List.of();
        List<GdprDataExportDto.QuizValidationData> quizValidations = List.of();
        List<GdprDataExportDto.ArticleReadData> articlesRead = List.of();
        List<GdprDataExportDto.XpHistoryData> xpHistory = List.of();
        List<GdprDataExportDto.ReclamationData> reclamations = List.of();
        List<GdprDataExportDto.ConversationMessageData> conversation = List.of();
        List<GdprDataExportDto.RatingData> ratings = List.of();
        GdprDataExportDto.CompanySpaceData companySpace = null;

        if (user instanceof Student student) {
            userProfile.setPromotion(student.getPromotion() != null ? student.getPromotion().getName() : null);
            userProfile.setPostalCode(student.getPostalCode());
            userProfile.setAddressLine1(student.getAddressLine1());
            userProfile.setAddressLine2(student.getAddressLine2());
            userProfile.setCity(student.getCity());
            userProfile.setPortfolioUrl(student.getPortfolioUrl());
            userProfile.setXpTotal(student.getXpTotal());

            // CV
            var optionalCv = cvRepository.findByStudentId(student.getId());
            if (optionalCv.isPresent()) {
                CV cv = optionalCv.get();
                List<CVCommentaire> comments = cvCommentaireRepository.findAllByCvIdOrderByCreatedAtDesc(cv.getId());
                cvData = GdprDataExportDto.CvData.builder()
                        .id(cv.getId().toString())
                        .filePath(cv.getFilePath())
                        .statut(cv.getStatut() != null ? cv.getStatut().getNom() : null)
                        .uploadedAt(cv.getUploadedAt())
                        .updatedAt(cv.getUpdatedAt())
                        // Anciens retours deja repris dans la messagerie (V66_2) : ils figurent dans « conversation »,
                        // pas ici une seconde fois. Restent ceux qui n'ont pas ete repris.
                        .commentes(comments.stream().filter(c -> c.getTransferredAt() == null)
                                .map(CVCommentaire::getContenu).collect(Collectors.toList()))
                        .build();
            }

            // Brouillon de l'assistant de CV
            cvDraftData = cvDraftRepository.findByStudentId(student.getId())
                    .map(draft -> GdprDataExportDto.CvDraftData.builder()
                            .templateCode(draft.getTemplateCode().name())
                            .accentColor(draft.getAccentColor())
                            .cvLang(draft.getCvLang())
                            .createdAt(draft.getCreatedAt())
                            .updatedAt(draft.getUpdatedAt())
                            .lastSubmittedAt(draft.getLastSubmittedAt())
                            .content(draft.getData())
                            .build())
                    .orElse(null);

            // CRM Applications
            List<Application> apps = applicationRepository.findByStudentIdOrderByDateCreationDesc(student.getId());
            crmApplications = apps.stream().map(app -> GdprDataExportDto.ApplicationData.builder()
                    .id(app.getId().toString())
                    .entreprise(app.getEntreprise())
                    .poste(app.getPoste())
                    .typeContrat(app.getTypeContrat() != null ? app.getTypeContrat().getLabel() : null)
                    .status(app.getStatus() != null ? app.getStatus().getNom() : null)
                    .lienOffre(app.getLienOffre())
                    .contact(app.getContact())
                    .notes(app.getNotes())
                    .dateCreation(app.getDateCreation())
                    .build()).collect(Collectors.toList());

            // Jobboard Applications
            var jobApps = jobApplicationRepository.findByStudentId(student.getId());
            jobboardApplications = jobApps.stream().map(ja -> GdprDataExportDto.JobApplicationData.builder()
                    .id(ja.getId().toString())
                    .offerTitle(ja.getJobOffer() != null ? ja.getJobOffer().getTitle() : null)
                    .entreprise(ja.getJobOffer() != null ? ja.getJobOffer().getCompany() : null)
                    .dateCandidature(ja.getAppliedAt())
                    .build()).collect(Collectors.toList());

            // Quiz Validations
            var qvList = quizValidationRepository.findAllByStudentId(student.getId());
            quizValidations = qvList.stream().map(qv -> GdprDataExportDto.QuizValidationData.builder()
                    .quizId(qv.getQuiz() != null ? qv.getQuiz().getId().toString() : null)
                    .articleTitle(qv.getQuiz() != null && qv.getQuiz().getArticle() != null ? qv.getQuiz().getArticle().getTitre() : null)
                    .score(qv.getScore())
                    .dateValidation(qv.getDateValidation())
                    .build()).collect(Collectors.toList());

            // Articles Read
            var arList = articleReadRepository.findAllByStudentId(student.getId());
            articlesRead = arList.stream().map(ar -> GdprDataExportDto.ArticleReadData.builder()
                    .articleId(ar.getArticle() != null ? ar.getArticle().getId().toString() : null)
                    .articleTitle(ar.getArticle() != null ? ar.getArticle().getTitre() : null)
                    .dateLecture(ar.getDateLecture())
                    .build()).collect(Collectors.toList());

            // XP History
            var xphList = xpHistoryRepository.findAllByStudentIdOrderByDateAttributionDesc(student.getId());
            xpHistory = xphList.stream().map(xph -> GdprDataExportDto.XpHistoryData.builder()
                    .points(xph.getPoints())
                    .action(xph.getAction() != null ? xph.getAction().name() : null)
                    .description(xph.getDescription())
                    .dateObtention(xph.getDateAttribution())
                    .build()).collect(Collectors.toList());

            // Reclamations
            var reclamationList = reclamationRepository.findByStudentId(student.getId(), Pageable.unpaged()).getContent();
            reclamations = reclamationList.stream().map(r -> GdprDataExportDto.ReclamationData.builder()
                    .id(r.getId().toString())
                    .message(r.getMessage())
                    .status(r.getStatus().name())
                    .dateCreation(r.getDateCreation())
                    .build()).collect(Collectors.toList());

            // Messagerie : le fil avec l'equipe CRE
            conversation = conversationService.exportFor(student.getId());
            ratings = studentRatingService.exportFor(student.getId());
            companySpace = companySpaceAdminService.exportFor(student);
        }

        return GdprDataExportDto.builder()
                .userProfile(userProfile)
                .cv(cvData)
                .cvDraft(cvDraftData)
                .crmApplications(crmApplications)
                .jobboardApplications(jobboardApplications)
                .quizValidations(quizValidations)
                .articlesRead(articlesRead)
                .xpHistory(xpHistory)
                .reclamations(reclamations)
                .conversation(conversation)
                .ratings(ratings)
                .companySpace(companySpace)
                .build();
    }

    public enum DeletionTrigger {
        /** L'utilisateur a lui-meme declenche la suppression (DELETE /gdpr/delete-account). */
        SELF,
        /** Purge automatique planifiee (comptes desactives depuis plus que la duree legale). */
        SCHEDULED_PURGE,
        /** Un admin declenche l'anonymisation au nom de l'etudiant. */
        STAFF_INITIATED
    }

    @Transactional
    public void anonymizeAndDeactivateUser(User user, DeletionTrigger trigger) {
        anonymizeAndDeactivateUser(user, trigger, null);
    }

    @Transactional
    public void anonymizeStudentAsStaff(UUID studentId) {
        UUID currentUserId = SecurityContextHelper.currentUserId();
        User actor = userRepository.findById(currentUserId)
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, MessageKey.NOT_AUTHENTICATED));
        User target = userRepository.findById(studentId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, MessageKey.USER_NOT_FOUND));

        if (UserMapper.roleOf(target) != RoleEnum.STUDENT) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.STAFF_ANONYMIZE_STUDENTS_ONLY);
        }
        if (target.isAnonymized()) {
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.ACCOUNT_ALREADY_ANONYMIZED);
        }

        anonymizeAndDeactivateUser(target, DeletionTrigger.STAFF_INITIATED, actor);
    }

    @Transactional
    public void anonymizeAndDeactivateUser(User user, DeletionTrigger trigger, User staffActor) {
        if (UserMapper.roleOf(user) == RoleEnum.ADMIN) {
            throw new AppException(HttpStatus.FORBIDDEN, MessageKey.ADMIN_CANNOT_BE_DELETED);
        }

        log.info("Démarrage anonymisation RGPD pour l'utilisateur ID: {}", user.getId());

        // Capture l'identite d'origine avant l'anonymisation ci-dessous — une fois le nom/email
        // ecrases, une recherche sur le nom/email de l'etudiant dans le journal d'audit ne trouve
        // plus rien ; la garder dans la description du log permet de retrouver la ligne apres coup.
        String originalIdentity = String.format("%s (%s %s)", user.getEmail(), user.getFirstName(), user.getLastName());

        user.setFirstName("Anonyme");
        user.setLastName("Utilisateur RGPD");
        user.setEmail("deleted_" + user.getId() + "@rgpd.deleted");
        user.setPhoneNumber(null);
        user.setProfilePicture(null);
        user.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setActive(false);
        user.setPrivacyAccepted(false);
        user.setPrivacyAcceptedAt(null);

        if (user instanceof Student student) {
            var cvOptional = cvRepository.findByStudentId(student.getId());
            if (cvOptional.isPresent()) {
                CV cv = cvOptional.get();
                if (cv.getFilePath() != null && !cv.getFilePath().isEmpty()) {
                    try {
                        cloudStorage.deleteFile(cv.getFilePath());
                    } catch (Exception e) {
                        log.warn("Erreur lors de la suppression physique du fichier CV: {}", cv.getFilePath(), e);
                    }
                }
                cvCommentaireRepository.deleteByCvId(cv.getId());
                cvRepository.delete(cv);
            }
            // Le brouillon de l'assistant contient tout le CV en clair : supprime, pas anonymise.
            cvDraftRepository.deleteByStudentId(student.getId());
            // Photo propre au CV : ligne et fichier.
            cvPhotoService.deleteAllFor(student.getId());

            List<Application> apps = applicationRepository.findByStudentIdOrderByDateCreationDesc(student.getId());
            for (Application app : apps) {
                app.setContact(null);
                app.setNotes(null);
                app.setLienOffre(null);
            }
            applicationRepository.saveAll(apps);

            reclamationRepository.deleteAll(
                    reclamationRepository.findByStudentId(student.getId(), Pageable.unpaged()).getContent());

            // Messagerie : le fil de l'etudiant (messages et lectures) est supprime.
            conversationService.deleteAllFor(student.getId());
            // Notes de l'equipe (et ancienne note en etoiles).
            studentRatingService.deleteAllFor(student);
            // E-mails d'offres : plus d'abonnement, traces d'envoi supprimees.
            student.setEmailTargetedOffers(false);
            student.setEmailWeeklyDigest(false);
            // Alertes instantanées (lot 8) : abonnement coupé, file d'envoi de l'étudiant supprimée.
            student.setEmailInstantOffers(false);
            offerAlertService.deleteAllFor(student.getId());
            // Carte des étudiants et adresse (lot 10) : code postal, département et adresse effacés.
            student.setPostalCode(null);
            student.setDepartment(null);
            student.setAddressLine1(null);
            student.setAddressLine2(null);
            student.setCity(null);
            // Portfolio (lot 14) : lien effacé.
            student.setPortfolioUrl(null);
            scheduledMailingRepository.deleteByRecipientId(student.getId());
            // Espace entreprise : retiré de l'annuaire, demandes d'entreprises le concernant supprimées.
            companySpaceAdminService.deleteAllFor(student);
        }

        userRepository.save(user);

        if (trigger == DeletionTrigger.SELF) {
            auditLogService.log(AuditAction.STUDENT_SELF_DELETED_GDPR, user, user.getId(),
                    "Auto-suppression du compte par l'étudiant (RGPD) — Identité d'origine : " + originalIdentity);
        } else if (trigger == DeletionTrigger.STAFF_INITIATED) {
            auditLogService.log(AuditAction.STUDENT_ANONYMIZED_BY_STAFF, staffActor, user.getId(),
                    "Anonymisation déclenchée par " + staffActor.getFirstName() + " " + staffActor.getLastName()
                            + " — Identité d'origine : " + originalIdentity);
        } else {
            auditLogService.log(AuditAction.USER_DEACTIVATED, user, user.getId(),
                    "Anonymisation automatique RGPD (purge légale, compte désactivé depuis trop longtemps) — Identité d'origine : " + originalIdentity);
        }

        log.info("Anonymisation RGPD terminée avec succès pour l'utilisateur ID: {}", user.getId());
    }
}
