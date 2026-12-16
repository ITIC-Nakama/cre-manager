import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';

/** Lot 15.9 : « Mes liens » (GitHub, portfolio en lien ou en PDF), tous facultatifs. */
export interface StudentLinks { githubUrl: string | null; portfolioUrl: string | null; portfolioFile: boolean }

export const MY_LINKS_KEY = ['me', 'links'] as const;

export const fetchMyLinks = () => apiClient.get('/me/liens').then((r) => unwrap<StudentLinks>(r));
export const updateMyLinks = (githubUrl: string, portfolioUrl: string) =>
    apiClient.put('/me/liens', { githubUrl, portfolioUrl }).then((r) => unwrap<StudentLinks>(r));
export const uploadMyPortfolioPdf = (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post('/me/liens/portfolio-pdf', form, { headers: { 'Content-Type': 'multipart/form-data' } })
        .then((r) => unwrap<StudentLinks>(r));
};
export const deleteMyPortfolioPdf = () => apiClient.delete('/me/liens/portfolio-pdf').then((r) => unwrap<StudentLinks>(r));
export const MY_PORTFOLIO_PDF_PATH = '/me/liens/portfolio-pdf';

/** https obligatoire ; « https:// » ajouté s'il manque. Vide accepté. null : refusé. */
export function normalizeHttps(raw: string): string | null {
    const value = raw.trim();
    if (!value) return '';
    const full = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    if (!/^https:\/\//i.test(full) || full.length > 300 || /\s/.test(full)) return null;
    try {
        const url = new URL(full);
        if (!url.hostname.includes('.') || url.username || url.password) return null;
    } catch {
        return null;
    }
    return full;
}

export const isGithubUrl = (url: string) => /^https:\/\/(www\.)?github\.com\/[^/\s]+/i.test(url);
