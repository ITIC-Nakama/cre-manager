import type { AuditLog } from '../types/models/Audit';

/** Raccourcis de période de l'export du journal d'audit. */
export type AuditPeriod = 'today' | 'last7' | 'last30' | 'thisMonth' | 'all' | 'custom';
/** Auteur des actions : tous, étudiants, personnel (conseillers et admins), ou actions sans compte (entreprises, système). */
export type AuditAuthor = 'all' | 'students' | 'staff' | 'system';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Dates de début et de fin (AAAA-MM-JJ, incluses) d'un raccourci ; `custom` garde les dates saisies. */
export function periodRange(period: AuditPeriod, today: Date, custom: { from?: string; to?: string } = {}): { from?: string; to?: string } {
    const end = iso(today);
    const daysAgo = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d); };
    switch (period) {
        case 'today': return { from: end, to: end };
        case 'last7': return { from: daysAgo(6), to: end };
        case 'last30': return { from: daysAgo(29), to: end };
        case 'thisMonth': return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: end };
        case 'all': return {};
        case 'custom': return { from: custom.from || undefined, to: custom.to || undefined };
    }
}

/** Le serveur ne filtre pas par rôle : le tri par auteur se fait ici, sur les lignes reçues. */
export function filterByAuthor(logs: AuditLog[], author: AuditAuthor): AuditLog[] {
    if (author === 'all') return logs;
    return logs.filter((log) => {
        const role = log.actorRole?.toUpperCase() ?? null;
        if (author === 'students') return role === 'STUDENT';
        if (author === 'staff') return role === 'ADVISOR' || role === 'ADMIN';
        return role === null;
    });
}

/** Nom du fichier : journal-audit[-etudiants|-personnel|-systeme][-du-AAAA-MM-JJ][-au-AAAA-MM-JJ].csv */
export function auditExportFilename(author: AuditAuthor, range: { from?: string; to?: string }): string {
    const parts = ['journal-audit'];
    if (author === 'students') parts.push('etudiants');
    if (author === 'staff') parts.push('personnel');
    if (author === 'system') parts.push('systeme');
    if (range.from) parts.push(`du-${range.from}`);
    if (range.to) parts.push(`au-${range.to}`);
    return `${parts.join('-')}.csv`;
}
