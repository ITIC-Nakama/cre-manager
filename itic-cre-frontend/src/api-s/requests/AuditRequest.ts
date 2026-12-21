import { apiClient } from '../AxiosApiClient';
import { unwrap } from '../unwrap';
import { fetchStudentList } from './DashboardRequest';
import type { AuditLog, AuditPage, AuditLogParams } from '../../types/models/Audit';
import type { AdvisorPage } from '../../types/models/Advisor';

export type { AuditLog, AuditPage, AuditLogParams };

export function fetchAuditLogs(params: AuditLogParams = {}): Promise<AuditPage> {
    const { page = 0, size = 20, search, action, from, to, sort = 'createdAt,desc' } = params;
    return apiClient
        .get('/auth/admin/audit-logs', { params: { page, size, search, action, from, to, sort } })
        .then((res) => unwrap<AuditPage>(res));
}

/** Limite de lignes d'un export (garde-fou : le journal grossit vite). */
export const AUDIT_EXPORT_MAX_ROWS = 50_000;
const AUDIT_EXPORT_PAGE_SIZE = 1000;

/**
 * Toutes les entrées qui correspondent aux filtres, page par page (le serveur plafonne une page à 2000).
 * `fetchPage` est injectable pour les tests.
 */
export async function fetchAllAuditLogs(
    params: Omit<AuditLogParams, 'page' | 'size'> = {},
    fetchPage: (p: AuditLogParams) => Promise<AuditPage> = fetchAuditLogs,
): Promise<AuditLog[]> {
    const all: AuditLog[] = [];
    for (let page = 0; all.length < AUDIT_EXPORT_MAX_ROWS; page++) {
        const result = await fetchPage({ ...params, page, size: AUDIT_EXPORT_PAGE_SIZE });
        all.push(...result.content);
        if (result.content.length === 0 || page + 1 >= result.totalPages) break;
    }
    return all.slice(0, AUDIT_EXPORT_MAX_ROWS);
}

/** Une personne proposée dans le choix « Une personne en particulier » de l'export. */
export interface AuditPerson {
    email: string;
    firstName: string;
    lastName: string;
    role: 'STUDENT' | 'ADVISOR' | 'ADMIN';
}

/** Nombre de propositions affichées sous le champ. */
export const AUDIT_PERSON_SUGGESTIONS = 8;

/**
 * Personnes dont le nom, le prénom ou l'e-mail contient `query` : étudiants (/dashboard/students),
 * conseillers et administrateurs (/advisors), selon l'auteur choisi. Deux personnes du même nom
 * restent distinctes : chacune a son e-mail.
 */
export async function searchAuditPeople(query: string, scope: 'all' | 'students' | 'staff'): Promise<AuditPerson[]> {
    const search = query.trim();
    if (search.length < 2) return [];
    const size = AUDIT_PERSON_SUGGESTIONS;
    const [students, staff] = await Promise.all([
        scope === 'staff' ? Promise.resolve([]) : fetchStudentList({ search, size, page: 0 }).then((p) => p.content),
        scope === 'students'
            ? Promise.resolve([])
            : apiClient.get('/advisors', { params: { search, page: 0, size } }).then((res) => unwrap<AdvisorPage>(res).content),
    ]);
    const people: AuditPerson[] = [
        ...students.map((s): AuditPerson => ({ email: s.email, firstName: s.firstName, lastName: s.lastName, role: 'STUDENT' })),
        ...staff.map((u): AuditPerson => ({
            email: u.email, firstName: u.firstName, lastName: u.lastName,
            role: u.role?.name === 'ADMIN' ? 'ADMIN' : 'ADVISOR',
        })),
    ].filter((p) => Boolean(p.email));
    const seen = new Set<string>();
    return people
        .filter((p) => { const key = p.email.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; })
        .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr', { sensitivity: 'base' }))
        .slice(0, AUDIT_PERSON_SUGGESTIONS);
}
