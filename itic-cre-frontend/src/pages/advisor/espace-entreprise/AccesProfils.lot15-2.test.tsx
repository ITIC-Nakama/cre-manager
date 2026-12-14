/**
 * Lot 15.2 (Espace entreprise v2) : page d'arrivée du lien d'accès (jeton envoyé au serveur puis retiré de l'adresse,
 * lien expiré), onglet « Entreprises » du back-office (fiche, consultations, retrait de l'accès), durée du lien réglable
 * (1 à 365 jours) et compétences clés de l'étudiant. Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyAccessPage from '../../public/entreprise/CompanyAccessPage';
import CompaniesTab from './CompaniesTab';
import SettingsTab from './SettingsTab';
import CompanySpaceCard from '../../../components/dashboard/parametres/CompanySpaceCard';
import type { AdminCompany, CompanySpaceSettings } from '../../../api-s/requests/CompanySpaceRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const ok = <T,>(data: T) => Promise.resolve({ data: { data } });
/** Lot 15.3 : section « Validation des offres » des Réglages (réponse à part). */
const offerSettings = { roles: [], jobTitles: [], validatorIds: [], dailyCap: 3, staff: [], knownJobTitles: [], validators: [] };

function wrap(ui: React.ReactElement, path = '/') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/entreprise/candidats" element={<p>Nos candidats</p>} />
                    <Route path="*" element={ui} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
});

describe('Lot 15.2 : page du lien d’accès', () => {
    it('jeton du fragment (#jeton=) envoyé au serveur, retiré de la barre d’adresse, puis « Nos candidats »', async () => {
        window.history.replaceState(null, '', '/entreprise/acces#jeton=jeton-fictif');
        const replace = vi.spyOn(window.history, 'replaceState');
        api.post.mockReturnValue(ok({ active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
            phone: null, expiresAt: '2027-01-30T10:00:00Z' }));
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            wrap(<CompanyAccessPage />, '/entreprise/acces');
            expect(replace.mock.calls.map((c) => c[2])).toContain('/entreprise/acces');
            expect(window.location.search).toBe('');
            expect(window.location.hash).toBe('');
            await flush();
            expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces/ouvrir', { token: 'jeton-fictif' }, { params: {} });
            expect(screen.getByText('Accès ouvert')).toBeTruthy();
            expect(screen.getByText(/Bienvenue Acme Fictive/)).toBeTruthy();
            await act(async () => { vi.advanceTimersByTime(1600); });
            expect(screen.getByText('Nos candidats')).toBeTruthy();
        } finally {
            vi.useRealTimers();
            replace.mockRestore();
        }
    });

    it('page quittée avant la redirection : aucune navigation après coup', async () => {
        window.history.replaceState(null, '', '/entreprise/acces#jeton=jeton-fictif');
        api.post.mockReturnValue(ok({ active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
            phone: null, expiresAt: '2027-01-30T10:00:00Z' }));
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const clear = vi.spyOn(globalThis, 'clearTimeout');
        try {
            const view = wrap(<CompanyAccessPage />, '/entreprise/acces');
            await flush();
            expect(screen.getByText('Accès ouvert')).toBeTruthy();
            view.unmount();
            expect(clear).toHaveBeenCalled();
            await act(async () => { vi.advanceTimersByTime(1600); });
            expect(screen.queryByText('Nos candidats')).toBeNull();
        } finally {
            clear.mockRestore();
            vi.useRealTimers();
        }
    });

    it('ancien format (?jeton=) toujours accepté ; lien expiré ou retiré (410) : message du serveur, aucun accès', async () => {
        api.post.mockRejectedValue({ response: { status: 410, data: { message: 'Ce lien a expiré. Demandez-en un nouveau.' } } });
        wrap(<CompanyAccessPage />, '/entreprise/acces?jeton=vieux-jeton');
        await flush();
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces/ouvrir', { token: 'vieux-jeton' }, { params: {} });
        expect(screen.getByText('Ce lien n’est plus valable')).toBeTruthy();
        expect(screen.getByText('Ce lien a expiré. Demandez-en un nouveau.')).toBeTruthy();
    });

    it('sans jeton : formulaire « J’ai déjà un accès » (lot 15.6), aucun appel d’ouverture', async () => {
        wrap(<CompanyAccessPage />, '/entreprise/acces');
        await flush();
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByTestId('access-resend')).toBeTruthy();
        expect(screen.getByTestId('resend-form')).toBeTruthy();
    });
});

const company = (over: Partial<AdminCompany> = {}): AdminCompany => ({
    id: 'c1', companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test', phone: '0102030405',
    siret: '12345678900012', headcount: '20 à 49 salariés', nafCode: '70.22Z', idcc: null, createdAt: '2026-12-01T10:00:00Z',
    lastVisitAt: '2026-12-08T10:00:00Z', accessExpiresAt: '2027-01-07T10:00:00Z', profileViews: 2, cvViews: 1, offers: 1, ...over,
});

describe('Lot 15.2 : onglet « Entreprises »', () => {
    it('liste en erreur : message, pas de chargement sans fin', async () => {
        api.get.mockRejectedValue({ response: { status: 500 } });
        wrap(<CompaniesTab />);
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.getByText('La liste des entreprises n’a pas pu être chargée.')).toBeTruthy();
    });

    it('fiche, consultations (profil et CV), retrait de l’accès après confirmation', async () => {
        api.get.mockImplementation((url: string) => {
            if (url === '/company-space/companies') return ok([company(), company({ id: 'c2', companyName: 'Sans Accès SARL', accessExpiresAt: null, siret: null, headcount: null, nafCode: null })]);
            if (url === '/company-space/companies/c1/views') return ok([
                { viewedAt: '2026-12-08T10:00:00Z', kind: 'CV', studentId: 's1', studentName: 'Lina Martin', promotion: 'Bachelor RH 2026-2027' },
                { viewedAt: '2026-12-08T09:59:00Z', kind: 'PROFILE', studentId: 's1', studentName: 'Lina Martin', promotion: 'Bachelor RH 2026-2027' },
            ]);
            return ok(null);
        });
        api.post.mockReturnValue(ok({ revoked: 1 }));
        wrap(<CompaniesTab />);
        const rows = await screen.findAllByTestId('company-row');
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText(/SIRET 12345678900012 · 20 à 49 salariés · NAF 70.22Z/)).toBeTruthy();
        expect(within(rows[0]).getByText(/2 profil\(s\) et 1 CV ouverts · 1 offre\(s\) déposée\(s\)/)).toBeTruthy();
        expect(within(rows[1]).getByText('Sans accès')).toBeTruthy();
        expect(within(rows[1]).getByText('Fiche saisie à la main')).toBeTruthy();
        expect(within(rows[1]).queryByRole('button', { name: /Retirer l’accès/ })).toBeNull();

        fireEvent.click(within(rows[0]).getByRole('button', { name: 'Consultations (3)' }));
        const views = await screen.findByRole('dialog', { name: 'Consultations de Acme Fictive' });
        expect(await within(views).findByText('CV ouvert')).toBeTruthy();
        expect(within(views).getByText('Profil complet')).toBeTruthy();
        fireEvent.click(within(views).getByRole('button', { name: 'Fermer' }));

        fireEvent.click(within(rows[0]).getByRole('button', { name: /Retirer l’accès/ }));
        expect(api.post).not.toHaveBeenCalled();
        const buttons = screen.getAllByRole('button', { name: /Retirer l’accès/ });
        await act(async () => { fireEvent.click(buttons[buttons.length - 1]); });
        expect(api.post).toHaveBeenCalledWith('/company-space/companies/c1/revoke');
    });
});

const settings: CompanySpaceSettings = {
    homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null,
    promotionIntro: 'Les CV de {formation}.', warningText: null, notificationEmail: null, privateAccess: false, accessKey: 'cle',
    hideEmptyPrograms: true, levelColorBts: '#06b6d4', levelColorBachelor: '#3b82f6', levelColorMastere: '#8b5cf6', accessLinkDays: 30,
};

describe('Lot 15.2 : durée du lien d’accès (réglages)', () => {
    it('30 jours par défaut ; hors de 1 à 365 : enregistrement bloqué ; 60 : envoyé avec les réglages de la section (lot 15.4)', async () => {
        api.get.mockImplementation((url: string) => ok(url.includes('offer-settings') ? offerSettings : settings));
        api.put.mockImplementation((_u: string, body: Partial<CompanySpaceSettings>) => ok({ ...settings, ...body }));
        wrap(<SettingsTab isAdmin />);
        const input = await screen.findByLabelText(/Durée du lien d’accès/) as HTMLInputElement;
        const save = screen.getByTestId('save-access') as HTMLButtonElement;
        expect(input.value).toBe('30');
        for (const bad of ['0', '366', '2.5']) {
            fireEvent.change(input, { target: { value: bad } });
            expect(save.disabled).toBe(true);
        }
        fireEvent.change(input, { target: { value: '60' } });
        expect(save.disabled).toBe(false);
        await act(async () => { fireEvent.click(save); });
        expect(api.put).toHaveBeenCalledWith('/company-space/settings', {
            accessLinkDays: 60, accessApprovalRequired: false, companyRetentionMonths: 12,
        });
    });

    it('conseiller : champ en lecture seule, pas de bouton', async () => {
        api.get.mockImplementation((url: string) => ok(url.includes('offer-settings') ? offerSettings : settings));
        wrap(<SettingsTab isAdmin={false} />);
        expect((await screen.findByLabelText(/Durée du lien d’accès/) as HTMLInputElement).disabled).toBe(true);
        expect(screen.queryByTestId('save-access')).toBeNull();
    });
});

describe('Lot 15.2 : compétences clés de l’étudiant', () => {
    it('trois champs préremplis ; enregistrement des compétences non vides, sans toucher à la visibilité', async () => {
        api.get.mockReturnValue(ok({ visible: true, keySkills: ['Paie'] }));
        api.put.mockImplementation((_u: string, body: { keySkills: string[] }) => ok({ visible: true, keySkills: body.keySkills }));
        wrap(<CompanySpaceCard />);
        const save = await screen.findByRole('button', { name: 'Enregistrer mes compétences' }) as HTMLButtonElement;
        expect((screen.getByLabelText('Compétence 1') as HTMLInputElement).value).toBe('Paie');
        expect((screen.getByLabelText('Compétence 2') as HTMLInputElement).value).toBe('');
        expect(save.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText('Compétence 3'), { target: { value: '  SIRH  ' } });
        expect(save.disabled).toBe(false);
        await act(async () => { fireEvent.click(save); });
        expect(api.put).toHaveBeenCalledWith('/me/company-space', { keySkills: ['Paie', 'SIRH'] });
        expect(api.put.mock.calls[0][1]).not.toHaveProperty('visible');
    });
});
