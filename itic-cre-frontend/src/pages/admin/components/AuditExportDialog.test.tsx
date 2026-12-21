/** Export personnalisé du journal d'audit (21/12/2026) : une règle par test. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AuditExportDialog from './AuditExportDialog';
import { auditExportFilename, filterByAuthor, filterByPerson, periodRange, personMatchesAuthor } from '../../../utils/auditExport';
import { searchAuditPeople } from '../../../api-s/requests/AuditRequest';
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

  it('reprend les filtres de l’écran (action, dates) et télécharge les lignes correspondantes', async () => {
    api.get.mockImplementation(() => page([log('STUDENT'), log('ADVISOR')]));
    render(<AuditExportDialog initial={{ action: 'LOGIN', from: '2026-12-01', to: '2026-12-21' }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }));
    await flush();
    const params = api.get.mock.calls[0][1].params;
    expect(params).toMatchObject({ action: 'LOGIN', from: '2026-12-01', to: '2026-12-21', page: 0, size: 1000 });
    expect(params.search).toBeUndefined();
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

  it('un nom tapé mais pas choisi bloque le téléchargement et le dit', async () => {
    api.get.mockImplementation(() => page([]));
    render(<AuditExportDialog initial={{ search: 'dupont' }} onClose={() => {}} />);
    expect(screen.getByDisplayValue('dupont')).toBeTruthy();
    const button = screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/person_pending|Choisissez la personne/)).toBeTruthy();
  });

  it('choisir une personne dans la liste télécharge seulement ses actions, sur son e-mail exact', async () => {
    const mine = { ...log('STUDENT', 'mine'), actorEmail: 'marie.dupont@iticparis.com', actorFirstName: 'Marie', actorLastName: 'Dupont' };
    const onHer = { ...log('ADMIN', 'on-her'), description: 'Compte de marie.dupont@iticparis.com modifié' };
    api.get.mockImplementation((url: string) => {
      if (url === '/dashboard/students') return page([
        { id: '1', email: 'marie.dupont@iticparis.com', firstName: 'Marie', lastName: 'Dupont' },
        { id: '2', email: 'marie.dupont2@iticparis.com', firstName: 'Marie', lastName: 'Dupont' },
      ] as never);
      if (url === '/advisors') return page([]);
      return page([mine, onHer]);
    });
    render(<AuditExportDialog initial={{}} onClose={() => {}} />);
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'dupont' } });
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[1].textContent).toContain('marie.dupont2@iticparis.com');
    fireEvent.mouseDown(options[0]);
    expect(screen.getByTestId('audit-person-selected').textContent).toContain('marie.dupont@iticparis.com');
    fireEvent.click(screen.getByRole('button', { name: /dashboard.audit_page.export_dialog.download|Télécharger$/ }));
    await flush();
    const auditCall = api.get.mock.calls.find((c) => c[0] === '/auth/admin/audit-logs');
    expect(auditCall?.[1].params.search).toBe('marie.dupont@iticparis.com');
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0][0]).toContain('Dupont');
    expect(download.mock.calls[0][0]).not.toContain('modifié');
    expect(download.mock.calls[0][1]).toBe('journal-audit-dupont-marie.csv');
  });

  it('« Sans compte » masque le choix d’une personne', async () => {
    render(<AuditExportDialog initial={{}} onClose={() => {}} />);
    expect(screen.getByRole('combobox')).toBeTruthy();
    const trigger = screen.getByRole('button', { name: /author_all|Tout le monde/ });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('button', { name: /author_system|Sans compte/ }));
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('choix d’une personne', () => {
  beforeEach(() => { api.get.mockReset(); });

  it('ne cherche rien avant 2 lettres', async () => {
    expect(await searchAuditPeople('d', 'all')).toEqual([]);
    expect(api.get).not.toHaveBeenCalled();
  });

  it('« Étudiants » ne cherche que parmi les étudiants', async () => {
    api.get.mockImplementation(() => page([{ email: 'a@iticparis.com', firstName: 'A', lastName: 'B' }] as never));
    const people = await searchAuditPeople('ab', 'students');
    expect(api.get.mock.calls.map((c) => c[0])).toEqual(['/dashboard/students']);
    expect(people[0].role).toBe('STUDENT');
  });

  it('« Personnel » distingue conseillers et administrateurs', async () => {
    api.get.mockImplementation(() => page([
      { email: 'c@iticparis.com', firstName: 'C', lastName: 'C', role: { id: 2, name: 'ADVISOR' } },
      { email: 'a@iticparis.com', firstName: 'A', lastName: 'A', role: { id: 1, name: 'ADMIN' } },
    ] as never));
    const people = await searchAuditPeople('iticparis', 'staff');
    expect(api.get.mock.calls.map((c) => c[0])).toEqual(['/advisors']);
    expect(people.map((p) => p.role)).toEqual(['ADMIN', 'ADVISOR']);
  });

  it('une même adresse n’apparaît qu’une fois', async () => {
    api.get.mockImplementation(() => page([{ email: 'X@iticparis.com', firstName: 'X', lastName: 'X' }] as never));
    expect(await searchAuditPeople('xx', 'all')).toHaveLength(1);
  });

  it('le filtre garde l’e-mail exact de l’auteur, pas les actions qui le citent', () => {
    const logs = [{ ...log('STUDENT', 'a'), actorEmail: 'Marie@ITICparis.com' }, { ...log('ADMIN', 'b'), description: 'marie@iticparis.com' }];
    expect(filterByPerson(logs, 'marie@iticparis.com').map((l) => l.id)).toEqual(['a']);
  });

  it('changer d’auteur retire une personne qui ne correspond plus', () => {
    expect(personMatchesAuthor('STUDENT', 'staff')).toBe(false);
    expect(personMatchesAuthor('ADMIN', 'staff')).toBe(true);
    expect(personMatchesAuthor('ADVISOR', 'system')).toBe(false);
  });
});
