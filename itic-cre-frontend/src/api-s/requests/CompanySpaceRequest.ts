import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';

/** Espace entreprise : annuaire public des CV (sans connexion) et back-office de l'équipe. */

export interface CompanySpaceTexts {
    homeTitle: string;
    homeIntro: string | null;
    contactTitle: string;
    contactText: string | null;
    address: string | null;
    phone: string | null;
    warningText: string | null;
    /** Lot 15.4 : conservation des fiches entreprises sans visite (mois), annoncée dans le formulaire d'accès. */
    companyRetentionMonths?: number;
    /** Lot 15.6 : délai de relecture des offres annoncé aux entreprises (réglable, défaut « 2 jours ouvrés »). */
    offerReviewDelay?: string;
}

export interface DirectoryProgram { slug: string; label: string; displayName: string; cvCount: number }
export interface DirectoryDomain { domain: string; programs: DirectoryProgram[] }
export interface DirectoryLevel { level: 'BTS' | 'BACHELOR' | 'MASTERE'; domains: DirectoryDomain[] }
/** levelColors (lot 15.1) : couleur de chaque niveau (#rrggbb), réglable dans le back-office. */
export interface CompanyDirectory { texts: CompanySpaceTexts; levels: DirectoryLevel[]; levelColors?: Record<string, string> }

/**
 * Lot 15.2 : carte anonymisée, montrée à tous sans identification. Le serveur n'envoie ni nom, ni CV, ni portfolio,
 * ni contact : initiales, formation, rythme, date de début possible, zone (département) et 3 compétences clés.
 */
export interface CompanyCandidate {
    id: string;
    /** Lot 15.8 (point 4) : « Inès B. » — prénom et initiale du nom. */
    name: string;
    /** « IB » : pastille de la carte. */
    initials: string;
    formation: string;
    rhythm: string | null;
    availability: string | null;
    /** « Paris (75) » : le département, jamais la ville. */
    zone: string | null;
    skills: string[];
    /** Lot 15.4 : compétences saisies par l'étudiant (non relues) : « déclarées par l'étudiant ». */
    skillsDeclared?: boolean;
    /** Lot 15.9 : le talent a un GitHub / un portfolio (sans accès : simple indicateur, jamais le lien). */
    hasGithub?: boolean;
    hasPortfolio?: boolean;
    /** Corrections du 22/12 : l'étudiant a mis sa photo sur son CV (floue tant qu'aucune offre n'est proposée). */
    hasPhoto?: boolean;
}

/** Lot 15.2 : profil complet, seulement avec un accès valable (consultation enregistrée côté serveur). */
export interface CompanyFullProfile {
    id: string;
    firstName: string;
    lastName: string;
    formation: string;
    promotion: string | null;
    rhythm: string | null;
    availability: string | null;
    zone: string | null;
    skills: string[];
    skillsDeclared?: boolean;
    /** Lien signé vers le PDF, valable 15 minutes. */
    cvToken: string;
    /** Lot 14 : lien vers le portfolio de l'étudiant (http ou https), null s'il n'en a pas donné. */
    portfolioUrl: string | null;
    linkExpiresAt: string;
    /** Lot 15.9 : GitHub du talent ; portfolio déposé en PDF. Ouverts via openTalentLink (clic enregistré). */
    githubUrl?: string | null;
    portfolioFile?: boolean;
}

/** Lot 15.2 : accès de ce navigateur (cookie HttpOnly posé par le lien reçu par e-mail). */
export interface CompanyAccess {
    active: boolean;
    companyName: string | null;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    expiresAt: string | null;
    /** Corrections du 22/12 : l'entreprise a déjà proposé une offre, les photos des cartes sont nettes. */
    photosVisible?: boolean;
}

/** Lot 15.2 : formulaire à deux choix. offer* : seulement pour « J'ai un poste à pourvoir ». */
export interface CompanyAccessForm {
    choice: 'OFFER' | 'PROFILES';
    company: string;
    siret?: string;
    headcount?: string;
    nafCode?: string;
    idcc?: string;
    contactName: string;
    email: string;
    phone?: string;
    termsAccepted: boolean;
    website?: string;
    offerTitle?: string;
    offerProgramSlug?: string;
    offerStartDate?: string;
    offerLocation?: string;
    /** Lot 15.3 : description facultative (3 000 caractères au plus). */
    offerDescription?: string;
    /** Corrections du 12/12 : temps de remplissage (ms) — un envoi en moins de 3 s est un robot. */
    formElapsedMs?: number;
    // Lot 15.6 : formulaire d'offre complet (panneau « Déposer une offre », parcours sans accès).
    offerProgramSlugs?: string[];
    offerProgramsUnknown?: boolean;
    offerContractTypeId?: string;
    offerRhythm?: string;
    offerRemote?: RemoteWork;
    offerMissions?: string;
    offerProfile?: string;
    offerSalary?: string;
    offerApplyEmail?: string;
    offerCandidateRouting?: CandidateRouting;
    /** Lot 15.8 (point 5) : offre déposée depuis ce profil (« J'ai un poste à pourvoir »). */
    offerStudentId?: string;
}

// ─── Lot 15.6 : dépôt d'offre direct ────────────────────────────────────────────────

/** Présentiel, télétravail possible ; REMOTE (télétravail complet) n'est plus proposé depuis le 22/12, gardé pour les anciennes offres. */
export type RemoteWork = 'ONSITE' | 'HYBRID' | 'REMOTE';

/** Qui reçoit les candidatures : l'école présélectionne et envoie les profils, ou les étudiants écrivent à l'entreprise. */
export type CandidateRouting = 'SCHOOL' | 'DIRECT';

/** Dépôt complet par une entreprise qui a un accès valable (aucune info entreprise redemandée). */
export interface CompanyOfferDeposit {
    title: string;
    programSlugs: string[];
    /** « Je ne sais pas, l'équipe choisira » : l'équipe choisit au moins une formation avant la publication. */
    programsUnknown?: boolean;
    contractTypeId: string;
    rhythm: string;
    startDate: string;
    location: string;
    remoteWork: RemoteWork;
    missions: string;
    candidateProfile: string;
    salary?: string;
    /** Adresse de candidature, obligatoire (réunion du 22/12). */
    applyEmail: string;
    candidateRouting: CandidateRouting;
}

export interface ContractTypeOption { id: string; label: string; code: string | null }

/** Formation suggérée par les mots-clés (§19, sans IA externe) : au plus 3, la plus pertinente d'abord. */
export interface ProgramSuggestion { slug: string; name: string; score: number }

export function depositCompanyOffer(form: CompanyOfferDeposit): Promise<void> {
    return apiClient.post('/public/entreprise/offres/deposer', form, { params: keyParams() }).then(() => undefined);
}

export function fetchContractTypes(): Promise<ContractTypeOption[]> {
    return apiClient.get('/public/entreprise/types-de-contrat', { params: keyParams() })
        .then((r) => unwrap<ContractTypeOption[]>(r));
}

export function suggestOfferPrograms(title: string, text: string): Promise<ProgramSuggestion[]> {
    return apiClient.post('/public/entreprise/offres/suggestions', { title, text }, { params: keyParams() })
        .then((r) => unwrap<ProgramSuggestion[]>(r));
}

/** Lot 15.3 : « Proposer une offre à ce candidat » (entreprise avec un accès ; relue par l'équipe avant tout envoi). */
export interface CompanyOfferProposal {
    slug: string;
    studentId: string;
    title: string;
    startDate: string;
    location: string;
    description?: string;
}

/** Lot 15.2 : résultat de l'API publique « Recherche d'entreprises » (côté serveur). */
export interface CompanyMatch {
    name: string;
    siret: string | null;
    city: string | null;
    headcount: string | null;
    nafCode: string | null;
    idcc: string | null;
}

export interface CompanyProgramPage {
    texts: CompanySpaceTexts;
    slug: string;
    level: string;
    domain: string;
    label: string;
    displayName: string;
    intro: string;
    candidates: CompanyCandidate[];
}

export interface CompanyRequestForm {
    slug?: string | null;
    candidateId?: string | null;
    company: string;
    contactName: string;
    email: string;
    phone?: string;
    message: string;
    website?: string;
    /** Corrections du 12/12 : temps de remplissage (ms) — un envoi en moins de 3 s est un robot. */
    formElapsedMs?: number;
}

// ─── Clé du lien privé ──────────────────────────────────────────────────────────────
// Reçue dans l'adresse (?cle=…), gardée pour la session de navigation : les liens internes n'ont pas à la répéter.
const KEY_STORAGE = 'cre-company-space-key';

export function rememberCompanySpaceKey(fromUrl: string | null) {
    try {
        if (fromUrl) sessionStorage.setItem(KEY_STORAGE, fromUrl);
    } catch {
        // stockage indisponible : la clé reste dans l'adresse
    }
}

function companySpaceKey(): string | undefined {
    try {
        return sessionStorage.getItem(KEY_STORAGE) ?? undefined;
    } catch {
        return undefined;
    }
}

const keyParams = () => {
    const cle = companySpaceKey();
    return cle ? { cle } : {};
};

// ─── Public ─────────────────────────────────────────────────────────────────────────

export function fetchCompanyDirectory(): Promise<CompanyDirectory> {
    return apiClient.get('/public/entreprise/annuaire', { params: keyParams() }).then((r) => unwrap<CompanyDirectory>(r));
}

export function fetchCompanyProgram(slug: string): Promise<CompanyProgramPage> {
    return apiClient.get(`/public/entreprise/formations/${encodeURIComponent(slug)}`, { params: keyParams() })
        .then((r) => unwrap<CompanyProgramPage>(r));
}

/**
 * Corrections du 22/12 : photo d'une carte, en mémoire (le cookie d'accès part avec la requête). Le serveur décide
 * seul de la netteté : sans offre proposée, il n'envoie qu'une image de quelques pixels.
 */
export function fetchCandidatePhoto(slug: string, studentId: string): Promise<Blob> {
    return apiClient.get(`/public/entreprise/formations/${encodeURIComponent(slug)}/candidats/${encodeURIComponent(studentId)}/photo`,
        { params: keyParams(), responseType: 'blob' })
        .then((r) => r.data as Blob);
}

/** Chemin d'API du PDF d'un CV (lien signé valable 15 minutes), lu en mémoire par la visionneuse du CRE. */
export function companyCvPath(token: string): string {
    const cle = companySpaceKey();
    return `/public/entreprise/cv/${token}${cle ? `?cle=${encodeURIComponent(cle)}` : ''}`;
}

// ─── Lot 15.2 : accès aux profils complets ──────────────────────────────────────────

/** Lot 15.9 : ouverture du GitHub ou du portfolio d'un talent (accès requis, clic enregistré côté serveur). */
export interface TalentLinkTarget { url: string | null; portfolioFile: boolean }

export function openTalentLink(slug: string, studentId: string, kind: 'GITHUB' | 'PORTFOLIO'): Promise<TalentLinkTarget> {
    return apiClient.post('/public/entreprise/liens', { slug, studentId, kind }, { params: keyParams() })
        .then((r) => unwrap<TalentLinkTarget>(r));
}

/** Lot 15.9 : PDF du portfolio d'un talent, lu en mémoire par la visionneuse (ouverture enregistrée). */
export function companyPortfolioPath(slug: string, studentId: string): string {
    const cle = companySpaceKey();
    const params = new URLSearchParams({ formation: slug });
    if (cle) params.set('cle', cle);
    return `/public/entreprise/portfolio/${encodeURIComponent(studentId)}?${params.toString()}`;
}

export function fetchCompanyProfile(slug: string, studentId: string): Promise<CompanyFullProfile> {
    return apiClient.get(`/public/entreprise/profils/${encodeURIComponent(studentId)}`, { params: { formation: slug, ...keyParams() } })
        .then((r) => unwrap<CompanyFullProfile>(r));
}

export function fetchCompanyAccess(): Promise<CompanyAccess> {
    return apiClient.get('/public/entreprise/acces/moi', { params: keyParams() }).then((r) => unwrap<CompanyAccess>(r));
}

export function submitCompanyAccess(form: CompanyAccessForm): Promise<void> {
    return apiClient.post('/public/entreprise/acces', form, { params: keyParams() }).then(() => undefined);
}

export function openCompanyAccess(token: string): Promise<CompanyAccess> {
    return apiClient.post('/public/entreprise/acces/ouvrir', { token }, { params: keyParams() }).then((r) => unwrap<CompanyAccess>(r));
}

export function leaveCompanyAccess(): Promise<void> {
    return apiClient.post('/public/entreprise/acces/quitter').then(() => undefined);
}

export function searchCompanies(q: string): Promise<CompanyMatch[]> {
    return apiClient.get('/public/entreprise/recherche-entreprises', { params: { q, ...keyParams() } })
        .then((r) => unwrap<CompanyMatch[]>(r));
}

export function proposeCompanyOffer(form: CompanyOfferProposal): Promise<void> {
    return apiClient.post('/public/entreprise/offres', form, { params: keyParams() }).then(() => undefined);
}

export function submitCompanyRequest(form: CompanyRequestForm): Promise<void> {
    return apiClient.post('/public/entreprise/demandes', form, { params: keyParams() }).then(() => undefined);
}

// ─── Lot 15.6 (étape 3) : recherche, « Mes offres », renvoi de lien ─────────────────

/** Un groupe de résultats de recherche : la formation et ses cartes anonymisées (mêmes cartes que sa page). */
export interface CandidateSearchGroup { slug: string; displayName: string; level: string; candidates: CompanyCandidate[] }

/** Lot 15.8 : formation du domaine le plus proche, proposée quand rien ne correspond. */
export interface CandidateSearchSuggestion { slug: string; displayName: string; level: string; domain: string; cvCount: number }

export interface CandidateSearchResults {
    query: string; total: number; groups: CandidateSearchGroup[]; suggestions?: CandidateSearchSuggestion[];
}

/** « Je cherche… » sur tout l'annuaire : cartes anonymisées (§27), formations visibles seulement (§29). */
export function searchCandidates(q: string): Promise<CandidateSearchResults> {
    return apiClient.get('/public/entreprise/recherche-candidats', { params: { q, ...keyParams() } })
        .then((r) => unwrap<CandidateSearchResults>(r));
}

/** Une offre de l'entreprise, vue par elle (page « Mes offres »). */
export interface MyCompanyOffer {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REFUSED';
    title: string;
    startDate: string;
    location: string;
    rhythm: string | null;
    remoteWork: RemoteWork | null;
    missions: string | null;
    candidateProfile: string | null;
    salary: string | null;
    applyEmail: string | null;
    candidateRouting?: CandidateRouting | null;
    contractTypeId: string | null;
    contractTypeLabel: string | null;
    programSlugs: string[];
    programNames: string[];
    programsUnknown: boolean;
    createdAt: string;
    decidedAt: string | null;
    refusalReason: string | null;
    filledAt: string | null;
    /** Modifiable tant qu'elle est en relecture (statut PENDING). */
    editable: boolean;
    /** « Poste pourvu » possible : validée, publiée et pas encore retirée. */
    canMarkFilled: boolean;
}

export interface MyCompanyRequest { id: string; programName: string | null; studentInitials: string | null; createdAt: string; handled: boolean }

export interface MyCompanySpace { offers: MyCompanyOffer[]; requests: MyCompanyRequest[] }

export function fetchMyOffers(): Promise<MyCompanySpace> {
    return apiClient.get('/public/entreprise/mes-offres', { params: keyParams() }).then((r) => unwrap<MyCompanySpace>(r));
}

/** Modification par l'entreprise, en relecture seulement (sinon le serveur répond 409). */
export function updateMyOffer(id: string, form: CompanyOfferDeposit): Promise<MyCompanyOffer> {
    return apiClient.put(`/public/entreprise/mes-offres/${encodeURIComponent(id)}`, form, { params: keyParams() })
        .then((r) => unwrap<MyCompanyOffer>(r));
}

/** « Poste pourvu » : retire l'offre publiée des « Offres d'emploi » (une seule fois). */
export function markOfferFilled(id: string): Promise<MyCompanyOffer> {
    return apiClient.post(`/public/entreprise/mes-offres/${encodeURIComponent(id)}/pourvu`, null, { params: keyParams() })
        .then((r) => unwrap<MyCompanyOffer>(r));
}

/** « J'ai déjà un accès » : renvoi d'un lien par e-mail. Réponse identique que l'adresse soit connue ou non. */
export function resendCompanyAccess(form: { email: string; website?: string; formElapsedMs?: number }): Promise<void> {
    return apiClient.post('/public/entreprise/acces/renvoyer', form, { params: keyParams() }).then(() => undefined);
}

// ─── Lot 15.7 : Forum alternance ────────────────────────────────────────────────────

/** Page publique du forum (404 si le forum est coupé ou sans date : la page ne s'affiche pas). */
export interface CompanyForumInfo {
    /** Date du forum (AAAA-MM-JJ). */
    date: string;
    title: string;
    intro: string;
    place: string;
    /** Date non passée : le formulaire d'inscription est ouvert. */
    registrationOpen: boolean;
}

export interface CompanyForumRegisterForm {
    company: string;
    contactName: string;
    jobTitle?: string;
    email: string;
    phone?: string;
    attendees: number;
    sectors?: string;
    message?: string;
    /** Champ piège (robots) : toujours vide pour un humain. */
    website?: string;
    formElapsedMs?: number;
}

export function fetchCompanyForum(): Promise<CompanyForumInfo> {
    return apiClient.get('/public/entreprise/forum', { params: keyParams() }).then((r) => unwrap<CompanyForumInfo>(r));
}

export function registerCompanyForum(form: CompanyForumRegisterForm): Promise<void> {
    return apiClient.post('/public/entreprise/forum/inscriptions', form, { params: keyParams() }).then(() => undefined);
}

/** Une inscription, vue par l'équipe. */
export interface AdminForumRegistration {
    id: string;
    forumDate: string;
    company: string;
    contactName: string;
    jobTitle: string | null;
    email: string;
    phone: string | null;
    attendees: number;
    sectors: string | null;
    message: string | null;
    createdAt: string;
}

/** Réglages + inscriptions (GET /company-space/forum). default* : textes de repli affichés si un champ est vide. */
export interface AdminForum {
    enabled: boolean;
    date: string | null;
    title: string | null;
    intro: string | null;
    place: string | null;
    defaultTitle: string;
    defaultIntro: string;
    defaultPlace: string;
    registrations: AdminForumRegistration[];
}

/** Champs absents : inchangés ; date vide : forum sans date (page coupée). */
export interface ForumSettingsForm { enabled?: boolean; date?: string; title?: string; intro?: string; place?: string }

export const fetchAdminForum = () => apiClient.get('/company-space/forum').then((r) => unwrap<AdminForum>(r));
export const updateForumSettings = (form: ForumSettingsForm) =>
    apiClient.put('/company-space/forum/settings', form).then((r) => unwrap<AdminForum>(r));
export const deleteForumRegistration = (id: string) =>
    apiClient.delete(`/company-space/forum/registrations/${encodeURIComponent(id)}`).then(() => undefined);

// ─── Back-office ────────────────────────────────────────────────────────────────────

export interface PromotionRef { id: string; name: string }

export interface AdminProgram {
    id: string;
    level: 'BTS' | 'BACHELOR' | 'MASTERE';
    domain: string;
    label: string;
    displayName: string;
    /** Lot 15.8 : nom réglé à la main (null = nom par défaut, visible dans displayName). */
    publicName?: string | null;
    slug: string;
    slugConfirmed: boolean;
    legacyUrl: string | null;
    matchKeywords: string | null;
    studyYear: number | null;
    romeCodes: string | null;
    offerKeywords: string | null;
    pedagogyUrl: string | null;
    rhythm: string | null;
    availability: string | null;
    visible: boolean;
    sortOrder: number;
    manualPromotions: PromotionRef[];
    linkedPromotions: PromotionRef[];
    cvCount: number;
    pageViews30d: number;
    cvViews30d: number;
    requests30d: number;
}

export interface ProgramForm {
    level?: string;
    domain?: string;
    label?: string;
    /** Lot 15.8 : nom affiché aux entreprises (vide = nom par défaut). */
    publicName?: string;
    slug?: string;
    slugConfirmed?: boolean;
    matchKeywords?: string;
    studyYear?: number;
    romeCodes?: string;
    offerKeywords?: string;
    pedagogyUrl?: string;
    rhythm?: string;
    availability?: string;
    visible?: boolean;
    sortOrder?: number;
    promotionIds?: string[];
    /** Lot 12 : l'admin a confirmé le changement d'adresse de la page (les anciens liens ne marcheront plus). */
    confirmSlugChange?: boolean;
}

/** Lot 12 : une promotion, ses étudiants actifs et les formations qui l'affichent. */
export interface PromotionOverview {
    id: string;
    name: string;
    activeStudents: number;
    programIds: string[];
}

export interface AdminCompanyRequest {
    id: string;
    /** CONFIRMED / CANCELLED (lot 15.8) : rendez-vous dont le créneau est confirmé, ou annulé. */
    status: 'NEW' | 'HANDLED' | 'CONFIRMED' | 'CANCELLED';
    createdAt: string;
    company: string;
    contactName: string;
    email: string;
    phone: string | null;
    message: string;
    studentId: string | null;
    studentName: string | null;
    programName: string | null;
    programSlug: string | null;
    handledBy: string | null;
    handledAt: string | null;
    /** Lot 15.8 : INTEREST (« Ce profil m'intéresse », contact) ou MEETING (demande de rendez-vous). */
    kind?: 'INTEREST' | 'MEETING';
    meetingFormat?: MeetingFormat | null;
    meetingSlots?: { value: string; label: string }[];
    confirmedSlot?: string | null;
}

/** Lot 15.8 : confirmer un créneau (e-mails à l'entreprise et au talent), annuler, ou rouvrir un rendez-vous. */
export function setMeetingAction(id: string, action: 'CONFIRM' | 'CANCEL' | 'REOPEN', slot?: string): Promise<AdminCompanyRequest> {
    return apiClient.patch(`/company-space/requests/${id}/rendez-vous`, { action, slot })
        .then((r) => unwrap<AdminCompanyRequest>(r));
}

export interface CompanyRequestPage { content: AdminCompanyRequest[]; totalElements: number; totalPages: number; newCount: number }

export interface CompanySpaceStats {
    cvCount: number;
    pageViews30d: number;
    cvViews30d: number;
    requests30d: number;
    newRequests: number;
    hiddenStudents: number;
}

export interface CompanySpaceSettings {
    homeTitle: string;
    homeIntro: string | null;
    contactTitle: string;
    contactText: string | null;
    address: string | null;
    phone: string | null;
    promotionIntro: string;
    warningText: string | null;
    notificationEmail: string | null;
    privateAccess: boolean;
    accessKey: string;
    /** Lot 15.1 : formation sans CV retirée de l'annuaire (en continu). */
    hideEmptyPrograms: boolean;
    levelColorBts: string;
    levelColorBachelor: string;
    levelColorMastere: string;
    /** Lot 15.2 : durée de validité (jours) du lien d'accès envoyé aux entreprises. */
    accessLinkDays: number;
    /** Lot 15.4 : nouvelles demandes d'accès accordées après validation par ITIC (sinon automatiquement). */
    accessApprovalRequired?: boolean;
    /** Lot 15.4 : un contrat en cours masque le candidat, sauf un stage (EXCEPT_STAGE), tout contrat (ALL) ou jamais (NONE). */
    candidateContractRule?: CandidateContractRule;
    /** Lot 15.4 : fiches entreprises sans visite effacées au bout de ce nombre de mois. */
    companyRetentionMonths?: number;
    /** Lot 15.6 : délai de relecture annoncé aux entreprises (null : défaut « 2 jours ouvrés »). */
    offerReviewDelayText?: string | null;
    /** Délai effectivement affiché (jamais vide). */
    offerReviewDelay?: string;
    /** Lot 15.8 : synonymes de la recherche « Je cherche… » (un groupe par ligne, « = » entre les expressions). */
    searchSynonyms?: string;
}

export type CandidateContractRule = 'EXCEPT_STAGE' | 'ALL' | 'NONE';

/** Lot 15.2 : entreprise qui a demandé un accès aux profils ; lot 15.4 : blocage et validation. */
export interface AdminCompany {
    id: string;
    companyName: string;
    contactName: string;
    email: string;
    phone: string | null;
    siret: string | null;
    headcount: string | null;
    nafCode: string | null;
    idcc: string | null;
    createdAt: string;
    lastVisitAt: string | null;
    /** Fin de l'accès encore valable le plus long ; null : aucun accès en cours (expiré ou retiré). */
    accessExpiresAt: string | null;
    profileViews: number;
    cvViews: number;
    offers: number;
    /** Lot 15.4 : bloquée par l'équipe (plus aucune demande d'accès possible). */
    blocked?: boolean;
    blockedAt?: string | null;
    /** Lot 15.4 : première demande accordée ; null : jamais accordée. */
    approvedAt?: string | null;
}

/** Lot 15.4 : demande d'accès en attente de validation par ITIC. */
export interface CompanyAccessRequest {
    id: string;
    createdAt: string;
    companyId: string;
    /** L'entreprise n'a encore jamais eu d'accès. */
    firstRequest: boolean;
    companyName: string;
    contactName: string;
    email: string;
    phone: string | null;
    siret: string | null;
    headcount: string | null;
    nafCode: string | null;
    idcc: string | null;
    offerTitle: string | null;
}

export interface AdminCompanyView { viewedAt: string; kind: 'PROFILE' | 'CV'; studentId: string; studentName: string; promotion: string | null }

export const fetchCompanies = () => apiClient.get('/company-space/companies').then((r) => unwrap<AdminCompany[]>(r));
export const fetchCompanyViews = (id: string) =>
    apiClient.get(`/company-space/companies/${id}/views`).then((r) => unwrap<AdminCompanyView[]>(r));
export const setCompanyBlocked = (id: string, blocked: boolean) =>
    apiClient.put(`/company-space/companies/${id}/blocked`, { blocked }).then((r) => unwrap<AdminCompany>(r));
export const deleteCompany = (id: string) => apiClient.delete(`/company-space/companies/${id}`);
/** Lot 15.4 (corrections) : entreprise bloquée puis supprimée (seuls le SIRET et les dates sont gardés en clair). */
export interface BlockedDeletedCompany { id: string; siret: string | null; blockedAt: string; deletedAt: string }
export const fetchBlockedDeletedCompanies = () =>
    apiClient.get('/company-space/blocked-companies').then((r) => {
        const list = unwrap<BlockedDeletedCompany[] | null>(r);
        return Array.isArray(list) ? list : [];
    });
export const liftBlockedDeletedCompany = (id: string) => apiClient.delete(`/company-space/blocked-companies/${id}`);
/** File des demandes d'accès ; canDecide : la personne connectée peut accorder ou refuser (valideurs, admins). */
export interface CompanyAccessQueue { content: CompanyAccessRequest[]; canDecide: boolean }
export const fetchAccessRequests = () =>
    apiClient.get('/company-space/access-requests').then((r): CompanyAccessQueue => {
        // Réponse vide ou inattendue : pas de file plutôt qu'un onglet en erreur.
        const q = unwrap<CompanyAccessQueue | null>(r);
        return q && Array.isArray(q.content) ? { content: q.content, canDecide: !!q.canDecide } : { content: [], canDecide: false };
    });
export const approveAccessRequest = (id: string) => apiClient.post(`/company-space/access-requests/${id}/approve`);
export const refuseAccessRequest = (id: string, reason: string, block = false) =>
    apiClient.post(`/company-space/access-requests/${id}/refuse`, { reason: reason.trim() || null, block });
export const revokeCompanyAccess = (id: string) =>
    apiClient.post(`/company-space/companies/${id}/revoke`).then((r) => unwrap<{ revoked: number }>(r).revoked);

export const fetchAdminPrograms = () => apiClient.get('/company-space/programs').then((r) => unwrap<AdminProgram[]>(r));
export const createProgram = (form: ProgramForm) => apiClient.post('/company-space/programs', form).then(() => undefined);
export const updateProgram = (id: string, form: ProgramForm) => apiClient.put(`/company-space/programs/${id}`, form).then(() => undefined);
export const deleteProgram = (id: string) => apiClient.delete(`/company-space/programs/${id}`).then(() => undefined);
export const fetchPromotionOverview = () => apiClient.get('/company-space/promotions').then((r) => unwrap<PromotionOverview[]>(r));
export const fetchProgramPreview = (id: string) =>
    apiClient.get(`/company-space/programs/${id}/preview`).then((r) => unwrap<CompanyProgramPage>(r));
export const fetchCompanyRequests = (status: string, page: number) =>
    apiClient.get('/company-space/requests', { params: { status, page, size: 20 } }).then((r) => unwrap<CompanyRequestPage>(r));
/** Pastilles : demandes nouvelles (count) et, pour un valideur, offres à valider (lot 15.3). */
export interface CompanySpaceBadges { count: number; offersToValidate: number; accessToApprove: number }
export const fetchNewCompanyRequestCount = () =>
    apiClient.get('/company-space/requests/new-count').then((r) => {
        const b = unwrap<Partial<CompanySpaceBadges>>(r);
        return { count: b.count ?? 0, offersToValidate: b.offersToValidate ?? 0, accessToApprove: b.accessToApprove ?? 0 } as CompanySpaceBadges;
    });
export const setCompanyRequestHandled = (id: string, handled: boolean) =>
    apiClient.patch(`/company-space/requests/${id}`, { handled }).then((r) => unwrap<AdminCompanyRequest>(r));
export const fetchCompanySpaceStats = () => apiClient.get('/company-space/stats').then((r) => unwrap<CompanySpaceStats>(r));
export const fetchCompanySpaceSettings = () => apiClient.get('/company-space/settings').then((r) => unwrap<CompanySpaceSettings>(r));
export const updateCompanySpaceSettings = (form: Partial<CompanySpaceSettings>) =>
    apiClient.put('/company-space/settings', form).then((r) => unwrap<CompanySpaceSettings>(r));
export const regenerateCompanySpaceKey = () =>
    apiClient.post('/company-space/settings/regenerate-key').then((r) => unwrap<CompanySpaceSettings>(r));

// ─── Lot 15.3 : offres des entreprises ──────────────────────────────────────────────

export type CompanyOfferStatus = 'PENDING' | 'APPROVED' | 'REFUSED';

export interface AdminCompanyOffer {
    id: string;
    status: CompanyOfferStatus;
    title: string;
    description: string | null;
    location: string;
    startDate: string;
    programId: string | null;
    programName: string | null;
    companyId: string;
    companyName: string;
    contactName: string;
    email: string;
    phone: string | null;
    /** Candidat visé (« Proposer une offre à ce candidat »), null pour une offre du formulaire d'accès. */
    studentId: string | null;
    studentName: string | null;
    studentPromotion: string | null;
    createdAt: string;
    decidedAt: string | null;
    decidedBy: string | null;
    refusalReason: string | null;
    jobOfferId: string | null;
    // Lot 15.6 : formulaire complet du dépôt direct.
    programIds: string[];
    programNames: string[];
    /** « Je ne sais pas, l'équipe choisira » : l'équipe doit choisir au moins une formation avant la publication. */
    programsUnknown: boolean;
    contractTypeId: string | null;
    contractTypeLabel: string | null;
    rhythm: string | null;
    remoteWork: RemoteWork | null;
    missions: string | null;
    candidateProfile: string | null;
    salary: string | null;
    applyEmail: string | null;
    filledAt: string | null;
    candidateRouting?: CandidateRouting | null;
}

export interface CompanyOfferQueue {
    content: AdminCompanyOffer[]; pendingCount: number; canDecide: boolean;
    /** Adresse d'ITIC Paris proposée à la publication quand l'école présélectionne les candidats. */
    schoolEmail?: string | null;
}

export interface CompanyOfferEdit {
    title?: string; description?: string; location?: string; startDate?: string; programId?: string;
    /** Lot 15.6 : formations (remplace la liste), type de contrat et nouveaux champs du poste. */
    programIds?: string[]; contractTypeId?: string; rhythm?: string; remoteWork?: string;
    missions?: string; candidateProfile?: string; salary?: string;
}
export interface CompanyOfferApproval extends CompanyOfferEdit { contractTypeId?: string; applyEmail: string }

export interface StaffMember { id: string; name: string; role: 'ADVISOR' | 'ADMIN'; jobTitle: string | null }

export interface OfferValidationSettings {
    roles: string[];
    jobTitles: string[];
    validatorIds: string[];
    dailyCap: number;
    staff: StaffMember[];
    knownJobTitles: string[];
    /** Valideurs actuels (règle appliquée) : qui reçoit l'alerte et voit la pastille. */
    validators: StaffMember[];
}

export interface OfferValidationForm { roles?: string[]; jobTitles?: string[]; validatorIds?: string[]; dailyCap?: number }

export const fetchCompanyOffers = (status: CompanyOfferStatus) =>
    apiClient.get('/company-space/offers', { params: { status } }).then((r) => unwrap<CompanyOfferQueue>(r));
export const updateCompanyOffer = (id: string, form: CompanyOfferEdit) =>
    apiClient.put(`/company-space/offers/${id}`, form).then((r) => unwrap<AdminCompanyOffer>(r));
export const approveCompanyOffer = (id: string, form: CompanyOfferApproval) =>
    apiClient.post(`/company-space/offers/${id}/approve`, form).then((r) => unwrap<AdminCompanyOffer>(r));
export const refuseCompanyOffer = (id: string, reason: string) =>
    apiClient.post(`/company-space/offers/${id}/refuse`, { reason }).then((r) => unwrap<AdminCompanyOffer>(r));
export const fetchOfferValidationSettings = () =>
    apiClient.get('/company-space/offer-settings').then((r) => unwrap<OfferValidationSettings>(r));
export const updateOfferValidationSettings = (form: OfferValidationForm) =>
    apiClient.put('/company-space/offer-settings', form).then((r) => unwrap<OfferValidationSettings>(r));

/** Adresse publique d'une formation (avec la clé si l'accès par lien privé est activé). */
export function companyProgramUrl(slug: string, settings?: Pick<CompanySpaceSettings, 'privateAccess' | 'accessKey'> | null) {
    const base = `${window.location.origin}/entreprise/candidats/${slug}`;
    return settings?.privateAccess ? `${base}?cle=${encodeURIComponent(settings.accessKey)}` : base;
}

// ─── Étudiant ───────────────────────────────────────────────────────────────────────

/** keySkills (lot 15.2) : 3 compétences clés au plus, montrées sur la carte anonymisée si le CV vient d'un dépôt. */
export interface MyCompanySpace {
    visible: boolean;
    keySkills: string[];
    /** Réunion du 22/12 (n° 20) : ma photo se montre-t-elle aux entreprises, et en ai-je une ? */
    photoVisible?: boolean;
    hasPhoto?: boolean;
    /** Il a déjà répondu oui ou non : on ne lui repose pas la question. */
    photoAsked?: boolean;
}

export const fetchMyCompanySpace = () => apiClient.get('/me/company-space').then((r) => unwrap<MyCompanySpace>(r));
export const updateMyCompanySpace = (visible: boolean) =>
    apiClient.put('/me/company-space', { visible }).then((r) => unwrap<MyCompanySpace>(r));
export const updateMyCompanyPhoto = (photoVisible: boolean) =>
    apiClient.put('/me/company-space', { photoVisible }).then((r) => unwrap<MyCompanySpace>(r));
export const updateMyKeySkills = (keySkills: string[]) =>
    apiClient.put('/me/company-space', { keySkills }).then((r) => unwrap<MyCompanySpace>(r));

// ─── Lot 15.8 : « Ce profil m'intéresse » à deux onglets ──────────────────────────────

export type MeetingFormat = 'VISIO' | 'ONSITE';

export interface MeetingSlot { date: string; from: string; to: string }

export interface MeetingForm {
    slug: string; studentId: string; format: MeetingFormat; slots: MeetingSlot[]; message?: string;
    company: string; contactName: string; email: string; phone?: string;
}

/** Onglet « Contacter le Pôle Entreprises » : demande de rendez-vous (accès entreprise requis). */
export function requestMeeting(form: MeetingForm): Promise<void> {
    return apiClient.post('/public/entreprise/rendez-vous', form, { params: keyParams() }).then(() => undefined);
}

/** Lot 20 (retour du 28/12) : téléphone et créneaux facultatifs ; le format est requis dès qu'un créneau est proposé. */
export interface DirectMessageForm {
    slug: string; studentId: string; subject: string; message: string; replyTo: string;
    phone?: string; format?: MeetingFormat; slots?: MeetingSlot[];
}

/** Onglet « Contacter l'étudiant » : message direct (Messages du talent, copie au Pôle Entreprises). */
export function messageStudent(form: DirectMessageForm): Promise<void> {
    return apiClient.post('/public/entreprise/messages-etudiant', form, { params: keyParams() }).then(() => undefined);
}
