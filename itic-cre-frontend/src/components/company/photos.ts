/**
 * Lot 15.5 : photos officielles d'ITIC Paris (reprises du site de l'école, voir
 * src/assets/entreprise/CREDITS-PHOTOS.md), servies en AVIF/WebP, plusieurs tailles, `srcset` et chargement
 * différé. Une formation sans visuel propre reçoit une photo d'ambiance neutre de l'école, jamais une banque
 * d'images. Le composant d'affichage est dans Photo.tsx.
 */

/** Adresses générées par Vite pour chaque fichier (import statique à la construction). */
const FILES = import.meta.glob('../../assets/entreprise/photos/*.{avif,webp}', {
    eager: true,
    query: '?url',
    import: 'default',
}) as Record<string, string>;

export type PhotoName =
    | 'campus-facade' | 'rentree-bachelor' | 'rentree-mastere' | 'evenement-campus'
    | 'dev-informatique' | 'comptabilite' | 'commerce-international' | 'vente-commerce'
    | 'relation-client' | 'communication' | 'marketing-digital' | 'ressources-humaines'
    | 'assistanat' | 'finance' | 'banque-assurance' | 'immobilier' | 'business-management'
    | 'gestion-pme' | 'logistique'
    // Lot 15.7 : photos du Forum alternance (édition de février 2025), fournies par le Pôle Entreprises.
    | 'forum-stands' | 'forum-echange' | 'forum-offres' | 'forum-entretien' | 'forum-ecoles' | 'forum-affluence'
    // Lot 19 : visuels choisis par Jules et Manu (24/12/2026), pour l'accueil et le forum.
    | 'accueil-etudiants' | 'forum-accueil-badge' | 'forum-accueil-itic' | 'forum-badge' | 'forum-participante' | 'forum-arrivee';

export interface EePhoto {
    /** Nom du jeu de fichiers (repère pour les tests). */
    name: PhotoName;
    avifSrcSet: string;
    webpSrcSet: string;
    /** Repli : la plus grande taille WebP. */
    src: string;
}

function variants(name: string): { url: string; width: number; format: string }[] {
    const found: { url: string; width: number; format: string }[] = [];
    const pattern = new RegExp(`/${name}-(\\d+)\\.(avif|webp)$`);
    for (const [path, url] of Object.entries(FILES)) {
        const match = path.match(pattern);
        if (match) found.push({ url, width: Number(match[1]), format: match[2] });
    }
    return found.sort((a, b) => a.width - b.width);
}

const srcSet = (name: string, format: string) =>
    variants(name).filter((v) => v.format === format).map((v) => `${v.url} ${v.width}w`).join(', ');

export function photo(name: PhotoName): EePhoto {
    const webp = variants(name).filter((v) => v.format === 'webp');
    return {
        name,
        avifSrcSet: srcSet(name, 'avif'),
        webpSrcSet: srcSet(name, 'webp'),
        src: webp.at(-1)?.url ?? '',
    };
}

/** Mots-clés (sans accents, en minuscules) → photo d'ambiance de la famille de formations. */
const DOMAIN_PHOTOS: [RegExp, PhotoName][] = [
    [/cyber|developp|informatique|sio|slam|sisr|systeme|reseau|cloud|data|full.?stack|dev/, 'dev-informatique'],
    [/comptab|gestion de la paie|paie/, 'comptabilite'],
    [/commerce international|international/, 'commerce-international'],
    [/vente|magasin|mco|commercial operationnel|distribution/, 'vente-commerce'],
    [/relation client|ndrc|negociation|clientele/, 'relation-client'],
    [/communication/, 'communication'],
    [/marketing/, 'marketing-digital'],
    [/ressources humaines|\brh\b|recrutement|paie et rh/, 'ressources-humaines'],
    [/assistanat|sam\b|support a l'action|office|direction/, 'assistanat'],
    [/finance/, 'finance'],
    [/banque|assurance/, 'banque-assurance'],
    [/immobilier/, 'immobilier'],
    [/logistique|transport|supply/, 'logistique'],
    [/pme|gestion/, 'gestion-pme'],
    [/business|management|strategie|entrepreneuriat/, 'business-management'],
];

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Photo d'ambiance d'une formation, choisie d'après son domaine puis son nom. Rien ne correspond : photo
 * neutre de l'école (jamais de banque d'images).
 */
export function formationPhoto(domain: string, label = ''): EePhoto {
    const text = `${plain(domain)} ${plain(label)}`;
    for (const [pattern, name] of DOMAIN_PHOTOS) {
        if (pattern.test(text)) return photo(name);
    }
    return photo('rentree-bachelor');
}

/** `sizes` par défaut d'une image plein cadre. */
export const FULL_SIZES = '100vw';
