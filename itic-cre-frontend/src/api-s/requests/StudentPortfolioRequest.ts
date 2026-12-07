import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';

/** Lot 14 : lien vers le portfolio de l'étudiant (vide = pas de portfolio ; « https:// » ajouté par le serveur s'il manque). */

export interface StudentPortfolio { url: string | null }

export const MY_PORTFOLIO_KEY = ['me', 'portfolio'] as const;

export const fetchMyPortfolio = () => apiClient.get('/me/portfolio').then((r) => unwrap<StudentPortfolio>(r));
export const updateMyPortfolio = (url: string) =>
    apiClient.put('/me/portfolio', { url }).then((r) => unwrap<StudentPortfolio>(r));
export const updateStudentPortfolio = (studentId: string, url: string) =>
    apiClient.put(`/dashboard/students/${studentId}/portfolio`, { url }).then((r) => unwrap<StudentPortfolio>(r));

/**
 * Même règle que le serveur (PortfolioUrl), pour un retour immédiat : vide accepté ; sinon une adresse web http(s) avec un
 * vrai domaine, sans espace ni identifiants, 300 caractères au plus. Renvoie l'adresse complétée, ou null si refusée.
 */
export function normalizePortfolioUrl(raw: string): string | null {
    const value = raw.trim();
    if (!value) return '';
    const full = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    if (full.length > 300 || /\s/.test(full)) return null;
    let url: URL;
    try {
        url = new URL(full);
    } catch {
        return null;
    }
    const host = url.hostname;
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || url.username || url.password) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\/[^/]/i.test(full)) return null;
    return full;
}

/** Lien affichable sans protocole ni « www. » ni barre finale : « behance.net/nina ». */
export function displayPortfolioUrl(url: string): string {
    return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

/** Adresse sûre à mettre dans un lien (http ou https, vrai domaine), sinon null : jamais de « javascript: » dans un href. */
export function safePortfolioHref(url: string | null | undefined): string | null {
    if (!url) return null;
    const normalized = normalizePortfolioUrl(url);
    return normalized ? normalized : null;
}
