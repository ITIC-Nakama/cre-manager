/**
 * Lot 15.1 : une couleur par niveau dans l'annuaire de la CVthèque (BTS cyan, Bachelor bleu, Mastère orange depuis les corrections du 22/12).
 * Les couleurs viennent du serveur (réglage du back-office) ; une valeur absente ou mal formée reprend la couleur par défaut.
 */
/** Lot 15.8 (corrections du 16/12, point 3) : le niveau Bac+ à côté de BTS, Bachelor et Mastère, partout côté entreprise. */
export const LEVEL_LABEL: Record<string, string> = { BTS: 'BTS · Bac+2', BACHELOR: 'Bachelor · Bac+3', MASTERE: 'Mastère · Bac+5' };

export const DEFAULT_LEVEL_COLORS: Record<string, string> = { BTS: '#06b6d4', BACHELOR: '#3b82f6', MASTERE: '#f97316' };

const HEX = /^#[0-9a-fA-F]{6}$/;

export const isHexColor = (value: string | null | undefined): value is string => !!value && HEX.test(value);

export function levelColor(colors: Record<string, string> | null | undefined, level: string): string {
    const color = colors?.[level];
    return isHexColor(color) ? color : (DEFAULT_LEVEL_COLORS[level] ?? '#3f74ff');
}

/** Fond léger de la couleur (alpha en hexadécimal, 1a ≈ 10 %). */
export const tint = (hex: string, alpha = '1a') => `${hex}${alpha}`;
