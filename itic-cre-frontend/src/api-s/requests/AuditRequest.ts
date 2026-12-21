import { apiClient } from '../AxiosApiClient';
import type { AuditLog, AuditPage, AuditLogParams } from '../../types/models/Audit';

export type { AuditLog, AuditPage, AuditLogParams };

export function fetchAuditLogs(params: AuditLogParams = {}): Promise<AuditPage> {
    const { page = 0, size = 20, search, action, from, to, sort = 'createdAt,desc' } = params;
    return apiClient
        .get('/auth/admin/audit-logs', { params: { page, size, search, action, from, to, sort } })
        .then((res) => {
            const data = (res.data as any)?.data ?? res.data;
            return data as AuditPage;
        });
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
