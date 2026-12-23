package com.itic.paris.platform.company;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.alerts.repository.OfferProgramLinkRepository;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Admin;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.jobboard.model.ContractType;
import com.itic.paris.platform.jobboard.model.JobOffer;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.notification.OfferMail;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.6 (étape 2) : dépôt d'offre direct par une entreprise avec un accès valable, formulaire complet (type de
 * contrat, rythme, télétravail, missions, profil, rémunération, plusieurs formations), « Je ne sais pas, l'équipe
 * choisira », suggestions de formations par mots-clés, types de contrat actifs, délai de relecture réglable.
 * Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanySpaceLot156IntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CompanySpaceCompanyRepository companyRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private CompanySpaceProgramRepository programRepository;
    @Autowired private JobOfferRepository jobOfferRepository;
    @Autowired private ContractTypeRepository contractTypeRepository;
    @Autowired private OfferProgramLinkRepository linkRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Admin admin;
    private Advisor advisor;

    @BeforeEach
    void setUp() {
        admin = save(new Admin(), "admin.lot156@itic.fr", "Alice", "Monument", RoleEnum.ADMIN);
        advisor = save(new Advisor(), "conseiller.lot156@itic.fr", "Nadia", "Monument", RoleEnum.ADVISOR);
    }

    // ─── Dépôt d'offre direct (accès valable) ─────────────────────────────────────────

    @Test
    @DisplayName("Dépôt direct : sans accès 403 ; champ obligatoire manquant 400 ; complet : offre en attente confirmée avec tous les champs et 2 formations, valideurs prévenus, e-mail « bien reçue » avec le délai de relecture, rien publié")
    void directDepositNeedsAccessAndFullForm() throws Exception {
        long published = jobOfferRepository.count();
        deposit(null, depositForm()).andExpect(status().isForbidden());
        Cookie cookie = access("rh@monument-fictive.test", "Monument Fictive", "Iris Lebrun");
        clearInvocations(emailService);

        Map<String, Object> noContract = depositForm();
        noContract.remove("contractTypeId");
        deposit(cookie, noContract).andExpect(status().isBadRequest());
        Map<String, Object> noProgram = depositForm();
        noProgram.put("programSlugs", List.of());
        deposit(cookie, noProgram).andExpect(status().isBadRequest());
        Map<String, Object> badRemote = depositForm();
        badRemote.put("remoteWork", "SUR_LA_LUNE");
        deposit(cookie, badRemote).andExpect(status().isBadRequest());
        // Corrections du 22/12 : adresse de candidature obligatoire.
        Map<String, Object> noApplyEmail = depositForm();
        noApplyEmail.remove("applyEmail");
        deposit(cookie, noApplyEmail).andExpect(status().isBadRequest());
        Map<String, Object> badRouting = depositForm();
        badRouting.put("candidateRouting", "PIGEON");
        deposit(cookie, badRouting).andExpect(status().isBadRequest());
        assertThat(offerRepository.findAll()).isEmpty();

        deposit(cookie, depositForm()).andExpect(status().isAccepted());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.getStatus()).isEqualTo(CompanySpaceOffer.Status.PENDING);
        assertThat(offer.getConfirmedAt()).isNotNull();
        assertThat(offer.getStudent()).isNull();
        assertThat(offer.getTitle()).isEqualTo("Alternant(e) assistant(e) RH");
        assertThat(offer.getRhythm()).isEqualTo("3 semaines entreprise / 1 semaine école");
        assertThat(offer.getRemoteWork()).isEqualTo("HYBRID");
        assertThat(offer.getMissions()).contains("Gestion administrative");
        assertThat(offer.getCandidateProfile()).contains("Rigueur");
        assertThat(offer.getSalary()).isEqualTo("Grille alternance + tickets restaurant");
        assertThat(offer.getApplyEmail()).isEqualTo("candidatures@monument-fictive.test");
        // Choix absent (ancienne version du site) : traité comme un envoi direct à l'entreprise.
        assertThat(offer.getCandidateRouting()).isNull();
        assertThat(offer.getContractType().getLabel()).isEqualTo("Alternance");
        assertThat(offer.getPrograms()).extracting(CompanySpaceProgram::getSlug)
                .containsExactlyInAnyOrder("bach-rh", "bts-gpme1a");
        assertThat(offer.getProgram()).isNotNull();
        assertThat(offer.isProgramsUnknown()).isFalse();
        // Valideurs prévenus, entreprise remerciée avec le délai annoncé, rien publié ni envoyé aux étudiants.
        verify(emailService).sendCompanySpaceOfferMail(eq(advisor.getEmail()),
                eq("Offre à valider : Alternant(e) assistant(e) RH (Monument Fictive)"), any(OfferMail.class));
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@monument-fictive.test"),
                eq("Votre offre est bien reçue : Alternant(e) assistant(e) RH"),
                argThat(m -> m.paragraphs().stream().anyMatch(p -> p.contains("2 jours ouvrés"))));
        assertThat(jobOfferRepository.count()).isEqualTo(published);
    }

    @Test
    @DisplayName("« Je ne sais pas, l'équipe choisira » : dépôt accepté sans formation ; validation refusée (400) tant que l'équipe n'en a pas choisi ; après ajout de 2 formations au back-office, publiée et rattachée aux 2")
    void programsUnknownRequiresTeamChoiceBeforePublication() throws Exception {
        Cookie cookie = access("rh@nuit-fictive.test", "Nuit Fictive", "Hugo Marchand");
        Map<String, Object> form = depositForm();
        form.put("programSlugs", List.of());
        form.put("programsUnknown", true);
        deposit(cookie, form).andExpect(status().isAccepted());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.isProgramsUnknown()).isTrue();
        assertThat(offer.getPrograms()).isEmpty();
        assertThat(offer.getProgram()).isNull();

        // Publication sans formation : 400, rien n'est publié.
        Map<String, Object> approve = new LinkedHashMap<>();
        approve.put("applyEmail", "candidatures@nuit-fictive.test");
        perform(post("/company-space/offers/" + offer.getId() + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(approve)), advisor).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.messageKey").value("company-space-program-required"));
        assertThat(offerRepository.findById(offer.getId()).orElseThrow().getStatus())
                .isEqualTo(CompanySpaceOffer.Status.PENDING);

        // L'équipe choisit 2 formations (modification avant validation), puis publie.
        UUID rh = programRepository.findBySlug("bach-rh").orElseThrow().getId();
        UUID gpme = programRepository.findBySlug("bts-gpme1a").orElseThrow().getId();
        perform(put("/company-space/offers/" + offer.getId()).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("programIds", List.of(rh, gpme)))), advisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.programsUnknown").value(false));
        perform(post("/company-space/offers/" + offer.getId() + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(approve)), advisor).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();

        CompanySpaceOffer approved = offerRepository.findById(offer.getId()).orElseThrow();
        JobOffer job = jobOfferRepository.findById(approved.getJobOffer().getId()).orElseThrow();
        assertThat(linkRepository.findByOffer(job.getId())).extracting(l -> l.getId().getProgramId())
                .containsExactlyInAnyOrder(rh, gpme);
        // La description publiée reprend les nouveaux champs du poste.
        assertThat(job.getDescription()).contains("Gestion administrative")
                .contains("Profil recherché :").contains("Rythme : 3 semaines entreprise / 1 semaine école")
                .contains("Lieu de travail : Télétravail possible").contains("Rémunération : ")
                .contains("Formation(s) visée(s) : ");
        assertThat(job.getEmailCandidature()).isEqualTo("candidatures@nuit-fictive.test");
    }

    @Test
    @DisplayName("Présélection par ITIC Paris : l'offre publiée porte l'adresse de l'école, jamais celle de l'entreprise, qui reste connue de l'équipe ; e-mail de publication adapté")
    void schoolRoutingPublishesSchoolAddress() throws Exception {
        Cookie cookie = access("rh@relais-fictive.test", "Relais Fictive", "Hugo Marchand");
        Map<String, Object> form = depositForm();
        form.put("candidateRouting", "SCHOOL");
        form.put("applyEmail", "profils@relais-fictive.test");
        deposit(cookie, form).andExpect(status().isAccepted());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        assertThat(offer.isSchoolRouted()).isTrue();
        // La file du back-office propose l'adresse de l'école : celle des Réglages, sinon celle du valideur connecté.
        String queue = perform(get("/company-space/offers"), advisor).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].candidateRouting").value("SCHOOL"))
                .andReturn().getResponse().getContentAsString();
        String school = com.jayway.jsonpath.JsonPath.read(queue, "$.data.schoolEmail");
        assertThat(school).isNotBlank().doesNotContain("relais-fictive");
        clearInvocations(emailService);

        perform(post("/company-space/offers/" + offer.getId() + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content("{}"), advisor).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer approved = offerRepository.findById(offer.getId()).orElseThrow();
        assertThat(approved.getApplyEmail()).isEqualTo("profils@relais-fictive.test");
        JobOffer job = jobOfferRepository.findById(approved.getJobOffer().getId()).orElseThrow();
        assertThat(job.getEmailCandidature()).isEqualTo(school);
        assertThat(job.getDescription()).contains("présélection par le Pôle Entreprises").doesNotContain("relais-fictive");
        verify(emailService).sendCompanySpaceOfferMail(eq("rh@relais-fictive.test"),
                eq("Votre offre est publiée : Alternant(e) assistant(e) RH"),
                argThat(m -> m.paragraphs().stream().anyMatch(p -> p.contains("présélectionne les candidats"))));
    }

    @Test
    @DisplayName("Envoi direct choisi : l'offre publiée porte l'adresse de candidature de l'entreprise")
    void directRoutingPublishesCompanyAddress() throws Exception {
        Cookie cookie = access("rh@direct-fictive.test", "Direct Fictive", "Hugo Marchand");
        Map<String, Object> form = depositForm();
        form.put("candidateRouting", "DIRECT");
        deposit(cookie, form).andExpect(status().isAccepted());
        CompanySpaceOffer offer = offerRepository.findAll().get(0);
        perform(post("/company-space/offers/" + offer.getId() + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content("{}"), advisor).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer approved = offerRepository.findById(offer.getId()).orElseThrow();
        assertThat(jobOfferRepository.findById(approved.getJobOffer().getId()).orElseThrow().getEmailCandidature())
                .isEqualTo("candidatures@monument-fictive.test");
    }

    @Test
    @DisplayName("Types de contrat proposés : Alternance, puis Stage, puis les autres ; jamais « Inconnu »")
    void contractTypesOrder() throws Exception {
        String body = publicCall(get("/public/entreprise/types-de-contrat")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<String> labels = com.jayway.jsonpath.JsonPath.read(body, "$.data[*].label");
        assertThat(labels).startsWith("Alternance", "Stage").doesNotContain("Inconnu").hasSizeGreaterThan(2);
        assertThat(labels.subList(2, labels.size())).isSortedAccordingTo(String.CASE_INSENSITIVE_ORDER);
    }

    @Test
    @DisplayName("Formulaire d'accès (sans accès encore) : les nouveaux champs du poste et plusieurs formations partent avec la demande et se retrouvent sur l'offre confirmée à l'ouverture du lien")
    void accessFormCarriesFullOfferFields() throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "OFFER");
        form.put("company", "Aube Fictive");
        form.put("contactName", "Léa Dupuis");
        form.put("email", "rh@aube-fictive.test");
        form.put("termsAccepted", true);
        form.put("offerTitle", "Assistant(e) de gestion PME");
        form.put("offerProgramSlugs", List.of("bts-gpme1a", "bach-rh"));
        form.put("offerStartDate", LocalDate.now().plusMonths(1).toString());
        form.put("offerLocation", "Paris 12e");
        form.put("offerContractTypeId", alternance());
        form.put("offerRhythm", "2 jours école / 3 jours entreprise");
        form.put("offerRemote", "ONSITE");
        form.put("offerMissions", "Facturation, relances, suivi des dossiers.");
        form.put("offerProfile", "Organisation et bon relationnel.");
        form.put("offerSalary", "Grille légale");
        String raw = submitAndCaptureToken(form);
        CompanySpaceOffer pending = offerRepository.findAll().get(0);
        assertThat(pending.getConfirmedAt()).isNull();

        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer offer = offerRepository.findById(pending.getId()).orElseThrow();
        assertThat(offer.getConfirmedAt()).isNotNull();
        assertThat(offer.getPrograms()).extracting(CompanySpaceProgram::getSlug)
                .containsExactlyInAnyOrder("bts-gpme1a", "bach-rh");
        assertThat(offer.getProgram().getSlug()).isEqualTo("bts-gpme1a");
        assertThat(offer.getContractType().getLabel()).isEqualTo("Alternance");
        assertThat(offer.getRhythm()).isEqualTo("2 jours école / 3 jours entreprise");
        assertThat(offer.getRemoteWork()).isEqualTo("ONSITE");
        assertThat(offer.getMissions()).contains("Facturation");
        assertThat(offer.getCandidateProfile()).contains("Organisation");
        assertThat(offer.getSalary()).isEqualTo("Grille légale");
    }

    // ─── Suggestions de formations ────────────────────────────────────────────────────

    @Test
    @DisplayName("Suggestions : mots-clés des formations (§19) cherchés dans l'intitulé et le texte ; au plus 3, la plus pertinente d'abord ; jamais une formation masquée")
    void suggestionsUseProgramKeywords() throws Exception {
        // Mots-clés fictifs, absents des formations semées : le test ne dépend pas de leurs mots-clés réels.
        CompanySpaceProgram rh = programRepository.findBySlug("bach-rh").orElseThrow();
        rh.setOfferKeywords("zorglubologie|plumologie avancee");
        CompanySpaceProgram gpme = programRepository.findBySlug("bts-gpme1a").orElseThrow();
        gpme.setOfferKeywords("comptagestion fictive|quotidien zorglubien");
        CompanySpaceProgram hidden = programRepository.findBySlug("bts-ndrc1a").orElseThrow();
        hidden.setOfferKeywords("zorglubologie");
        hidden.setVisible(false);
        programRepository.saveAll(List.of(rh, gpme, hidden));
        entityManager.flush();

        String body = publicCall(post("/public/entreprise/offres/suggestions").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of(
                        "title", "Chargé(e) de zorglubologie et de plumologie avancée en alternance",
                        "text", "Vous appuierez l'équipe sur la comptagestion fictive et le quotidien zorglubien."))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<String> slugs = JsonPath.read(body, "$.data[*].slug");
        assertThat(slugs).startsWith("bach-rh").contains("bts-gpme1a").doesNotContain("bts-ndrc1a");
        assertThat(slugs).hasSizeLessThanOrEqualTo(3);
        List<Integer> scores = JsonPath.read(body, "$.data[*].score");
        assertThat(scores.get(0)).isGreaterThanOrEqualTo(scores.get(scores.size() - 1));
    }

    // ─── Types de contrat et délai de relecture ───────────────────────────────────────

    @Test
    @DisplayName("Types de contrat : la liste publique ne contient que les types actifs (jamais en dur côté site)")
    void publicContractTypesListsOnlyActiveOnes() throws Exception {
        ContractType off = new ContractType();
        off.setLabel("Type éteint lot 15.6");
        off.setActive(false);
        contractTypeRepository.save(off);
        entityManager.flush();

        String body = publicCall(get("/public/entreprise/types-de-contrat")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<String> labels = JsonPath.read(body, "$.data[*].label");
        assertThat(labels).contains("Alternance").doesNotContain("Type éteint lot 15.6");
    }

    @Test
    @DisplayName("Délai de relecture : « 2 jours ouvrés » par défaut, réglable au back-office (vide : retour au défaut), annoncé dans les textes publics")
    void reviewDelayIsConfigurable() throws Exception {
        String texts = publicCall(get("/public/entreprise/annuaire")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<String>read(texts, "$.data.texts.offerReviewDelay")).isEqualTo("2 jours ouvrés");

        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("offerReviewDelayText", "48 heures"))), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offerReviewDelay").value("48 heures"));
        texts = publicCall(get("/public/entreprise/annuaire")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<String>read(texts, "$.data.texts.offerReviewDelay")).isEqualTo("48 heures");

        perform(put("/company-space/settings").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("offerReviewDelayText", ""))), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offerReviewDelay").value("2 jours ouvrés"));
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private Map<String, Object> depositForm() {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", "Alternant(e) assistant(e) RH");
        form.put("programSlugs", List.of("bach-rh", "bts-gpme1a"));
        form.put("contractTypeId", alternance());
        form.put("rhythm", "3 semaines entreprise / 1 semaine école");
        form.put("startDate", LocalDate.now().plusMonths(2).toString());
        form.put("location", "Paris 11e");
        form.put("remoteWork", "HYBRID");
        form.put("missions", "Gestion administrative du personnel et appui au recrutement.");
        form.put("candidateProfile", "Rigueur, discrétion, aisance rédactionnelle.");
        form.put("salary", "Grille alternance + tickets restaurant");
        form.put("applyEmail", "Candidatures@monument-fictive.test");
        return form;
    }

    private ResultActions deposit(Cookie cookie, Map<String, Object> form) throws Exception {
        MockHttpServletRequestBuilder request = post("/public/entreprise/offres/deposer")
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(form));
        return publicCall(cookie == null ? request : request.cookie(cookie));
    }

    /** Entreprise avec un accès valable : formulaire « profils », lien ouvert, cookie. */
    private Cookie access(String email, String company, String contactName) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        String raw = submitAndCaptureToken(form);
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        assertThat(companyRepository.findByEmail(email)).isPresent();
        return new Cookie(CompanyAccessCookie.NAME, raw);
    }

    private String submitAndCaptureToken(Map<String, Object> form) throws Exception {
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(form.get("email").toString()), any(), any(),
                link.capture(), any(), any(), any());
        String last = link.getAllValues().get(link.getAllValues().size() - 1);
        return last.replaceAll(".*#jeton=([^&]+)$", "$1");
    }

    private UUID alternance() {
        return contractTypeRepository.findByLabel("Alternance").orElseThrow().getId();
    }

    private static String nextIp() {
        return "10.97." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
    }

    private ResultActions publicCall(MockHttpServletRequestBuilder request) throws Exception {
        String ip = nextIp();
        return mockMvc.perform(request.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user) throws Exception {
        CustomUserDetails details = CustomUserDetails.builder()
                .id(user.getId()).email(user.getEmail()).role(user.getRole()).lang("fr").mustChangePassword(false).build();
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtAuthProvider.createToken(details).get("token")));
    }

    private <T extends User> T save(T user, String email, String firstName, String lastName, RoleEnum role) {
        user.setEmail(email);
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setPassword(passwordEncoder.encode("Password123!"));
        user.setEmailVerified(true);
        user.setRole(roleRepository.findByName(role));
        user.setActive(true);
        return userRepository.save(user);
    }
}
