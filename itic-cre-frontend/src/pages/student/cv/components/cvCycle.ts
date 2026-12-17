import type { CVResponse } from '../../../../types/models/CV';

/**
 * Lot 15.9 (Jules, 16/12) : la frise suit le vrai statut. Dépôt › relecture en cours (statut de départ) ; « À corriger » ›
 * étape « Statut attribué » en attente de la nouvelle version ; « Validé » (ou XP gagnés sur le statut courant) › terminé.
 * Avant, un CV validé puis corrigé restait coché jusqu'aux XP.
 */
export function cvCycleStep(cv: Pick<CVResponse, 'statut' | 'xpAwarded'> | null): { step: number; toCorrect: boolean } {
  if (!cv) return { step: -1, toCorrect: false };
  const code = cv.statut?.code ?? null;
  if (code === 'A_CORRIGER') return { step: 2, toCorrect: true };
  if (code === 'VALIDE') return { step: cv.xpAwarded || !cv.statut.gainXP ? 3 : 2, toCorrect: false };
  if (cv.statut && cv.statut.ordre > 1) return { step: cv.xpAwarded ? 3 : 2, toCorrect: false };
  return { step: 1, toCorrect: false };
}
