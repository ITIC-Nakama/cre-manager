import type { StudentRow } from '../types/models/Dashboard';

/**
 * Cellule CSV : entre guillemets, guillemets doublés. Une valeur saisie par un utilisateur qui commence par = + - @
 * (ou une tabulation, un retour) serait exécutée comme une formule par Excel : elle est préfixée d'une apostrophe.
 */
export function csvCell(cell: unknown): string {
    let value = String(cell ?? '');
    if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
    return `"${value.replace(/"/g, '""')}"`;
}

export function exportStudentsCsv(students: StudentRow[], filename = 'etudiants.csv') {
    const headers = ['Prénom', 'Nom', 'Email', 'Promotion', 'Année', 'XP', 'Grade', 'Candidatures', 'En retard', 'CV', 'Actif',
        'Adresse', 'Code postal', 'Ville'];

    const rows = students.map((s) => [
        s.firstName,
        s.lastName,
        s.email,
        s.promotion?.nom ?? '',
        s.studyYear ? `${s.studyYear}e année` : '',
        s.xpTotal,
        s.grade?.nom ?? '',
        s.applicationCount,
        s.staleApplicationCount,
        s.hasCv ? 'Oui' : 'Non',
        s.isActive ? 'Oui' : 'Non',
        s.addressLine1 ?? '',
        s.postalCode ?? '',
        s.city ?? '',
    ]);

    const csv = [headers, ...rows]
        .map((row) => row.map(csvCell).join(','))
        .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

export function exportAlumniCsv(contacts: import('../types/models/Alumni').AlumniContact[], filename = 'alumni.csv') {
    const headers = [
        'Nom', 'Prénom', 'Email', 'Téléphone', 'Année de sortie', 'Formation',
        'Situation', 'Entreprise', 'Poste', 'Dans la continuité', 'Formation continuité',
        'Rémunération / Prétentions', 'Date d\'enregistrement',
    ];

    const rows = contacts.map((c) => [
        c.lastName,
        c.firstName,
        c.email,
        c.phoneNumber ?? '',
        c.exitYear,
        c.formation,
        c.currentStatus,
        c.company ?? '',
        c.jobTitle ?? '',
        c.jobInContinuity === true ? 'Oui' : c.jobInContinuity === false ? 'Non' : '',
        c.continuityFormation ?? '',
        c.salaryExpectation ?? '',
        new Date(c.createdAt).toLocaleDateString('fr-FR'),
    ]);

    const csv = [headers, ...rows]
        .map((row) => row.map(csvCell).join(','))
        .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

/**
 * Journal d'audit en CSV (demande du 21/12/2026) : mêmes filtres que l'écran
 * (recherche par nom ou e-mail d'un étudiant ou d'un membre du personnel, action, dates).
 * `actionLabel` traduit le code de l'action ; l'IP et le navigateur restent hors export.
 */
export function buildAuditLogsCsv(
    logs: import('../types/models/Audit').AuditLog[],
    actionLabel: (action: string) => string = (action) => action,
): string {
    const headers = ['Date', 'Action', 'Description', 'Auteur', 'E-mail auteur', 'Rôle auteur', 'Cible', 'Identifiant cible'];
    const rows = logs.map((log) => [
        new Date(log.createdAt).toLocaleString('fr-FR'),
        actionLabel(log.action),
        log.description ?? '',
        [log.actorFirstName, log.actorLastName].filter(Boolean).join(' '),
        log.actorEmail ?? '',
        log.actorRole ?? '',
        log.targetType ?? '',
        log.targetId ?? '',
    ]);
    return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function downloadCsv(csv: string, filename: string) {
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}
