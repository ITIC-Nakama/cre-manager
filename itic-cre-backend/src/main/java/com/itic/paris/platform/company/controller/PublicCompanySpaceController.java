package com.itic.paris.platform.company.controller;

import com.itic.paris.platform.company.service.CompanyAccessCookie;
import org.springframework.dao.DataIntegrityViolationException;
import com.itic.paris.platform.company.service.CompanyAccessService;
import com.itic.paris.platform.company.service.CompanyAccessService.AccessForm;
import com.itic.paris.platform.company.service.CompanyAccessService.AccessInfo;
import com.itic.paris.platform.company.service.CompanyAccessService.Opened;
import com.itic.paris.platform.company.service.CompanyLookupService;
import com.itic.paris.platform.company.service.CompanyLookupService.CompanyMatch;
import com.itic.paris.platform.company.service.CompanySpaceFeature;
import com.itic.paris.platform.company.service.CompanySpaceService;
import com.itic.paris.platform.company.service.CompanySpaceService.CvFile;
import com.itic.paris.platform.company.service.CompanySpaceService.Directory;
import com.itic.paris.platform.company.service.CompanySpaceService.FullProfile;
import com.itic.paris.platform.company.service.CompanySpaceService.ProgramPage;
import com.itic.paris.platform.company.service.CompanySpaceService.RequestForm;
import com.itic.paris.platform.shared.ratelimit.ClientIpResolver;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

/**
 * Espace entreprise, sans connexion. Toutes les réponses portent « X-Robots-Tag: noindex » (jamais dans les moteurs
 * de recherche) ; « cle » = clé du lien privé, exigée seulement si l'accès par lien privé est activé.
 */
@RestController
@RequestMapping("/public/entreprise")
@RequiredArgsConstructor
@Tag(name = "Espace entreprise (public)", description = "Annuaire des CV pour les entreprises, sans connexion")
public class PublicCompanySpaceController {

    private static final String NOINDEX = "noindex, nofollow, noarchive";

    private final CompanySpaceService service;
    private final com.itic.paris.platform.company.service.CompanySpaceSettingsService settingsService;
    private final CompanySpaceFeature feature;
    private final CompanyAccessService accessService;
    private final CompanyLookupService lookupService;
    private final CompanyAccessCookie accessCookie;
    private final com.itic.paris.platform.company.service.CompanyOfferService offerService;
    private final com.itic.paris.platform.company.service.CompanyForumService forumService;
    private final com.itic.paris.platform.company.service.CompanyContactService contactService;

    /** Lot 15.2 : corps de POST /acces/ouvrir (jeton du lien reçu par e-mail). */
    public record OpenRequest(String token) {
    }

    @GetMapping("/annuaire")
    @Operation(summary = "Annuaire : niveaux → domaines → formations, avec le nombre de CV, et les textes de l'accueil")
    public ResponseEntity<Directory> directory(@RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(service.directory(key, ClientIpResolver.resolve(request)));
    }

    @GetMapping("/formations/{slug}")
    @Operation(summary = "Page d'une formation : cartes anonymisées (initiales, formation, rythme, début, zone, 3 compétences)")
    public ResponseEntity<ProgramPage> program(@PathVariable String slug, @RequestParam(name = "cle", required = false) String key,
                                               HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(service.programPage(slug, key, ClientIpResolver.resolve(request)));
    }

    @GetMapping("/cv/{token}")
    @Operation(summary = "PDF d'un CV par lien signé (telechargement=true : fichier à enregistrer)")
    public ResponseEntity<InputStreamResource> cv(@PathVariable String token,
                                                  @RequestParam(name = "cle", required = false) String key,
                                                  @RequestParam(name = "telechargement", defaultValue = "false") boolean download,
                                                  HttpServletRequest request) {
        feature.requirePublicAccess();
        CvFile file = service.openCv(token, key, ClientIpResolver.resolve(request), accessCookie.read(request));
        ContentDisposition disposition = (download ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(file.fileName(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .header("X-Robots-Tag", NOINDEX)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_PDF)
                .body(new InputStreamResource(file.content()));
    }

    @GetMapping("/formations/{slug}/candidats/{studentId}/photo")
    @Operation(summary = "Corrections du 22/12 : photo d'une carte candidat (nette si l'entreprise a proposé une offre, sinon réduite à quelques pixels)")
    public ResponseEntity<byte[]> candidatePhoto(@PathVariable String slug, @PathVariable UUID studentId,
                                                 @RequestParam(name = "cle", required = false) String key,
                                                 HttpServletRequest request) {
        feature.requirePublicAccess();
        CompanySpaceService.CandidatePhoto photo = service.candidatePhoto(slug, studentId, key, ClientIpResolver.resolve(request),
                accessCookie.read(request));
        return ResponseEntity.ok()
                .header("X-Robots-Tag", NOINDEX)
                .header("X-Photo-Sharp", Boolean.toString(photo.sharp()))
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.IMAGE_JPEG)
                .body(photo.jpeg());
    }

    @PostMapping("/demandes")
    @Operation(summary = "« Ce profil m'intéresse » / « Contactez-nous » : demande d'une entreprise (limitée, avec champ piège)")
    public ResponseEntity<Void> request(@RequestBody RequestForm form, @RequestParam(name = "cle", required = false) String key,
                                        HttpServletRequest request) {
        feature.requirePublicAccess();
        service.submitRequest(form, key, ClientIpResolver.resolve(request), accessCookie.read(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    // ─── Lot 15.2 : accès aux profils complets ────────────────────────────────────────

    @GetMapping("/profils/{studentId}")
    @Operation(summary = "Profil complet d'un candidat (accès entreprise requis, consultation enregistrée)")
    public ResponseEntity<FullProfile> profile(@PathVariable UUID studentId, @RequestParam(name = "formation") String slug,
                                               @RequestParam(name = "cle", required = false) String key,
                                               HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(service.fullProfile(slug, studentId, key, ClientIpResolver.resolve(request), accessCookie.read(request)));
    }

    @PostMapping("/offres")
    @Operation(summary = "Lot 15.3 : « Proposer une offre à ce candidat » (accès entreprise requis ; validée par l'équipe avant tout envoi)")
    public ResponseEntity<Void> proposeOffer(@RequestBody com.itic.paris.platform.company.service.CompanyOfferService.ProposeForm form,
                                             @RequestParam(name = "cle", required = false) String key,
                                             HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        offerService.propose(accessService.require(accessCookie.read(request)), form, ClientIpResolver.resolve(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    // ─── Lot 15.8 : « Ce profil m'intéresse » à deux onglets (accès entreprise requis) ──

    @PostMapping("/rendez-vous")
    @Operation(summary = "Lot 15.8 : demande de rendez-vous avec un talent, organisée par le Pôle Entreprises (1 à 3 créneaux)")
    public ResponseEntity<Void> requestMeeting(
            @RequestBody com.itic.paris.platform.company.service.CompanyContactService.MeetingForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        contactService.requestMeeting(accessService.require(accessCookie.read(request)), form, ClientIpResolver.resolve(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    @PostMapping("/messages-etudiant")
    @Operation(summary = "Lot 15.8 : message direct à un talent (Messages côté talent, alerte e-mail, copie au Pôle Entreprises ; 10 par jour)")
    public ResponseEntity<Void> messageStudent(
            @RequestBody com.itic.paris.platform.company.service.CompanyContactService.DirectMessageForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        contactService.sendDirectMessage(accessService.require(accessCookie.read(request)), form, ClientIpResolver.resolve(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    // ─── Lot 15.9 : GitHub et portfolio du talent (accès requis, ouvertures enregistrées) ──

    public record LinkForm(String slug, UUID studentId, String kind) {
    }

    @PostMapping("/liens")
    @Operation(summary = "Lot 15.9 : ouvrir le GitHub ou le portfolio d'un talent (enregistré) ; renvoie l'adresse, ou portfolioFile=true")
    public ResponseEntity<CompanySpaceService.LinkTarget> openLink(@RequestBody LinkForm form,
                                                                    @RequestParam(name = "cle", required = false) String key,
                                                                    HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(service.openLink(form.slug(), form.studentId(), form.kind(), key, ClientIpResolver.resolve(request),
                        accessCookie.read(request)));
    }

    @GetMapping("/portfolio/{studentId}")
    @Operation(summary = "Lot 15.9 : portfolio en PDF d'un talent (accès requis, ouverture enregistrée)")
    public ResponseEntity<InputStreamResource> portfolioFile(@PathVariable UUID studentId,
                                                             @RequestParam(name = "formation") String slug,
                                                             @RequestParam(name = "cle", required = false) String key,
                                                             HttpServletRequest request) {
        feature.requirePublicAccess();
        com.itic.paris.platform.portfolio.StudentLinksService.PortfolioFile file = service.openPortfolioFile(slug, studentId, key,
                ClientIpResolver.resolve(request), accessCookie.read(request));
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename(file.fileName(), StandardCharsets.UTF_8).build().toString())
                .cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_PDF)
                .body(new InputStreamResource(file.content()));
    }

    // ─── Lot 15.6 : dépôt d'offre direct ──────────────────────────────────────────────

    @PostMapping("/offres/deposer")
    @Operation(summary = "Lot 15.6 : dépôt d'offre complet par une entreprise qui a un accès valable (circuit de validation §28 inchangé)")
    public ResponseEntity<Void> depositOffer(@RequestBody com.itic.paris.platform.company.service.CompanyOfferService.DepositForm form,
                                             @RequestParam(name = "cle", required = false) String key,
                                             HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        offerService.deposit(accessService.require(accessCookie.read(request)), form, ClientIpResolver.resolve(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    @PostMapping("/offres/suggestions")
    @Operation(summary = "Lot 15.6 : formations suggérées d'après l'intitulé et le texte du poste (mots-clés, sans IA externe)")
    public ResponseEntity<List<com.itic.paris.platform.company.service.CompanyOfferService.ProgramSuggestion>> suggestPrograms(
            @RequestBody com.itic.paris.platform.company.service.CompanyOfferService.SuggestForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(offerService.suggestPrograms(form, ClientIpResolver.resolve(request)));
    }

    @GetMapping("/types-de-contrat")
    @Operation(summary = "Lot 15.6 : types de contrat actifs (liste du formulaire de dépôt, jamais en dur côté site)")
    public ResponseEntity<List<com.itic.paris.platform.company.service.CompanyOfferService.ContractTypeOption>> contractTypes(
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(offerService.activeContractTypes());
    }

    // ─── Lot 15.6 : recherche, « Mes offres », renvoi de lien ──────────────────────────

    @GetMapping("/recherche-candidats")
    @Operation(summary = "Lot 15.6 : « Je cherche… » sur tout l'annuaire — cartes anonymisées, groupées par formation")
    public ResponseEntity<CompanySpaceService.SearchResults> searchCandidates(
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(service.search(query, key, ClientIpResolver.resolve(request)));
    }

    @GetMapping("/mes-offres")
    @Operation(summary = "Lot 15.6 : offres et demandes de l'entreprise de ce navigateur (accès valable requis)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyOfferService.MySpace> myOffers(
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(offerService.mySpace(accessService.require(accessCookie.read(request))));
    }

    @PutMapping("/mes-offres/{id}")
    @Operation(summary = "Lot 15.6 : modification d'une offre par l'entreprise, tant qu'elle est en relecture (sinon 409)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyOfferService.MyOffer> updateMyOffer(
            @PathVariable UUID id,
            @RequestBody com.itic.paris.platform.company.service.CompanyOfferService.DepositForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(offerService.updateMyOffer(accessService.require(accessCookie.read(request)), id, form));
    }

    @PostMapping("/mes-offres/{id}/pourvu")
    @Operation(summary = "Lot 15.6 : « Poste pourvu » — l'entreprise retire elle-même son offre publiée (une seule fois)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyOfferService.MyOffer> markFilled(
            @PathVariable UUID id,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsService.requireAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(offerService.markFilled(accessService.require(accessCookie.read(request)), id));
    }

    @PostMapping("/acces/renvoyer")
    @Operation(summary = "Lot 15.6 : « J'ai déjà un accès » — renvoi d'un lien par e-mail ; réponse identique que l'adresse soit connue ou non")
    public ResponseEntity<Void> resendAccess(
            @RequestBody com.itic.paris.platform.company.service.CompanyAccessService.ResendForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        accessService.resend(form, key, ClientIpResolver.resolve(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    // ─── Lot 15.7 : Forum alternance ────────────────────────────────────────────────────

    @GetMapping("/forum")
    @Operation(summary = "Lot 15.7 : Forum alternance — date, lieu et textes publics (404 si le forum est coupé)")
    public ResponseEntity<com.itic.paris.platform.company.service.CompanyForumService.ForumInfo> forum(
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(forumService.info(key));
    }

    @PostMapping("/forum/inscriptions")
    @Operation(summary = "Lot 15.7 : inscription d'une entreprise au Forum alternance (limitée, avec champ piège)")
    public ResponseEntity<Void> registerForum(
            @RequestBody com.itic.paris.platform.company.service.CompanyForumService.RegisterForm form,
            @RequestParam(name = "cle", required = false) String key, HttpServletRequest request) {
        feature.requirePublicAccess();
        forumService.register(form, key, ClientIpResolver.resolve(request), accessCookie.read(request));
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    @PostMapping("/acces")
    @Operation(summary = "Formulaire à deux choix (poste à pourvoir / voir les profils) : lien d'accès envoyé par e-mail")
    public ResponseEntity<Void> requestAccess(@RequestBody AccessForm form, @RequestParam(name = "cle", required = false) String key,
                                              HttpServletRequest request) {
        feature.requirePublicAccess();
        String ip = ClientIpResolver.resolve(request);
        try {
            accessService.submit(form, key, ip);
        } catch (DataIntegrityViolationException sameEmailAtTheSameTime) {
            // Deux envois simultanés pour une nouvelle adresse : le premier a créé la fiche, le second la retrouve.
            accessService.submit(form, key, ip);
        }
        return ResponseEntity.accepted().header("X-Robots-Tag", NOINDEX).build();
    }

    @PostMapping("/acces/ouvrir")
    @Operation(summary = "Ouverture du lien reçu par e-mail : le navigateur garde l'accès (cookie HttpOnly)")
    public ResponseEntity<AccessInfo> openAccess(@RequestBody OpenRequest body, @RequestParam(name = "cle", required = false) String key,
                                                 HttpServletRequest request, HttpServletResponse response) {
        feature.requirePublicAccess();
        Opened opened = accessService.open(body == null ? null : body.token(), key, ClientIpResolver.resolve(request));
        accessCookie.set(request, response, opened.token(), opened.info().expiresAt());
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore()).body(opened.info());
    }

    @GetMapping("/acces/moi")
    @Operation(summary = "Accès de ce navigateur : entreprise, contact (préremplissage) et fin de validité")
    public ResponseEntity<AccessInfo> myAccess(@RequestParam(name = "cle", required = false) String key,
                                               HttpServletRequest request, HttpServletResponse response) {
        feature.requirePublicAccess();
        settingsAccess(key);
        String token = accessCookie.read(request);
        AccessInfo info = accessService.me(token);
        if (!info.active() && token != null) {
            accessCookie.clear(request, response);
        }
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore()).body(info);
    }

    @PostMapping("/acces/quitter")
    @Operation(summary = "Oublier l'accès sur ce navigateur (le lien reçu par e-mail reste valable)")
    public ResponseEntity<Void> leave(HttpServletRequest request, HttpServletResponse response) {
        feature.requirePublicAccess();
        accessCookie.clear(request, response);
        return ResponseEntity.noContent().header("X-Robots-Tag", NOINDEX).build();
    }

    @GetMapping("/recherche-entreprises")
    @Operation(summary = "Autocomplétion du nom de l'entreprise (API publique Recherche d'entreprises) ; vide si indisponible")
    public ResponseEntity<List<CompanyMatch>> lookup(@RequestParam(name = "q", required = false) String query,
                                                     @RequestParam(name = "cle", required = false) String key,
                                                     HttpServletRequest request) {
        feature.requirePublicAccess();
        settingsAccess(key);
        return ResponseEntity.ok().header("X-Robots-Tag", NOINDEX).cacheControl(CacheControl.noStore())
                .body(lookupService.search(query, ClientIpResolver.resolve(request)));
    }

    private void settingsAccess(String key) {
        settingsService.requireAccess(key);
    }
}
