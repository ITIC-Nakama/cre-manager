import type { ContractTypeDetail } from '../../../types/models/JobOffer';

/** Sans accents ni majuscules, pour comparer des intitulés français. */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Corrections du 12/12 : type de contrat proposé d'après l'intitulé de l'offre. « stage » donne Stage ;
 * « alternance », « apprentissage » ou « professionnalisation » donnent Alternance. Sinon : aucun choix par défaut,
 * et le type reste obligatoire pour publier.
 */
export function guessContractTypeId(title: string, types: ContractTypeDetail[] | undefined): string {
    if (!types) return '';
    const t = plain(title);
    const byLabel = (needle: string) => types.find((c) => c.active && plain(c.label).includes(needle))?.id ?? '';
    if (/\bstag(e|iaire)/.test(t)) return byLabel('stage');
    if (/alternan|apprenti|professionnalisation/.test(t)) return byLabel('alternance');
    return '';
}
