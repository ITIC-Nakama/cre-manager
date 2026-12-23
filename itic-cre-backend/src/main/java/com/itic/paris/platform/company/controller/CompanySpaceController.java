package com.itic.paris.platform.company.controller;

import com.itic.paris.platform.auth.core.security.SecurityContextHelper;
import com.itic.paris.platform.company.service.CompanySpaceAdminService;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.AdminProgram;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.AdminRequest;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.AdminSettings;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.ProgramForm;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.PromotionOverview;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.RequestPage;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.SettingsForm;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.Stats;
import com.itic.paris.platform.company.service.CompanySpaceAdminService.StudentPreference;
import com.itic.paris.platform.company.service.CompanySpaceFeature;
import com.itic.paris.platform.company.service.CompanySpaceService;
import com.itic.paris.platform.company.service.CompanySpaceService.ProgramPage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.shared.local.MessageKey;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.itic.paris.platform.company.service.CompanyAccessService;
import com.itic.paris.platform.company.service.CompanyOfferService;
import com.itic.paris.platform.company.service.CompanyAccessService.AdminCompany;
import com.itic.paris.platform.company.service.CompanyAccessService.AdminView;

/** Back-office de l'Espace entreprise (équipe) et choix de l'étudiant « Apparaître dans l'Espace entreprise ». */
@RestController
@RequiredArgsConstructor
@Tag(name = "Espace entreprise (back-office)", description = "Formations, demandes des entreprises, statistiques, réglages")
public class CompanySpaceController {

    private static final String STAFF = "hasAnyRole('ADVISOR','ADMIN')";

    private final CompanySpaceAdminService adminService;
    private final CompanySpaceService companySpaceService;
    private final CompanySpaceFeature feature;
    private final CompanyAccessService accessService;
    private final CompanyOfferService offerService;
    private final com.itic.paris.platform.company.service.CompanyForumService forumService;

    public record HandledRequest(boolean handled) {
    }

    /** visible, keySkills ou photoVisible absents (null) : inchangés. */
    public record PreferenceRequest(Boolean visible, List<String> keySkills, Boolean photoVisible) {
    }

    @GetMapping("/company-space/programs")
    @PreAuthorize(STAFF)
    @Operation(summary = "Formations de l'annuaire : promotions rattachées, nombre de CV, statistiques sur 30 jours")
    public ResponseEntity<List<AdminProgram>> programs() {
        // Liste des formations : sert aussi aux filtres par formation, à la carte et aux offres (toute l'équipe),
        // quel que soit l'interrupteur de l'Espace entreprise (lot 10).
        return ResponseEntity.ok(adminService.programs());
    }

    @PostMapping("/company-space/programs")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Ajouter une formation (admin)")
    public ResponseEntity<Void> create(@Valid @RequestBody ProgramForm form) {
        feature.requireBackOfficeAccess();
        adminService.createProgram(form);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PutMapping("/company-space/programs/{id}")
    @PreAuthorize(STAFF)
    @Operation(summary = "Modifier une formation (champs absents : inchangés ; promotionIds vide = rattachement par mots-clés)")
    public ResponseEntity<Void> update(@PathVariable UUID id, @Valid @RequestBody ProgramForm form) {
        feature.requireBackOfficeAccess();
        adminService.updateProgram(id, form);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/company-space/promotions")
    @PreAuthorize(STAFF)
    @Operation(summary = "Promotions : étudiants actifs et formations qui les affichent (bandeau des promotions orphelines)")
    public ResponseEntity<List<PromotionOverview>> promotions() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.promotionOverview());
    }

    @DeleteMapping("/company-space/programs/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Retirer une formation (admin)")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        adminService.deleteProgram(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/company-space/programs/{id}/preview")
    @PreAuthorize(STAFF)
    @Operation(summary = "Aperçu de la page publique d'une formation (même masquée ; aucune statistique comptée)")
    public ResponseEntity<ProgramPage> preview(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(companySpaceService.preview(id));
    }

    @GetMapping("/company-space/requests")
    @PreAuthorize(STAFF)
    @Operation(summary = "Demandes des entreprises (status = NEW, HANDLED ou ALL)")
    public ResponseEntity<RequestPage> requests(@RequestParam(defaultValue = "NEW") String status,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.requests(status, page, size));
    }

    @GetMapping("/company-space/requests/new-count")
    @PreAuthorize(STAFF)
    @Operation(summary = "Pastille du menu : demandes nouvelles (count), offres à valider pour un valideur (offersToValidate), demandes d'accès à valider (accessToApprove)")
    public ResponseEntity<Map<String, Long>> newCount() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(Map.of("count", adminService.newRequestCount(),
                "offersToValidate", offerService.pendingCountForCurrentUser(),
                "accessToApprove", accessService.accessRequestCount()));
    }

    @PatchMapping("/company-space/requests/{id}")
    @PreAuthorize(STAFF)
    @Operation(summary = "Marquer une demande comme traitée (ou nouvelle)")
    public ResponseEntity<AdminRequest> handle(@PathVariable UUID id, @RequestBody HandledRequest body) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.setHandled(id, body.handled()));
    }

    /** Lot 15.8 : action sur une demande de rendez-vous. action : CONFIRM (avec slot), CANCEL ou REOPEN. */
    public record MeetingAction(String action, String slot) {
    }

    @PatchMapping("/company-space/requests/{id}/rendez-vous")
    @PreAuthorize(STAFF)
    @Operation(summary = "Lot 15.8 : confirmer un créneau (e-mails à l'entreprise et au talent), annuler, ou rouvrir une demande de rendez-vous")
    public ResponseEntity<AdminRequest> meeting(@PathVariable UUID id, @RequestBody MeetingAction body) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.meetingAction(id, body.action(), body.slot()));
    }

    @GetMapping("/company-space/stats")
    @PreAuthorize(STAFF)
    @Operation(summary = "Statistiques simples, sans aucune donnée sur les visiteurs")
    public ResponseEntity<Stats> stats() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.stats());
    }

    @GetMapping("/company-space/settings")
    @PreAuthorize(STAFF)
    @Operation(summary = "Textes et accès (la clé sert au bouton « Copier le lien »)")
    public ResponseEntity<AdminSettings> settings() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.settings());
    }

    @PutMapping("/company-space/settings")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Modifier les textes, l'adresse prévenue et l'accès par lien privé (admin)")
    public ResponseEntity<AdminSettings> updateSettings(@RequestBody SettingsForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.updateSettings(form));
    }

    @PostMapping("/company-space/settings/regenerate-key")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Nouvelle clé de lien privé : les anciens liens ne marchent plus (admin)")
    public ResponseEntity<AdminSettings> regenerateKey() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(adminService.regenerateKey());
    }

    // ─── Lot 15.2 : entreprises qui ont demandé un accès aux profils ──────────────────

    @GetMapping("/company-space/companies")
    @PreAuthorize(STAFF)
    @Operation(summary = "Entreprises : contact, SIRET, effectif, NAF, IDCC, dernière visite, accès, consultations, offres")
    public ResponseEntity<List<AdminCompany>> companies() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(accessService.companies());
    }

    @GetMapping("/company-space/companies/{id}/views")
    @PreAuthorize(STAFF)
    @Operation(summary = "Consultations d'une entreprise : profils complets et CV ouverts, avec la date")
    public ResponseEntity<List<AdminView>> companyViews(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(accessService.views(id));
    }

    @PostMapping("/company-space/companies/{id}/revoke")
    @PreAuthorize(STAFF)
    @Operation(summary = "Retirer l'accès d'une entreprise : ses liens et son navigateur ne marchent plus (journal d'audit)")
    public ResponseEntity<Map<String, Integer>> revoke(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(Map.of("revoked", accessService.revoke(id)));
    }

    // ─── Lot 15.4 : blocage, demandes d'accès à valider, suppression ──────────────────

    public record BlockRequest(Boolean blocked) {
    }

    /** block : bloquer aussi l'entreprise (elle ne pourra plus redemander d'accès). */
    public record RefuseAccessRequest(String reason, Boolean block) {
    }

    @PutMapping("/company-space/companies/{id}/blocked")
    @PreAuthorize(STAFF)
    @Operation(summary = "Bloquer (plus aucune demande d'accès, liens retirés, offres en attente refusées) ou débloquer une entreprise")
    public ResponseEntity<AdminCompany> block(@PathVariable UUID id, @RequestBody BlockRequest body) {
        feature.requireBackOfficeAccess();
        if (body == null || body.blocked() == null) {
            // Un corps vide ou mal nommé ne doit jamais débloquer une entreprise par défaut.
            throw new AppException(HttpStatus.BAD_REQUEST, MessageKey.INVALID_REQUEST_BODY);
        }
        return ResponseEntity.ok(accessService.setBlocked(id, body.blocked()));
    }

    @DeleteMapping("/company-space/companies/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Supprimer une fiche entreprise (liens, consultations, offres non publiées) à sa demande (admin)")
    public ResponseEntity<Void> deleteCompany(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        accessService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/company-space/blocked-companies")
    @PreAuthorize(STAFF)
    @Operation(summary = "Entreprises bloquées puis supprimées (SIRET et dates ; l'adresse n'est gardée que sous forme d'empreinte)")
    public ResponseEntity<java.util.List<CompanyAccessService.BlockedDeleted>> blockedDeleted() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(accessService.blockedDeleted());
    }

    @DeleteMapping("/company-space/blocked-companies/{id}")
    @PreAuthorize(STAFF)
    @Operation(summary = "Lever le blocage d'une entreprise supprimée (comme « Débloquer » pour une fiche existante)")
    public ResponseEntity<Void> liftBlockedDeleted(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        accessService.liftBlockedDeleted(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/company-space/access-requests")
    @PreAuthorize(STAFF)
    @Operation(summary = "Demandes d'accès en attente de validation par ITIC (réglage « après validation »)")
    public ResponseEntity<CompanyAccessService.AccessQueue> accessRequests() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(accessService.accessRequests());
    }

    @PostMapping("/company-space/access-requests/{id}/approve")
    @PreAuthorize(STAFF)
    @Operation(summary = "Accorder une demande d'accès (valideurs et admins) : le lien part par e-mail (journal d'audit)")
    public ResponseEntity<Void> approveAccess(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        accessService.approveAccess(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/company-space/access-requests/{id}/refuse")
    @PreAuthorize(STAFF)
    @Operation(summary = "Refuser une demande d'accès (valideurs et admins), motif facultatif envoyé à l'entreprise (journal d'audit)")
    public ResponseEntity<Void> refuseAccess(@PathVariable UUID id, @RequestBody(required = false) RefuseAccessRequest body) {
        feature.requireBackOfficeAccess();
        accessService.refuseAccess(id, body == null ? null : body.reason(), body != null && Boolean.TRUE.equals(body.block()));
        return ResponseEntity.noContent().build();
    }

    // ─── Lot 15.3 : offres déposées par les entreprises ───────────────────────────────

    @GetMapping("/company-space/offers")
    @PreAuthorize(STAFF)
    @Operation(summary = "Offres des entreprises : à valider (PENDING, par défaut), validées (APPROVED) ou refusées (REFUSED)")
    public ResponseEntity<CompanyOfferService.Queue> offers(@RequestParam(required = false) String status) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.queue(status));
    }

    @PutMapping("/company-space/offers/{id}")
    @PreAuthorize(STAFF)
    @Operation(summary = "Corriger une offre en attente avant de décider (valideurs ; journal d'audit)")
    public ResponseEntity<CompanyOfferService.AdminOffer> updateOffer(@PathVariable UUID id,
                                                                      @RequestBody CompanyOfferService.EditForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.update(id, form));
    }

    @PostMapping("/company-space/offers/{id}/approve")
    @PreAuthorize(STAFF)
    @Operation(summary = "Valider : publiée dans « Offres d'emploi », candidat visé prévenu, e-mail à l'entreprise (valideurs)")
    public ResponseEntity<CompanyOfferService.AdminOffer> approveOffer(@PathVariable UUID id,
                                                                       @RequestBody CompanyOfferService.ApproveForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.approve(id, form));
    }

    @PostMapping("/company-space/offers/{id}/refuse")
    @PreAuthorize(STAFF)
    @Operation(summary = "Refuser : jamais publiée, e-mail à l'entreprise avec le motif facultatif (valideurs)")
    public ResponseEntity<CompanyOfferService.AdminOffer> refuseOffer(@PathVariable UUID id,
                                                                      @RequestBody(required = false) CompanyOfferService.RefuseForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.refuse(id, form));
    }

    @GetMapping("/company-space/offer-settings")
    @PreAuthorize(STAFF)
    @Operation(summary = "Qui valide les offres (rôles, fonctions, personnes ; vide = toute l'équipe) et plafond par jour")
    public ResponseEntity<CompanyOfferService.OfferSettings> offerSettings() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.offerSettings());
    }

    @PutMapping("/company-space/offer-settings")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Modifier les valideurs des offres et le plafond par jour (admin ; journal d'audit)")
    public ResponseEntity<CompanyOfferService.OfferSettings> updateOfferSettings(
            @RequestBody CompanyOfferService.OfferSettingsForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(offerService.updateOfferSettings(form));
    }

    // ─── Lot 15.7 : Forum alternance ────────────────────────────────────────────────────

    @GetMapping("/company-space/forum")
    @PreAuthorize(STAFF)
    @Operation(summary = "Forum alternance : réglages et liste des inscriptions (équipe)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyForumService.AdminForum> forum() {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(forumService.forum());
    }

    @PutMapping("/company-space/forum/settings")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Modifier le Forum alternance : activer ou couper, date, titre, intro, lieu (admin ; journal d'audit)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyForumService.AdminForum> updateForum(
            @RequestBody com.itic.paris.platform.company.service.CompanyForumService.ForumSettingsForm form) {
        feature.requireBackOfficeAccess();
        return ResponseEntity.ok(forumService.updateSettings(form));
    }

    @DeleteMapping("/company-space/forum/registrations/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Supprimer une inscription au Forum alternance (admin ; journal d'audit)")
    public ResponseEntity<Void> deleteForumRegistration(@PathVariable UUID id) {
        feature.requireBackOfficeAccess();
        forumService.deleteRegistration(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/company-space")
    @PreAuthorize("hasRole('STUDENT')")
    @Operation(summary = "Mon choix : apparaître dans l'Espace entreprise")
    public ResponseEntity<StudentPreference> myPreference() {
        return ResponseEntity.ok(adminService.preference(SecurityContextHelper.currentUserId()));
    }

    @PutMapping("/me/company-space")
    @PreAuthorize("hasRole('STUDENT')")
    @Operation(summary = "Modifier mon choix : apparaître dans l'Espace entreprise")
    public ResponseEntity<StudentPreference> updateMyPreference(@RequestBody PreferenceRequest body) {
        return ResponseEntity.ok(adminService.updatePreference(SecurityContextHelper.currentUserId(), body.visible(),
                body.keySkills(), body.photoVisible()));
    }
}
