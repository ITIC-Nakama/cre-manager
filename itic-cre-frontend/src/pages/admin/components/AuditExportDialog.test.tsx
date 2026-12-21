/** Export personnalisé du journal d'audit (21/12/2026) : une règle par test. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AuditExportDialog from './AuditExportDialog';
import { auditExportFilename, filterByAuthor, periodRange } from '../../../utils/auditExport';
import type { AuditLog } from '../../../types/models/Audit';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));
const download = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/csvExport', async (orig) => ({ ...(await orig<typeof import('../../../utils/csvExport')>()), downloadCsv: download }));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const log = (actorRole: string | null, id = Math.random().toString()): AuditLog => ({
  id, actorId: null, actorEmail: 'x@iticparis.com', actorFirstName: 'A', actorLastName: 'B', actorRole,
  action: 'LOGIN', targetType: null, targetId: null, description: 'd', ipAddress: null, createdAt: '2026-12-21T09:00:00Z',
});
const page = (content: AuditLog[]) => Promise.resolve({ data: { data: { content, totalElements: content.length, totalPages: 1, number: 0 } } });

describe('périodes de l’export', () => {
  const today = new Date(2026, 11, 21);
  it('7 derniers jours = aujourd’hui compris', () => expect(periodRange('last7', today)).toEqual({ from: '2026-12-15', to: '2026-12-21' }));
  it('ce mois-ci part du 1er', () => expect(periodRange('thisMonth', today)).toEqual({ from: '2026-12-01', to: '2026-12-21' }));
  it('tout le journal = sans date', () => expect(periodRange('all', today)).toEqual({}));
  it('dates personnalisées gardées telles quelles', () => expect(periodRange('custom', today, { from: '2026-11-01', to: '' })).toEqual({ from: '2026-11-01', to: undefined }));
});

describe('auteur des actions', () => {
  const logs = [log('STUDENT', 's'), log('ADVISOR', 'c'), log('ADMIN', 'a'), log(null, 'n')];
  it('étudiants seulement', () => expect(filterByAuthor(logs, 'students').map((l) => l.id)).toEqual(['s']));
  it('personnel = conseillers et administrateurs', () => expect(filterByAuthor(logs, 'staff').map((l) => l.id)).toEqual(['c', 'a']));
  it('sans compte = entreprises et système', () => expect(filterByAuthor(logs, 'system').map((l) => l.id)).toEqual(['n']));
  it('nom de fichier explicite', () => expect(auditExportFilename('students', { from: '2026-12-01', to: '2026-12-21' })).toBe('journal-audit-etudiants-du-2026-12-01-au-2026-12-21.csv'));
});

describe('fenêtre « Télécharger le journal »', () => {
  beforeEach(() => { api.get.mockReset(); download.mockReset(); });

  it('reprend les filtres de l’écran et télécharge les lignes correspondantes', async () => {
    api.get.mockImplementation(() => page([log('STUDENT'), log('ADVISOR')]));
    render(<AuditExportDialog initial={{ search: 'dupont', action: 'LOGIN', from: '2026-12-01', to: '2026-12-21' }} onClose={() => {}} />);
    expect(screen.getByDisplayValue('dupont')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }));
    await flush();
    const params = api.get.mock.calls[0][1].params;
    expect(params).toMatchObject({ search: 'dupont', action: 'LOGIN', from: '2026-12-01', to: '2026-12-21', page: 0, size: 1000 });
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0][1]).toBe('journal-audit-du-2026-12-01-au-2026-12-21.csv');
  });

  it('ne télécharge rien quand aucune ligne ne correspond, et le dit', async () => {
    api.get.mockImplementation(() => page([]));
    render(<AuditExportDialog initial={{}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }));
    await flush();
    expect(download).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('affiche une erreur si le serveur ne répond pas', async () => {
    api.get.mockImplementation(() => Promise.reject(new Error('500')));
    render(<AuditExportDialog initial={{}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }));
    await flush();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
