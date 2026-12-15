import type { AdminCompany } from '../../../api-s/requests/CompanySpaceRequest';
import { csvCell } from '../../../utils/csvExport';

/** Cellule de CSV (guillemets doublés, formule de tableur neutralisée) : celle de l'export des étudiants. */
export { csvCell };

/** Date du jour à Paris (AAAA-MM-JJ) : une visite à 0 h 30 n'est pas datée de la veille. */
const parisDay = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }) : '';

/** Export des entreprises (liste affichée, filtre compris), séparateur « ; » et BOM pour Excel. */
export function companiesCsv(companies: AdminCompany[]): string {
    const header = ['Entreprise', 'Contact', 'E-mail', 'Téléphone', 'SIRET', 'Effectif', 'NAF', 'IDCC', 'Créée le',
        'Dernière visite', 'Fin de l’accès', 'Profils ouverts', 'CV ouverts', 'Offres', 'Bloquée'];
    const rows = companies.map((c) => [c.companyName, c.contactName, c.email, c.phone, c.siret, c.headcount, c.nafCode, c.idcc,
        parisDay(c.createdAt), parisDay(c.lastVisitAt), parisDay(c.accessExpiresAt), c.profileViews, c.cvViews, c.offers,
        c.blocked ? 'oui' : 'non']);
    return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
