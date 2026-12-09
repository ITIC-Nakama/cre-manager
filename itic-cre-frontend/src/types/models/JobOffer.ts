export interface ContractTypeDetail {
    id: string;
    label: string;
    description: string | null;
    active: boolean;
    createdAt: string;
}

export interface SectorDetail {
    id: string;
    label: string;
    description: string | null;
    active: boolean;
    createdAt: string;
}

export interface JobOffer {
    id: string;
    title: string;
    company: string;
    description: string;
    location: string | null;
    contractType: ContractTypeDetail;
    sector: SectorDetail | null;
    externalLink: string | null;
    active: boolean;
    createdAt: string;
    updatedAt: string;
    applicationCount: number;
    source: string;
    companyLogoUrl: string | null;
    expiresAt: string | null;
    /** Date de publication réelle chez la source externe, null pour les offres MANUAL. */
    publishedAt: string | null;
    /** Conseiller/admin ayant créé l'offre, null pour les offres externes (source != MANUAL). */
    createdByFirstName: string | null;
    createdByLastName: string | null;
    /** Adresse e-mail de candidature trouvée dans la description (bouton « Postuler » par e-mail), null sinon. */
    emailCandidature: string | null;
    /** Brouillon : visible de l'équipe seulement (V54). */
    draft?: boolean;
    /** Publication par l'équipe (null pour un brouillon). */
    staffPublishedAt?: string | null;
    /** Promotions ciblées (e-mail du soir) : renvoyées à l'équipe seulement, jamais à un étudiant. */
    targetPromotions?: { id: string; name: string }[] | null;
    /** Formations rattachées (lot 8) : choisies par l'équipe (manual) ou déduites à l'import. */
    programs?: OfferProgramRef[];
    /** Lot 15.3 : offre déposée par une entreprise dans l'Espace entreprise, validée par l'équipe. */
    fromCompanySpace?: boolean;
}

export interface OfferProgramRef {
    id: string;
    name: string;
    manual: boolean;
}

export interface JobOfferPage {
    content: JobOffer[];
    totalElements: number;
    totalPages: number;
    number: number;
}

export interface JobApplicationJobboard {
    id: string;
    jobOfferId: string;
    studentId: string;
    jobOfferTitle: string;
    appliedAt: string;
    studentFirstName: string;
    studentLastName: string;
    studentEmail: string;
    studentProfilePicture: string | null;
}

export interface JobApplicationPage {
    content: JobApplicationJobboard[];
    totalElements: number;
    totalPages: number;
    number: number;
}

export interface JobOfferListParams {
    page?: number;
    size?: number;
    search?: string;
    contractTypeId?: string;
    sectorId?: string;
    active?: boolean;
    source?: string;
    location?: string;
    /** Filtre « Déposée par » (liste staff) : id du conseiller/admin auteur, ou 'EXTERNAL'. */
    postedBy?: string;
    /** Liste staff : uniquement les offres sans lien ni adresse e-mail de candidature. */
    noApplyChannel?: boolean;
    /** Liste staff : true = brouillons seulement (filtre « Brouillons »). */
    draft?: boolean;
    /** Formations (lot 8) : identifiants séparés par des virgules. */
    programIds?: string;
    /** Étudiant : « Offres pour ma formation ». */
    myFormation?: boolean;
    sort?: string;
}

/** Conseiller/admin ayant déposé au moins une offre (options du filtre « Déposée par »). */
export interface OfferAuthor {
    id: string;
    firstName: string;
    lastName: string;
}

export interface JobOfferPayload {
    title: string;
    company: string;
    description: string;
    location?: string;
    contractTypeId: string;
    sectorId?: string;
    externalLink?: string;
    /** true : « Enregistrer comme brouillon » ; false : « Publier » (un brouillon). */
    draft?: boolean;
    /** Promotions ciblées : leurs étudiants reçoivent l'offre dans l'e-mail du soir. */
    targetPromotionIds?: string[];
    /** Formations ciblées : alerte instantanée à leurs étudiants (lot 8). */
    programIds?: string[];
    /** « Toutes les formations ». */
    allPrograms?: boolean;
}

export interface ExternalSyncRun {
    startedAt: string;
    finishedAt: string | null;
    status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
    insertedCount: number;
    skippedCount: number;
    expiredCount: number;
    deletedCount: number;
}

export interface ContractTypeCount {
    label: string;
    count: number;
}

export interface ExternalSourceStat {
    source: string;
    label: string;
    enabled: boolean;
    activeOffers: number;
    /** Répartition des offres actives par type de contrat (CDI/CDD/Alternance/Stage). */
    offersByContractType: ContractTypeCount[];
    /** Pertinent pour FRANCE_TRAVAIL / BONNE_ALTERNANCE (taxonomie ROME). null = jamais configuré. */
    romeCodes: string | null;
    /** Pertinent pour FRANCE_TRAVAIL / BONNE_ALTERNANCE. */
    departments: string | null;
    /** Pertinent uniquement pour FRANCE_TRAVAIL — mutuellement exclusif avec departments côté API. */
    regions: string | null;
    /** Pertinent pour ADZUNA (pas de ROME côté Adzuna). */
    keywords: string | null;
    /** Pertinent pour ADZUNA. */
    category: string | null;
}

export interface ExternalSourceCriteriaPayload {
    romeCodes: string;
    departments: string;
    regions: string;
    keywords: string;
    category: string;
}

export interface ExternalJobboardStats {
    syncInProgress: boolean;
    scheduledSyncEnabled: boolean;
    /** Nombre de jours entre deux synchronisations planifiées (1 = tous les jours). */
    syncIntervalDays: number;
    /** Liste noire globale d'employeurs exclus (CSV), appliquée aux trois sources en une seule fois. */
    excludedEmployers: string | null;
    /** Codes ROME des formations ITIC ajoutés aux critères (France Travail, La Bonne Alternance). */
    includeFormationRome?: boolean;
    /** Île-de-France par défaut quand aucune zone n'est saisie pour une source. */
    defaultZoneIleDeFrance?: boolean;
    /** Codes ROME des formations ITIC (Espace entreprise → Formations). */
    formationRomeCodes?: string | null;
    lastSync: ExternalSyncRun | null;
    sources: ExternalSourceStat[];
}

/** Une option d'un référentiel externe (code ROME, tag de catégorie Adzuna...). */
export interface ReferenceOption {
    value: string;
    label: string;
}
