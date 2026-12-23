/**
 * Mentions obligatoires (réunion du 22/12, n° 22 et 23) : pages officielles du bas de page d'iticparis.com, relevées
 * le 22/12/2026. Une seule liste, à mettre à jour ici si l'école change une adresse ou renouvelle son certificat.
 */
const SITE = 'https://www.iticparis.com/business-school';

export const QUALIOPI_CERTIFICATE_URL = 'https://admin.iticparis.com/wp-content/uploads/2026/04/certificate_571_OF_Ind_2_S1.pdf';

export const LEGAL_LINKS: { key: string; label: string; url: string }[] = [
    { key: 'mentions', label: 'Mentions légales', url: `${SITE}/mentions-legales` },
    { key: 'privacy', label: 'Politique de confidentialité d’ITIC Paris', url: `${SITE}/politique-de-confidentialite` },
    { key: 'complaints', label: 'Réclamations', url: `${SITE}/reclamations` },
    { key: 'indicators', label: 'Indicateurs de résultats', url: `${SITE}/indicateurs` },
    { key: 'disability', label: 'Handicap et accessibilité', url: `${SITE}/handicap` },
    { key: 'rules', label: 'Règlement intérieur', url: `${SITE}/reglement-interieur` },
    { key: 'terms', label: 'Conditions générales d’inscription', url: `${SITE}/conditions-generales-dinscription` },
];
