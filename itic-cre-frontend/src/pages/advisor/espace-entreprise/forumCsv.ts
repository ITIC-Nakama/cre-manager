import type { AdminForumRegistration } from '../../../api-s/requests/CompanySpaceRequest';
import { csvCell } from '../../../utils/csvExport';

/** Date du jour à Paris (AAAA-MM-JJ). */
const parisDay = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }) : '';

/** Lot 15.7 : export des inscriptions au Forum alternance, séparateur « ; » et BOM pour Excel. */
export function forumCsv(registrations: AdminForumRegistration[]): string {
    const header = ['Date du forum', 'Entreprise', 'Contact', 'Fonction', 'E-mail', 'Téléphone', 'Personnes',
        'Profils recherchés', 'Message', 'Inscrite le'];
    const rows = registrations.map((r) => [r.forumDate, r.company, r.contactName, r.jobTitle, r.email, r.phone,
        r.attendees, r.sectors, r.message, parisDay(r.createdAt)]);
    return '﻿' + [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
