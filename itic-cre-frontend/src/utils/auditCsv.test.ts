import { describe, expect, it } from 'vitest';
import { buildAuditLogsCsv } from './csvExport';
import { fetchAllAuditLogs, AUDIT_EXPORT_MAX_ROWS, type AuditLog, type AuditPage } from '../api-s/requests/AuditRequest';

const log = (over: Partial<AuditLog> = {}): AuditLog => ({
  id: 'a1', actorId: 'u1', actorEmail: 'jane@iticparis.com', actorFirstName: 'Jane', actorLastName: 'Doe',
  actorRole: 'ADMIN', action: 'LOGIN', targetType: 'USER', targetId: 't1', description: 'Connexion',
  ipAddress: '10.0.0.1', createdAt: '2026-12-21T09:00:00Z', ...over,
});

describe("export CSV du journal d'audit", () => {
  it('met un en-tête en français et traduit les actions', () => {
    const csv = buildAuditLogsCsv([log()], (a) => (a === 'LOGIN' ? 'Connexion Staff' : a));
    const [header, row] = csv.split('\n');
    expect(header).toBe('"Date","Action","Description","Auteur","E-mail auteur","Rôle auteur","Cible","Identifiant cible"');
    expect(row).toContain('"Connexion Staff"');
    expect(row).toContain('"Jane Doe"');
  });

  it("n'exporte ni l'adresse IP ni le navigateur", () => {
    expect(buildAuditLogsCsv([log()])).not.toContain('10.0.0.1');
  });

  it('neutralise une description qui ressemble à une formule Excel', () => {
    expect(buildAuditLogsCsv([log({ description: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('récupère toutes les pages avec les mêmes filtres', async () => {
    const calls: unknown[] = [];
    const pages: AuditPage[] = [
      { content: [log({ id: '1' }), log({ id: '2' })], totalElements: 3, totalPages: 2, number: 0 },
      { content: [log({ id: '3' })], totalElements: 3, totalPages: 2, number: 1 },
    ];
    const all = await fetchAllAuditLogs({ search: 'dupont', action: 'LOGIN' }, async (p) => {
      calls.push(p);
      return pages[p.page ?? 0];
    });
    expect(all.map((l) => l.id)).toEqual(['1', '2', '3']);
    expect(calls).toEqual([
      { search: 'dupont', action: 'LOGIN', page: 0, size: 1000 },
      { search: 'dupont', action: 'LOGIN', page: 1, size: 1000 },
    ]);
  });

  it(`s'arrête à ${AUDIT_EXPORT_MAX_ROWS} lignes`, async () => {
    const page = (n: number): AuditPage => ({ content: Array.from({ length: 1000 }, (_, i) => log({ id: `${n}-${i}` })), totalElements: 999_999, totalPages: 1000, number: n });
    const all = await fetchAllAuditLogs({}, async (p) => page(p.page ?? 0));
    expect(all).toHaveLength(AUDIT_EXPORT_MAX_ROWS);
  });
});
