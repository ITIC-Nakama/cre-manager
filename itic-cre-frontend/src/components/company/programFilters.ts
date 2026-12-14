/** Lot 15.6 : clés des filtres de la page d'une formation, gardées dans l'adresse (une adresse partagée garde ses filtres). */
export const FILTER_KEYS = ['rythme', 'dispo', 'departement', 'competence'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type ProgramFilters = Partial<Record<FilterKey, string>>;
