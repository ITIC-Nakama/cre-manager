import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';

/** Lot 15.8 : conversations de l'étudiant avec les entreprises de l'Espace entreprise (messages directs). */
export interface CompanyThreadMessage {
    id: string; author: 'COMPANY' | 'STUDENT'; subject: string | null; body: string; createdAt: string;
    /** Lot 20 : rendez-vous proposé par l'entreprise dans ce message (libellés prêts à lire ; past : jour passé). */
    meetingFormat?: 'VISIO' | 'ONSITE' | null;
    meetingSlots?: { label: string; past: boolean }[];
}

export interface CompanyThread {
    id: string; companyName: string; contactName: string | null; lastMessageAt: string; unread: boolean;
    /** Lot 20 : où joindre l'entreprise (elle ne peut pas répondre dans la messagerie). */
    contactEmail?: string | null; contactPhone?: string | null;
    messages: CompanyThreadMessage[];
}

export const MY_COMPANY_THREADS_KEY = ['me', 'company-messages'] as const;

export const fetchMyCompanyThreads = () =>
    apiClient.get('/me/messages-entreprises').then((r) => unwrap<CompanyThread[]>(r));

export const markCompanyThreadRead = (id: string) =>
    apiClient.post(`/me/messages-entreprises/${id}/lu`).then(() => undefined);

export const replyToCompany = (id: string, body: string) =>
    apiClient.post(`/me/messages-entreprises/${id}/reponses`, { body }).then((r) => unwrap<CompanyThreadMessage>(r));
