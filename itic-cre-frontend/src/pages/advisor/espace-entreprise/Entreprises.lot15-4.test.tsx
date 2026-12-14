/**
 * Lot 15.4 (Espace entreprise v2) : onglet « Entreprises » (demandes d'accès à valider, recherche, export CSV, bloquer,
 * supprimer réservé aux admins), Réglages (validation des demandes, conservation, candidats visibles), libellé
 * « Entreprise · nom » dans la messagerie, mention « déclarées par l'étudiant ». Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompaniesTab from './CompaniesTab';
import SettingsTab from './SettingsTab';
import { companiesCsv, csvCell } from './companiesCsv';
import MessageList from '../../../components/conversation/MessageList';
import { Skills } from '../../../components/company/FullProfileModal';
import type { AdminCompany, CompanyAccessRequest, CompanySpaceSettings } from '../../../api-s/requests/CompanySpaceRequest';
import type { ConversationMessage } from '../../../types/models/Conversation';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const ok = <T,>(data: T) => Promise.resolve({ data: { data } });
const offerSettings = { roles: [], jobTitles: [], validatorIds: [], dailyCap: 3, staff: [], knownJobTitles: [], validators: [] };

function wrap(ui: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>{ui}</MemoryRouter>
        </QueryClientProvider>,
    );
}

const company = (over: Partial<AdminCompany> = {}): AdminCompany => ({
    id: 'c1', companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test', phone: '0102030405',
    siret: '12345678900012', headcount: '20 à 49 salariés', nafCode: '70.22Z', idcc: '1486', createdAt: '2026-12-01T10:00:00Z',
    lastVisitAt: '2026-12-08T10:00:00Z', accessExpiresAt: '2027-01-07T10:00:00Z', profileViews: 2, cvViews: 1, offers: 1,
    blocked: false, blockedAt: null, approvedAt: '2026-12-01T10:00:00Z', ...over,
});

const request = (over: Partial<CompanyAccessRequest> = {}): CompanyAccessRequest => ({
    id: 'r1', createdAt: '2026-12-09T09:00:00Z', companyId: 'c9', firstRequest: true, companyName: 'Rho Fictive',
    contactName: 'Léa Petit', email: 'lea@rho-fictive.test', phone: null, siret: null, headcount: null, nafCode: null, idcc: null,
    offerTitle: 'Alternant(e) RH', ...over,
});

function mockCompanies(companies: AdminCompany[], requests: CompanyAccessRequest[] = [], canDecide = true) {
    api.get.mockImplementation((url: string) => {
        if (url === '/company-space/companies') return ok(companies);
        if (url === '/company-space/access-requests') return ok({ content: requests, canDecide });
        return ok(null);
    });
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('Lot 15.4 : demandes d’accès à valider', () => {
    it('file vide : aucune section ; sinon la demande, « Première demande », l’offre jointe ; « Accorder » appelle le serveur', async () => {
        mockCompanies([company()], [request()]);
        api.post.mockReturnValue(Promise.resolve({ data: null }));
        wrap(<CompaniesTab />);
        const item = await screen.findByTestId('access-request');
        expect(within(item).getByText('Première demande')).toBeTruthy();
        expect(within(item).getByText('Avec une offre : Alternant(e) RH')).toBeTruthy();
        expect(screen.getByText('Demandes d’accès à valider (1)')).toBeTruthy();
        await act(async () => { fireEvent.click(within(item).getByRole('button', { name: 'Accorder l’accès à Rho Fictive' })); });
        expect(api.post).toHaveBeenCalledWith('/company-space/access-requests/r1/approve');
    });

    it('non-valideur : file en lecture seule, sans « Accorder » ni « Refuser »', async () => {
        mockCompanies([], [request()], false);
        wrap(<CompaniesTab />);
        const item = await screen.findByTestId('access-request');
        expect(within(item).queryByRole('button')).toBeNull();
        expect(screen.getByText(/vous voyez la file en lecture seule/)).toBeTruthy();
    });

    it('file en erreur : message, et la liste des entreprises reste affichée', async () => {
        api.get.mockImplementation((url: string) => (url === '/company-space/access-requests'
            ? Promise.reject({ response: { status: 500 } }) : ok([company()])));
        wrap(<CompaniesTab />);
        expect(await screen.findByText('Les demandes d’accès à valider n’ont pas pu être chargées.')).toBeTruthy();
        expect(await screen.findByTestId('company-row')).toBeTruthy();
    });

    it('fenêtre « Refuser » : Échap la ferme sans rien envoyer', async () => {
        mockCompanies([], [request()]);
        wrap(<CompaniesTab />);
        fireEvent.click(within(await screen.findByTestId('access-request')).getByRole('button', { name: /Refuser/ }));
        expect(screen.getByRole('dialog')).toBeTruthy();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('sans demande : pas de section', async () => {
        mockCompanies([company()]);
        wrap(<CompaniesTab />);
        await screen.findAllByTestId('company-row');
        expect(screen.queryByTestId('access-request')).toBeNull();
    });

    it('« Refuser » : fenêtre avec motif et « Bloquer aussi » ; envoi du motif et du blocage', async () => {
        mockCompanies([], [request()]);
        api.post.mockReturnValue(Promise.resolve({ data: null }));
        wrap(<CompaniesTab />);
        fireEvent.click(within(await screen.findByTestId('access-request')).getByRole('button', { name: /Refuser/ }));
        const dialog = screen.getByRole('dialog', { name: 'Refuser la demande de Rho Fictive' });
        expect(within(dialog).getByText(/Sa fiche et son offre éventuelle sont effacées/)).toBeTruthy();
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Hors de nos formations.  ' } });
        fireEvent.click(within(dialog).getByRole('checkbox'));
        await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Refuser la demande' })); });
        expect(api.post).toHaveBeenCalledWith('/company-space/access-requests/r1/refuse', { reason: 'Hors de nos formations.', block: true });
    });

    it('demande suivante d’une entreprise déjà en attente : pas « Première demande », la fiche reste', async () => {
        mockCompanies([], [request({ firstRequest: false })]);
        wrap(<CompaniesTab />);
        const item = await screen.findByTestId('access-request');
        expect(within(item).queryByText('Première demande')).toBeNull();
        fireEvent.click(within(item).getByRole('button', { name: /Refuser/ }));
        expect(screen.getByText(/Sa fiche reste/)).toBeTruthy();
    });
});

describe('Lot 15.4 : écran Entreprises', () => {
    it('recherche (nom, e-mail, SIRET) ; aucun résultat : message ; export du nombre affiché', async () => {
        mockCompanies([company(), company({ id: 'c2', companyName: 'Beta Fictive', email: 'rh@beta-fictive.test', siret: '98765432100019' })]);
        wrap(<CompaniesTab />);
        expect(await screen.findAllByTestId('company-row')).toHaveLength(2);
        expect(screen.getByRole('button', { name: /Exporter \(2\)/ })).toBeTruthy();
        const search = screen.getByLabelText('Rechercher une entreprise');
        fireEvent.change(search, { target: { value: '9876' } });
        expect(screen.getAllByTestId('company-row')).toHaveLength(1);
        expect(screen.getByText('Beta Fictive')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Exporter \(1\)/ })).toBeTruthy();
        fireEvent.change(search, { target: { value: 'ACME-FICTIVE' } });
        expect(screen.getByText('Acme Fictive')).toBeTruthy();
        fireEvent.change(search, { target: { value: 'introuvable' } });
        expect(screen.getByText('Aucune entreprise ne correspond à cette recherche.')).toBeTruthy();
        expect((screen.getByRole('button', { name: /Exporter \(0\)/ }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('bloquer après confirmation ; entreprise bloquée : pastille, « Débloquer », plus de « Retirer l’accès »', async () => {
        mockCompanies([company(), company({ id: 'c2', companyName: 'Bloquée Fictive', blocked: true, blockedAt: '2026-12-05T10:00:00Z' })]);
        api.put.mockReturnValue(ok(company({ blocked: true })));
        wrap(<CompaniesTab />);
        const rows = await screen.findAllByTestId('company-row');
        expect(within(rows[1]).getByText(/Bloquée depuis le/)).toBeTruthy();
        expect(within(rows[1]).queryByRole('button', { name: /Retirer l’accès/ })).toBeNull();
        expect(within(rows[1]).getByRole('button', { name: /Débloquer/ })).toBeTruthy();

        fireEvent.click(within(rows[0]).getByRole('button', { name: 'Bloquer Acme Fictive' }));
        expect(api.put).not.toHaveBeenCalled();
        expect(screen.getByText('Bloquer Acme Fictive ?')).toBeTruthy();
        const confirm = screen.getAllByRole('button', { name: /^Bloquer$/ });
        await act(async () => { fireEvent.click(confirm[confirm.length - 1]); });
        expect(api.put).toHaveBeenCalledWith('/company-space/companies/c1/blocked', { blocked: true });

        await act(async () => { fireEvent.click(within(rows[1]).getByRole('button', { name: 'Débloquer Bloquée Fictive' })); });
        expect(api.put).toHaveBeenCalledWith('/company-space/companies/c2/blocked', { blocked: false });
    });

    it('fiche jamais validée (demande en attente) : « En attente de validation », pas « Sans accès »', async () => {
        mockCompanies([company({ approvedAt: null, accessExpiresAt: null })]);
        wrap(<CompaniesTab />);
        const row = await screen.findByTestId('company-row');
        expect(within(row).getByText('En attente de validation')).toBeTruthy();
        expect(within(row).queryByText('Sans accès')).toBeNull();
    });

    it('« Supprimer » : administrateurs seulement, après confirmation', async () => {
        mockCompanies([company()]);
        const view = wrap(<CompaniesTab />);
        await screen.findByTestId('company-row');
        expect(screen.queryByRole('button', { name: 'Supprimer la fiche de Acme Fictive' })).toBeNull();
        view.unmount();

        api.delete.mockReturnValue(Promise.resolve({ data: null }));
        wrap(<CompaniesTab isAdmin />);
        fireEvent.click(await screen.findByRole('button', { name: 'Supprimer la fiche de Acme Fictive' }));
        expect(api.delete).not.toHaveBeenCalled();
        const confirm = screen.getAllByRole('button', { name: /^Supprimer$/ });
        await act(async () => { fireEvent.click(confirm[confirm.length - 1]); });
        expect(api.delete).toHaveBeenCalledWith('/company-space/companies/c1');
    });

    it('supprimer une fiche bloquée : la confirmation dit que le blocage est conservé (SIRET et empreinte de l’e-mail)', async () => {
        mockCompanies([company({ blocked: true, blockedAt: '2026-12-05T10:00:00Z' })]);
        wrap(<CompaniesTab isAdmin />);
        fireEvent.click(await screen.findByRole('button', { name: 'Supprimer la fiche de Acme Fictive' }));
        expect(screen.getByText(/Cette entreprise est bloquée : elle le reste/)).toBeTruthy();
        expect(screen.queryByText(/lève aussi le blocage/)).toBeNull();
    });

    it('entreprises supprimées restées bloquées : SIRET et dates ; « Lever le blocage » après confirmation ; liste vide : pas de section', async () => {
        const blocked = [
            { id: 'b1', siret: '98765432100019', blockedAt: '2026-12-05T10:00:00Z', deletedAt: '2026-12-08T10:00:00Z' },
            { id: 'b2', siret: null, blockedAt: '2026-12-06T10:00:00Z', deletedAt: '2026-12-07T10:00:00Z' },
        ];
        api.get.mockImplementation((url: string) => {
            if (url === '/company-space/companies') return ok([company()]);
            if (url === '/company-space/access-requests') return ok({ content: [], canDecide: true });
            if (url === '/company-space/blocked-companies') return ok(blocked);
            return ok(null);
        });
        api.delete.mockReturnValue(Promise.resolve({ data: null }));
        const view = wrap(<CompaniesTab />);
        const rows = await screen.findAllByTestId('blocked-deleted');
        expect(rows).toHaveLength(2);
        expect(screen.getByText('Entreprises supprimées restées bloquées (2)')).toBeTruthy();
        expect(within(rows[0]).getByText('SIRET 98765432100019')).toBeTruthy();
        expect(within(rows[1]).getByText('Sans SIRET (adresse e-mail seulement)')).toBeTruthy();
        fireEvent.click(within(rows[0]).getByRole('button', { name: 'Lever le blocage (SIRET 98765432100019)' }));
        expect(api.delete).not.toHaveBeenCalled();
        const confirm = screen.getAllByRole('button', { name: /^Lever le blocage$/ });
        await act(async () => { fireEvent.click(confirm[confirm.length - 1]); });
        expect(api.delete).toHaveBeenCalledWith('/company-space/blocked-companies/b1');
        view.unmount();

        mockCompanies([company()]);
        wrap(<CompaniesTab />);
        await screen.findByTestId('company-row');
        expect(screen.queryByTestId('blocked-deleted')).toBeNull();
    });

    it('CSV : formules neutralisées, guillemets doublés, « ; », BOM et CRLF', () => {
        expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
        expect(csvCell('+33 1 02')).toBe('"\'+33 1 02"');
        expect(csvCell('@SUM')).toBe('"\'@SUM"');
        expect(csvCell('-2')).toBe('"\'-2"');
        expect(csvCell(null)).toBe('""');
        expect(csvCell(3)).toBe('"3"');
        const csv = companiesCsv([company({ companyName: 'Acme; "Fictive"', blocked: true })]);
        expect(csv.startsWith('﻿"Entreprise";"Contact"')).toBe(true);
        const lines = csv.split('\r\n');
        expect(lines).toHaveLength(3);
        expect(lines[2]).toBe('');
        expect(lines[1]).toContain('"Acme; ""Fictive"""');
        expect(lines[1]).toContain('"2026-12-08"');
        // Date de Paris : une visite à 0 h 30 (23 h 30 UTC la veille) est datée du jour même.
        const late = companiesCsv([company({ lastVisitAt: '2026-12-08T23:30:00Z' })]).split(/\r\n/)[1];
        expect(late).toContain('"2026-12-09"');
        expect(lines[1].endsWith('"oui"')).toBe(true);
    });
});

const settings: CompanySpaceSettings = {
    homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null,
    promotionIntro: 'Les CV de {formation}.', warningText: null, notificationEmail: null, privateAccess: false, accessKey: 'cle',
    hideEmptyPrograms: true, levelColorBts: '#06b6d4', levelColorBachelor: '#3b82f6', levelColorMastere: '#8b5cf6', accessLinkDays: 30,
    accessApprovalRequired: false, candidateContractRule: 'EXCEPT_STAGE', companyRetentionMonths: 12,
};

describe('Lot 15.4 : Réglages', () => {
    it('validation des demandes et conservation (1 à 36 mois) enregistrées avec la durée du lien', async () => {
        api.get.mockImplementation((url: string) => ok(url.includes('offer-settings') ? offerSettings : settings));
        api.put.mockImplementation((_u: string, body: Partial<CompanySpaceSettings>) => ok({ ...settings, ...body }));
        wrap(<SettingsTab isAdmin />);
        const retention = await screen.findByLabelText(/Effacer les entreprises sans visite après/) as HTMLInputElement;
        expect(retention.value).toBe('12');
        expect((screen.getByLabelText(/Accordées automatiquement/) as HTMLInputElement).checked).toBe(true);
        const save = screen.getByTestId('save-access') as HTMLButtonElement;
        for (const bad of ['0', '37', '1.5']) {
            fireEvent.change(retention, { target: { value: bad } });
            expect(save.disabled).toBe(true);
        }
        fireEvent.change(retention, { target: { value: '6' } });
        fireEvent.click(screen.getByLabelText(/Après validation par ITIC/));
        await act(async () => { fireEvent.click(save); });
        expect(api.put).toHaveBeenCalledWith('/company-space/settings', {
            accessLinkDays: 30, accessApprovalRequired: true, companyRetentionMonths: 6,
        });
    });

    it('candidats visibles : 3 choix (stage visible par défaut) ; « Masquer aussi les étudiants en stage » envoyé seul', async () => {
        api.get.mockImplementation((url: string) => ok(url.includes('offer-settings') ? offerSettings : settings));
        api.put.mockImplementation((_u: string, body: Partial<CompanySpaceSettings>) => ok({ ...settings, ...body }));
        wrap(<SettingsTab isAdmin />);
        const section = await screen.findByTestId('candidate-settings');
        expect(within(section).getAllByRole('radio')).toHaveLength(3);
        expect((within(section).getByLabelText(/Masquer les étudiants en alternance ou en contrat/) as HTMLInputElement).checked).toBe(true);
        fireEvent.click(within(section).getByLabelText(/Masquer aussi les étudiants en stage/));
        await act(async () => { fireEvent.click(within(section).getByTestId('save-candidates')); });
        expect(api.put).toHaveBeenCalledWith('/company-space/settings', { candidateContractRule: 'ALL' });
    });

    it('conseiller : choix en lecture seule, pas de bouton', async () => {
        api.get.mockImplementation((url: string) => ok(url.includes('offer-settings') ? offerSettings : settings));
        wrap(<SettingsTab isAdmin={false} />);
        const section = await screen.findByTestId('candidate-settings');
        within(section).getAllByRole('radio').forEach((r) => expect((r as HTMLInputElement).disabled).toBe(true));
        expect(screen.queryByTestId('save-candidates')).toBeNull();
        expect((screen.getByLabelText(/Effacer les entreprises sans visite après/) as HTMLInputElement).disabled).toBe(true);
    });
});

const message = (over: Partial<ConversationMessage>): ConversationMessage => ({
    id: 1, body: 'Bonjour', createdAt: '2026-12-09T09:00:00Z', fromStudent: false, mine: false, authorId: 'u1',
    authorFirstName: 'Nadia', authorLastName: 'Conseil', authorRole: 'ADVISOR', formerStaff: false, companyName: null, ...over,
});

describe('Lot 15.4 : messagerie', () => {
    const list = (audience: 'staff' | 'student', messages: ConversationMessage[]) => render(
        <MessageList messages={messages} audience={audience} firstUnreadId={null} hasMore={false} loadingMore={false}
            onLoadMore={() => {}} empty={<p>Vide</p>} />,
    );

    it('étudiant : « Entreprise · nom » sur le message de l’offre, couleur propre ; message de l’équipe distinct', () => {
        list('student', [
            message({ id: 1, companyName: 'Phi Fictive', body: 'Offre proposée par Phi Fictive' }),
            message({ id: 2, body: 'Pensez à relancer.' }),
            message({ id: 3, fromStudent: true, mine: true, authorRole: 'STUDENT', authorFirstName: 'Zoé', authorLastName: 'Test', body: 'Merci' }),
        ]);
        expect(screen.getByTestId('company-label').textContent).toBe('Entreprise · Phi Fictive');
        expect(screen.getByText('Offre proposée par Phi Fictive').closest('[data-sender]')?.getAttribute('data-sender')).toBe('company');
        expect(screen.getByText('Pensez à relancer.').closest('[data-sender]')?.getAttribute('data-sender')).toBe('team');
        expect(screen.getByText('Merci').closest('[data-sender]')?.getAttribute('data-sender')).toBe('student');
        expect(screen.getByText('Nadia Conseil · équipe CRE')).toBeTruthy();
        const company = screen.getByText('Offre proposée par Phi Fictive').closest('[data-sender]')!.className;
        const team = screen.getByText('Pensez à relancer.').closest('[data-sender]')!.className;
        expect(company).not.toBe(team);
    });

    it('équipe : « Entreprise · nom · validée par » la personne qui a validé', () => {
        list('staff', [message({ companyName: 'Phi Fictive' })]);
        expect(screen.getByTestId('company-label').textContent).toBe('Entreprise · Phi Fictive · validée par Nadia Conseil');
    });

    it('fiche de l’entreprise effacée : « Entreprise supprimée », couleur de l’entreprise (étudiant et équipe)', () => {
        const view = list('student', [message({ companyName: null, companyDeleted: true, body: 'Offre transmise' })]);
        expect(screen.getByTestId('company-label').textContent).toBe('Entreprise supprimée');
        expect(screen.getByText('Offre transmise').closest('[data-sender]')?.getAttribute('data-sender')).toBe('company');
        view.unmount();
        list('staff', [message({ companyName: null, companyDeleted: true })]);
        expect(screen.getByTestId('company-label').textContent).toBe('Entreprise supprimée · validée par Nadia Conseil');
    });

    const offerBody = "Offre proposée par Phi Fictive (relue par l'équipe) : Vendeur(se)\nDémarrage : 01/02/2027 · Lieu : Paris"
        + "\n\nVoir l'offre et postuler : http://localhost:5173/student/offres?offre=j9";

    it('corrections du 12/12 — entreprise supprimée : « Voir l’offre et postuler » désactivé avec la mention « Offre retirée »', () => {
        const view = list('student', [message({ companyName: null, companyDeleted: true, body: offerBody })]);
        expect(screen.getByTestId('offer-withdrawn').textContent).toContain('Offre retirée');
        expect(screen.queryByTestId('offer-link')).toBeNull();
        expect(screen.queryByText(/offre=j9/)).toBeNull();
        view.unmount();
        // Côté équipe aussi : plus d'adresse morte dans le fil.
        list('staff', [message({ companyName: null, companyDeleted: true, body: offerBody })]);
        expect(screen.getByTestId('offer-withdrawn').textContent).toContain('Offre retirée');
        expect(screen.queryByText(/offre=j9/)).toBeNull();
    });

    it('corrections du 12/12 — entreprise toujours là : « Voir l’offre et postuler » est un vrai lien pour l’étudiant', () => {
        list('student', [message({ companyName: 'Phi Fictive', body: offerBody })]);
        const link = screen.getByTestId('offer-link');
        expect(link.getAttribute('href')).toBe('http://localhost:5173/student/offres?offre=j9');
        expect(screen.queryByTestId('offer-withdrawn')).toBeNull();
    });
});

describe('Lot 15.4 : compétences déclarées', () => {
    it('saisies par l’étudiant : mention sous la liste ; issues du CV validé : pas de mention', () => {
        const view = render(<Skills skills={['Paie', 'SIRH']} declared />);
        expect(screen.getByTestId('skills-declared').textContent).toBe('Compétences déclarées par l’étudiant');
        view.unmount();
        render(<Skills skills={['Paie']} />);
        expect(screen.queryByTestId('skills-declared')).toBeNull();
    });
});
