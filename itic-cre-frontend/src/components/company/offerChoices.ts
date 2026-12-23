/**
 * Choix du formulaire « Déposer une offre » (réunion du 22/12, n° 13 à 15). Les rythmes sont enregistrés en texte,
 * comme avant : ils partent tels quels dans l'offre publiée, donc toujours en français.
 */
export const ALTERNANCE_RHYTHMS = ['3 semaines entreprise / 1 semaine école', '3 jours entreprise / 2 jours école'] as const;
export const STAGE_RHYTHMS = ['Stage alterné (en parallèle des cours)', 'Période de stage obligatoire'] as const;

/** Rythmes proposés pour ce type de contrat ; null : texte libre (CDD, CDI, freelance…). */
export function rhythmChoices(contractLabel: string): readonly string[] | null {
    const label = contractLabel.trim().toLowerCase();
    if (/alternance|apprentissage|professionnalisation/.test(label)) return ALTERNANCE_RHYTHMS;
    if (/\bstage\b/.test(label)) return STAGE_RHYTHMS;
    return null;
}
