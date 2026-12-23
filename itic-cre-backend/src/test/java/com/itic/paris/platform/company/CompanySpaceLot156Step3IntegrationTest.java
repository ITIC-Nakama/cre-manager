package com.itic.paris.platform.company;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.auth.core.webConfig.JWTAuthProvider;
import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Promotion;
import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.dtos.CustomUserDetails;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.PromotionRepository;
import com.itic.paris.platform.auth.repository.RoleRepository;
import com.itic.paris.platform.auth.repository.StudentRepository;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceProgram;
import com.itic.paris.platform.company.repository.CompanySpaceCompanyRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceProgramRepository;
import com.itic.paris.platform.company.service.CompanyAccessCookie;
import com.itic.paris.platform.company.service.CompanyLookupClient;
import com.itic.paris.platform.crm.model.Application;
import com.itic.paris.platform.crm.repository.ApplicationRepository;
import com.itic.paris.platform.crm.repository.ApplicationStatusRepository;
import com.itic.paris.platform.cv.model.CV;
import com.itic.paris.platform.cv.model.CVStatut;
import com.itic.paris.platform.cv.model.CVStatutCode;
import com.itic.paris.platform.cv.repository.CVRepository;
import com.itic.paris.platform.cv.repository.CVStatutRepository;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.jobboard.repository.JobOfferRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lot 15.6 (étape 3) : recherche « Je cherche… » sur tout l'annuaire (cartes anonymisées, règles §27/§29),
 * page « Mes offres » (isolation entre fiches, modification en relecture seulement, « Poste pourvu »),
 * renvoi d'un lien d'accès (« J'ai déjà un accès », réponse neutre). Données fictives uniquement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "app.company-space.access-rate-limit.per-ip=50",
        "app.company-space.access-rate-limit.per-email=50",
        "app.company-space.access-rate-limit.global=1000"
})
class CompanySpaceLot156Step3IntegrationTest {

    private static final AtomicInteger IP = new AtomicInteger(1);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PromotionRepository promotionRepository;
    @Autowired private CVRepository cvRepository;
    @Autowired private CVStatutRepository cvStatutRepository;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private ApplicationStatusRepository applicationStatusRepository;
    @Autowired private CompanySpaceCompanyRepository companyRepository;
    @Autowired private CompanySpaceOfferRepository offerRepository;
    @Autowired private CompanySpaceProgramRepository programRepository;
    @Autowired private JobOfferRepository jobOfferRepository;
    @Autowired private ContractTypeRepository contractTypeRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JWTAuthProvider jwtAuthProvider;
    @Autowired private EntityManager entityManager;

    @MockitoBean private NotificationEmailService emailService;
    @MockitoBean private JavaMailSender javaMailSender;
    @MockitoBean private ICloudStorage cloudStorage;
    @MockitoBean private CompanyLookupClient lookupClient;

    private Advisor advisor;

    @BeforeEach
    void setUp() {
        advisor = save(new Advisor(), "conseiller.lot156c@itic.fr", "Nadia", "Monument", RoleEnum.ADVISOR);
    }

    // ─── A/B. Recherche « Je cherche… » ────────────────────────────────────────────────

    @Test
    @DisplayName("Recherche : cartes anonymisées groupées par formation ; étudiant masqué, en contrat ou sans CV validé jamais présent ; aucune donnée personnelle ; formation masquée absente ; requête vide : rien")
    void searchReturnsOnlyEligibleAnonymizedCards() throws Exception {
        CompanySpaceProgram program = programRepository.findBySlug("bach-rh").orElseThrow();
        program.setRhythm("Rythme zorglubien 4j/1j");
        programRepository.save(program);
        Promotion promo = promotion("Bachelor RH Zorglub 2026-2027");
        Student visible = student("vera.step3@itic.fr", "Vera", "Zorgvisible", promo, true);
        Student declared = student("karim.step3@itic.fr", "Karim", "Zorgcontrat", promo, true);
        Student optedOut = student("omar.step3@itic.fr", "Omar", "Zorgmasque", promo, true);
        Student notValidated = student("nina.step3@itic.fr", "Nina", "Zorgbrouillon", promo, false);
        contract(declared);
        perform(put("/me/company-space").contentType(MediaType.APPLICATION_JSON).content("{\"visible\":false}"), optedOut)
                .andExpect(status().isOk());
        entityManager.flush();

        String body = publicCall(get("/public/entreprise/recherche-candidats").param("q", "zorglubien"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(body, "$.data.total")).isEqualTo(1);
        assertThat(JsonPath.<List<String>>read(body, "$.data.groups[*].slug")).containsExactly("bach-rh");
        List<Map<String, Object>> cards = JsonPath.read(body, "$.data.groups[0].candidates[*]");
        assertThat(cards).hasSize(1);
        assertThat(cards.get(0)).containsOnlyKeys("id", "name", "initials", "formation", "rhythm", "availability", "zone",
                "skills", "skillsDeclared", "hasGithub", "hasPortfolio", "hasPhoto").containsEntry("name", "Vera Z.").containsEntry("initials", "VZ");
        // §27 : jamais un nom de famille, un e-mail ou un téléphone — ni rien des exclus (lot 15.8 : prénom sur la carte).
        assertThat(body).doesNotContain("Zorgvisible", "vera.step3@itic.fr",
                "Karim", "Zorgcontrat", "Omar", "Zorgmasque", "Nina", "Zorgbrouillon");
        assertThat(visible.getId()).isNotNull();
        assertThat(notValidated.getId()).isNotNull();

        // Lot 15.8 : un mot suffit (« plomberie » ne correspond à rien, « zorglubien » trouve Vera) ; un mot seul
        // étranger ne trouve rien.
        String some = publicCall(get("/public/entreprise/recherche-candidats").param("q", "zorglubien plomberie"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(some, "$.data.total")).isEqualTo(1);
        String none = publicCall(get("/public/entreprise/recherche-candidats").param("q", "plomberie"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(none, "$.data.total")).isZero();

        // Requête vide : rien (pas une liste complète de l'annuaire).
        String empty = publicCall(get("/public/entreprise/recherche-candidats").param("q", "   "))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(empty, "$.data.total")).isZero();

        // Formation masquée (§29) : plus aucune carte, même avec des CV éligibles.
        program.setVisible(false);
        programRepository.save(program);
        entityManager.flush();
        String hidden = publicCall(get("/public/entreprise/recherche-candidats").param("q", "zorglubien"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(hidden, "$.data.total")).isZero();
    }

    // ─── C. Page « Mes offres » ─────────────────────────────────────────────────────────

    @Test
    @DisplayName("Mes offres : chaque fiche ne voit que les siennes (offres et demandes) ; sans accès 403 ; l'offre d'une autre fiche répond 404 (modification comme « Poste pourvu »)")
    void myOffersAreIsolatedPerCompany() throws Exception {
        Cookie a = access("rh@fiche-a.test", "Fiche A Fictive", "Anna Dupont");
        Cookie b = access("rh@fiche-b.test", "Fiche B Fictive", "Boris Martin");
        deposit(a, depositForm("Alternant(e) zorglubologue")).andExpect(status().isAccepted());
        // Demande envoyée avec le cookie de A : rattachée à sa fiche.
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("slug", "bach-rh");
        request.put("company", "Fiche A Fictive");
        request.put("contactName", "Anna Dupont");
        request.put("email", "rh@fiche-a.test");
        request.put("message", "Nous cherchons un profil RH en alternance pour la rentrée.");
        publicCall(post("/public/entreprise/demandes").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(request)).cookie(a)).andExpect(status().isAccepted());
        entityManager.flush();
        UUID offerId = offerRepository.findAll().get(0).getId();

        publicCall(get("/public/entreprise/mes-offres")).andExpect(status().isForbidden());
        String mineA = publicCall(get("/public/entreprise/mes-offres").cookie(a)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<String>>read(mineA, "$.data.offers[*].title"))
                .containsExactly("Alternant(e) zorglubologue");
        assertThat(JsonPath.<String>read(mineA, "$.data.offers[0].status")).isEqualTo("PENDING");
        assertThat(JsonPath.<Boolean>read(mineA, "$.data.offers[0].editable")).isTrue();
        assertThat(JsonPath.<List<String>>read(mineA, "$.data.offers[0].programNames")).isNotEmpty();
        assertThat(JsonPath.<Integer>read(mineA, "$.data.requests.length()")).isEqualTo(1);

        String mineB = publicCall(get("/public/entreprise/mes-offres").cookie(b)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(mineB, "$.data.offers.length()")).isZero();
        assertThat(JsonPath.<Integer>read(mineB, "$.data.requests.length()")).isZero();

        // L'offre de A, vue par B : 404, comme si elle n'existait pas.
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(depositForm("Titre volé par B"))).cookie(b))
                .andExpect(status().isNotFound());
        publicCall(post("/public/entreprise/mes-offres/" + offerId + "/pourvu").cookie(b))
                .andExpect(status().isNotFound());
        assertThat(offerRepository.findById(offerId).orElseThrow().getTitle()).isEqualTo("Alternant(e) zorglubologue");
    }

    @Test
    @DisplayName("Mes offres : modification possible en relecture seulement (après décision : 409) ; « Poste pourvu » retire l'offre publiée (une seule fois, audit)")
    void myOfferEditableUntilDecidedAndFilledOnce() throws Exception {
        Cookie cookie = access("rh@fiche-c.test", "Fiche C Fictive", "Carole Noël");
        deposit(cookie, depositForm("Assistant(e) plumologie")).andExpect(status().isAccepted());
        UUID offerId = offerRepository.findAll().get(0).getId();

        // En relecture : modification acceptée (mêmes règles de validation que le dépôt).
        Map<String, Object> edited = depositForm("Assistant(e) plumologie avancée");
        edited.put("salary", "Grille légale + prime fictive");
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(edited)).cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Assistant(e) plumologie avancée"));
        Map<String, Object> invalid = depositForm("x");
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(invalid)).cookie(cookie)).andExpect(status().isBadRequest());
        // Relecture du 14/12 : champ absent -> 400 propre, jamais un 500 (Set.of refuse null).
        Map<String, Object> sansTeletravail = depositForm("Assistant(e) plumologie encore");
        sansTeletravail.remove("remoteWork");
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(sansTeletravail)).cookie(cookie)).andExpect(status().isBadRequest());
        Map<String, Object> sansMissions = depositForm("Assistant(e) plumologie encore");
        sansMissions.remove("missions");
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(sansMissions)).cookie(cookie)).andExpect(status().isBadRequest());

        // « Poste pourvu » avant publication : 409 (rien à retirer).
        publicCall(post("/public/entreprise/mes-offres/" + offerId + "/pourvu").cookie(cookie))
                .andExpect(status().isConflict());

        // L'équipe valide et publie.
        perform(post("/company-space/offers/" + offerId + "/approve").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("applyEmail", "candidatures@fiche-c.test"))), advisor)
                .andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer approved = offerRepository.findById(offerId).orElseThrow();
        assertThat(approved.getJobOffer().getActive()).isTrue();

        // Décidée : plus de modification (409).
        publicCall(put("/public/entreprise/mes-offres/" + offerId).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(edited)).cookie(cookie)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.messageKey").value("company-space-offer-decided"));

        // « Poste pourvu » : l'offre publiée est retirée, une seule fois.
        publicCall(post("/public/entreprise/mes-offres/" + offerId + "/pourvu").cookie(cookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.filledAt").isNotEmpty())
                .andExpect(jsonPath("$.data.canMarkFilled").value(false));
        entityManager.flush();
        entityManager.clear();
        CompanySpaceOffer filled = offerRepository.findById(offerId).orElseThrow();
        assertThat(filled.getFilledAt()).isNotNull();
        assertThat(jobOfferRepository.findById(filled.getJobOffer().getId()).orElseThrow().getActive()).isFalse();
        publicCall(post("/public/entreprise/mes-offres/" + offerId + "/pourvu").cookie(cookie))
                .andExpect(status().isConflict());
    }

    // ─── D. « J'ai déjà un accès » : renvoi d'un lien ───────────────────────────────────

    @Test
    @DisplayName("Renvoyer un lien : fiche connue, validée et non bloquée : nouveau lien qui fonctionne ; adresse inconnue, fiche jamais validée ou bloquée : même réponse 202, rien n'est envoyé ; plafond par adresse")
    void resendIsNeutralInAllCases() throws Exception {
        // Fiche connue et validée.
        access("rh@renvoi-ok.test", "Renvoi OK Fictive", "Rita Lemoine");
        // Fiche jamais validée (approvedAt null) et fiche bloquée, créées directement.
        CompanySpaceCompany unapproved = company("rh@renvoi-attente.test", "Renvoi Attente Fictive");
        CompanySpaceCompany blocked = company("rh@renvoi-bloquee.test", "Renvoi Bloquée Fictive");
        blocked.setApprovedAt(Instant.now());
        blocked.setBlockedAt(Instant.now());
        companyRepository.saveAll(List.of(unapproved, blocked));
        entityManager.flush();
        clearInvocations(emailService);

        // Cas 1 : fiche connue + validée + non bloquée : nouveau lien envoyé, et il ouvre bien l'accès.
        resend("rh@renvoi-ok.test").andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq("rh@renvoi-ok.test"), any(), any(),
                link.capture(), any(), any(), any());
        String raw = link.getValue().replaceAll(".*#jeton=([^&]+)$", "$1");
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());

        // Cas 2, 3, 4 : adresse inconnue / jamais validée / bloquée : même 202, rien ne part.
        clearInvocations(emailService);
        resend("inconnue@nulle-part.test").andExpect(status().isAccepted());
        resend("rh@renvoi-attente.test").andExpect(status().isAccepted());
        resend("rh@renvoi-bloquee.test").andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceAccessLink(any(), any(), any(), any(), any(), any(), any());

        // Champ piège rempli : ignoré sans erreur.
        Map<String, Object> robot = new LinkedHashMap<>();
        robot.put("email", "rh@renvoi-ok.test");
        robot.put("website", "https://robot.example");
        publicCall(post("/public/entreprise/acces/renvoyer").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(robot))).andExpect(status().isAccepted());
        verify(emailService, never()).sendCompanySpaceAccessLink(any(), any(), any(), any(), any(), any(), any());

        // Adresse invalide : 400 (erreur de saisie, pas une fuite d'information).
        resend("pas-une-adresse").andExpect(status().isBadRequest());

        // Plafond par adresse (3 par jour) : au-delà, même réponse neutre, plus aucun envoi.
        clearInvocations(emailService);
        resend("rh@renvoi-ok.test").andExpect(status().isAccepted());
        resend("rh@renvoi-ok.test").andExpect(status().isAccepted());
        resend("rh@renvoi-ok.test").andExpect(status().isAccepted());
        resend("rh@renvoi-ok.test").andExpect(status().isAccepted());
        verify(emailService, times(2)).sendCompanySpaceAccessLink(eq("rh@renvoi-ok.test"), any(), any(), any(), any(),
                any(), any());
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private ResultActions resend(String email) throws Exception {
        return publicCall(post("/public/entreprise/acces/renvoyer").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("email", email))));
    }

    private CompanySpaceCompany company(String email, String name) {
        CompanySpaceCompany c = new CompanySpaceCompany();
        c.setEmail(email);
        c.setCompanyName(name);
        c.setContactName("Contact Fictif");
        c.setCreatedAt(Instant.now());
        c.setUpdatedAt(Instant.now());
        c.setTermsAcceptedAt(Instant.now());
        return companyRepository.save(c);
    }

    private Map<String, Object> depositForm(String title) {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("title", title);
        form.put("programSlugs", List.of("bach-rh"));
        form.put("contractTypeId", contractTypeRepository.findByLabel("Alternance").orElseThrow().getId());
        form.put("rhythm", "3 semaines entreprise / 1 semaine école");
        form.put("startDate", LocalDate.now().plusMonths(2).toString());
        form.put("location", "Paris 11e");
        form.put("remoteWork", "HYBRID");
        form.put("missions", "Missions fictives de démonstration.");
        form.put("candidateProfile", "Profil fictif de démonstration.");
        form.put("applyEmail", "candidatures@fiche-fictive.test");
        return form;
    }

    private ResultActions deposit(Cookie cookie, Map<String, Object> form) throws Exception {
        return publicCall(post("/public/entreprise/offres/deposer").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form)).cookie(cookie));
    }

    /** Entreprise avec un accès valable : formulaire « profils », lien ouvert, cookie. */
    private Cookie access(String email, String company, String contactName) throws Exception {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("choice", "PROFILES");
        form.put("company", company);
        form.put("contactName", contactName);
        form.put("email", email);
        form.put("termsAccepted", true);
        publicCall(post("/public/entreprise/acces").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(form))).andExpect(status().isAccepted());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendCompanySpaceAccessLink(eq(email), any(), any(), link.capture(),
                any(), any(), any());
        String raw = link.getAllValues().get(link.getAllValues().size() - 1).replaceAll(".*#jeton=([^&]+)$", "$1");
        publicCall(post("/public/entreprise/acces/ouvrir").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + raw + "\"}")).andExpect(status().isOk());
        return new Cookie(CompanyAccessCookie.NAME, raw);
    }

    private Promotion promotion(String name) {
        Promotion p = new Promotion();
        p.setName(name);
        return promotionRepository.save(p);
    }

    private void contract(Student owner) {
        Application app = new Application();
        app.setStudent(owner);
        app.setEntreprise("Entreprise Fictive");
        app.setPoste("Alternant");
        app.setStatus(applicationStatusRepository.findAll().stream()
                .filter(s -> Boolean.TRUE.equals(s.getCompteCommeContrat())).findFirst().orElseThrow());
        app.setStartDate(LocalDate.now().minusDays(10));
        app.setContractVerified(false);
        applicationRepository.save(app);
    }

    private Student student(String email, String firstName, String lastName, Promotion promotion, boolean validated) {
        Student s = save(new Student(), email, firstName, lastName, RoleEnum.STUDENT);
        s.setPromotion(promotion);
        s.setAdvisor(advisor);
        s = studentRepository.save(s);
        CVStatut statut = validated
                ? cvStatutRepository.findByCode(CVStatutCode.VALIDE).orElseThrow()
                : cvStatutRepository.findAllByActifTrueOrderByOrdreAsc().get(0);
        CV cv = new CV();
        cv.setStudent(s);
        cv.setFilePath("cvs/" + s.getId() + "-1.pdf");
        cv.setStatut(statut);
        cvRepository.save(cv);
        return s;
    }

    private static String nextIp() {
        return "10.98." + (IP.get() / 250) + "." + (IP.getAndIncrement() % 250 + 1);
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
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtAuthProvider.createToken(details).get("token")));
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
