package com.itic.paris.platform.company.model;

import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.jobboard.model.ContractType;
import com.itic.paris.platform.jobboard.model.JobOffer;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

/**
 * Lot 15.2 : offre déposée par une entreprise (« J'ai un poste à pourvoir »). Toujours créée en attente : rien n'est
 * publié ni envoyé à un étudiant avant la validation par l'équipe (file « Offres à valider » : lot 15.3).
 */
@Getter
@Setter
@Entity
@Table(name = "company_space_offers")
public class CompanySpaceOffer {

    public enum Status { PENDING, APPROVED, REFUSED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private CompanySpaceCompany company;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceProgram program;

    @Column(nullable = false, length = 600)
    private String title;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(nullable = false, length = 600)
    private String location;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /**
     * Première ouverture du lien d'accès envoyé à l'adresse du formulaire : l'e-mail est prouvé. Avant, l'offre n'est
     * ni comptée, ni signalée à l'équipe, ni proposée à la validation (n'importe qui peut saisir n'importe quelle adresse).
     */
    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    // ─── Lot 15.3 : description, candidat visé, décision de l'équipe ──────────────────

    /** Description du poste par l'entreprise (facultative), relue et modifiable par l'équipe avant validation. */
    @Column(columnDefinition = "TEXT")
    private String description;

    /** « Proposer une offre à ce candidat » : l'étudiant visé (null : offre pour la formation). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Student student;

    /** Formulaire d'accès : lien envoyé avec l'offre ; seule son ouverture la confirme (null : « Proposer une offre »). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "access_token_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceAccessToken accessToken;

    /** Offre publiée dans « Offres d'emploi » à la validation. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_offer_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private JobOffer jobOffer;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "decided_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User decidedBy;

    /** Motif facultatif du refus, repris dans l'e-mail à l'entreprise. */
    @Column(name = "refusal_reason", columnDefinition = "TEXT")
    private String refusalReason;

    @Column(name = "updated_at")
    private Instant updatedAt;

    // ─── Lot 15.6 : dépôt d'offre direct (formulaire complet) ─────────────────────────

    /** Type de contrat choisi par l'entreprise (liste `contract_types` actifs ; null : offre d'avant le lot 15.6). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "contract_type_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private ContractType contractType;

    /** Rythme (alternance 3 semaines / 1 semaine, temps plein…), texte libre court. */
    @Column(length = 300)
    private String rhythm;

    /** Télétravail : ONSITE, HYBRID ou REMOTE (null : non renseigné). */
    @Column(name = "remote_work", length = 20)
    private String remoteWork;

    @Column(columnDefinition = "TEXT")
    private String missions;

    @Column(name = "candidate_profile", columnDefinition = "TEXT")
    private String candidateProfile;

    /** Rémunération (facultative), texte libre court. */
    @Column(length = 150)
    private String salary;

    /** Adresse de candidature souhaitée (défaut : l'adresse du contact). */
    @Column(name = "apply_email", length = 320)
    private String applyEmail;

    /** Qui reçoit les candidatures (V78) : {@link #ROUTING_SCHOOL} ou {@link #ROUTING_DIRECT} ; null = direct (avant V78). */
    @Column(name = "candidate_routing", length = 20)
    private String candidateRouting;

    /** ITIC Paris présélectionne les candidats et transmet les profils : l'adresse de l'entreprise n'est pas publiée. */
    public static final String ROUTING_SCHOOL = "SCHOOL";
    /** Les étudiants écrivent directement à l'adresse de candidature de l'entreprise. */
    public static final String ROUTING_DIRECT = "DIRECT";

    public boolean isSchoolRouted() {
        return ROUTING_SCHOOL.equals(candidateRouting);
    }

    /** « Je ne sais pas, l'équipe choisira » : l'équipe doit choisir au moins une formation avant la publication. */
    @Column(name = "programs_unknown", nullable = false)
    private boolean programsUnknown;

    /** Étape 3 : « Poste pourvu » demandé par l'entreprise (l'offre publiée est désactivée). */
    @Column(name = "filled_at")
    private Instant filledAt;

    /** Formations visées (plusieurs possibles) ; {@link #program} reste la première, pour compatibilité. */
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "company_space_offer_programs",
            joinColumns = @JoinColumn(name = "offer_id"),
            inverseJoinColumns = @JoinColumn(name = "program_id"))
    private Set<CompanySpaceProgram> programs = new LinkedHashSet<>();
}
