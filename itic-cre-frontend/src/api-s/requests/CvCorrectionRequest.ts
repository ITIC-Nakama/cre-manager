import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';
import type { ConversationMessage } from '../../types/models/Conversation';

/** Lot 15.9 : onglet « Correction CV » — un message, deux endroits (ici et dans Messages). */
export interface CvCorrectionCard {
    id: string; fileName: string | null; uploadedAt: string | null; version: number;
    statusName: string | null; statusCode: 'A_CORRIGER' | 'VALIDE' | null; statusColor: string | null;
}

export interface CvCorrectionItem {
    type: 'MESSAGE' | 'EVENT';
    createdAt: string;
    message: (Omit<ConversationMessage, 'id'> & { id: number | null }) | null;
    read: boolean;
    label: string | null;
}

export interface CvCorrectionThread { cv: CvCorrectionCard | null; items: CvCorrectionItem[]; unread: number }

/** Badge du menu (non lus) et bandeau du tableau de bord. */
/** total : corrections du conseiller dans le fil, anciens retours compris (« Voir les corrections (N) »). */
export interface CvCorrectionSummary { unread: number; points: number; toCorrect: boolean; total: number }

export const CV_CORRECTION_KEY = ['me', 'cv-corrections'] as const;
export const CV_CORRECTION_SUMMARY_KEY = ['me', 'cv-corrections', 'resume'] as const;

export const fetchCvCorrections = () => apiClient.get('/cv/me/corrections').then((r) => unwrap<CvCorrectionThread>(r));
export const fetchCvCorrectionSummary = () =>
    apiClient.get('/cv/me/corrections/resume').then((r) => unwrap<CvCorrectionSummary>(r));
export const markCvCorrectionsRead = () => apiClient.post('/cv/me/corrections/lu').then(() => undefined);
export const replyToCvCorrection = (body: string) =>
    apiClient.post('/cv/me/corrections/reponses', { body }).then((r) => unwrap<ConversationMessage>(r));

/** Un point de correction « Section / Problème / Correction ». */
export interface CorrectionPoint { section: string; problem: string | null; fix: string | null }

/**
 * Découpe un retour au format « Section : … / Problème : … / Correction : … » en points numérotés. Le texte avant le
 * premier point (bonjour…) et après le dernier reste tel quel. Aucun point reconnu : null (texte affiché tel quel).
 */
export function parseCorrection(body: string): { intro: string; points: CorrectionPoint[]; outro: string } | null {
    const lines = body.split('\n');
    const key = (line: string) => {
        const m = line.match(/^\s*(?:\d+\s*[.)-]\s*)?(section|probl[eè]me|correction)\s*:\s*(.*)$/i);
        if (!m) return null;
        const k = m[1].toLowerCase().startsWith('sec') ? 'section' : m[1].toLowerCase().startsWith('cor') ? 'fix' : 'problem';
        return { k, v: m[2].trim() } as const;
    };
    const points: CorrectionPoint[] = [];
    const intro: string[] = [];
    const outro: string[] = [];
    let current: CorrectionPoint | null = null;
    for (const line of lines) {
        const found = key(line);
        if (found) {
            if (found.k === 'section' || !current) {
                current = { section: found.k === 'section' ? found.v : '', problem: null, fix: null };
                points.push(current);
            }
            if (found.k === 'problem') current.problem = found.v;
            if (found.k === 'fix') current.fix = found.v;
            outro.length = 0;
        } else if (points.length === 0) {
            intro.push(line);
        } else if (line.trim() === '' && outro.length === 0) {
            continue;
        } else {
            outro.push(line);
        }
    }
    if (points.length === 0 || points.every((p) => !p.problem && !p.fix)) return null;
    return { intro: intro.join('\n').trim(), points, outro: outro.join('\n').trim() };
}
