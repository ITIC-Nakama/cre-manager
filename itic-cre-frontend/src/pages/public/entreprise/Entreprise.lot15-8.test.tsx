/**
 * Lot 15.8 — corrections du Pôle Entreprises du 16/12 : noms complets et niveaux Bac+ (points 2 et 3), recherche sans
 * résultat jamais vide (point 1), dépôt d'offre depuis un profil (point 5), demandes de rendez-vous dans le back-office
 * et messages des entreprises côté étudiant (point 6). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyDirectoryPage from './CompanyDirectoryPage';
import CompanyDepositPage from './CompanyDepositPage';
import RequestsTab from '../../advisor/espace-entreprise/RequestsTab';
import StudentMessagesPage from '../../student/messages/StudentMessagesPage';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null,
    phone: null, warningText: null, offerReviewDelay: '2 jours ouvrés' };
const directory = {
    texts, levelColors: {},
    levels: [{ level: 'BTS', domains: [{ domain: 'Commerce', programs: [
        { slug: 'bts-ci1a', label: 'CI - 1A', displayName: 'Commerce international · 1re année', cvCount: 7 },
        { slug: 'bts-mco1a', label: 'MCO - 1A', displayName: 'Management commercial opérationnel (MCO) · 1re année', cvCount: 8 },
    ] }] }],
};
const noAccess = { active: false, companyName: null, contactName: null, email: null, phone: null, expiresAt: null };

function serve(search?: unknown) {
    api.get.mockImplementation((url: string) => {
        if (url.startsWith('/public/entreprise/annuaire')) return Promise.resolve({ data: { data: directory } });
        if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: noAccess } });
        if (url.startsWith('/public/entreprise/types-de-contrat')) return Promise.resolve({ data: { data: [] } });
        if (url.startsWith('/public/entreprise/recherche-candidats')) return Promise.resolve({ data: { data: search } });
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
    api.post.mockResolvedValue({ data: { data: [] } });
}

function mount(path: string, state?: unknown) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}>
                <Routes>
                    <Route path="/entreprise/candidats" element={<CompanyDirectoryPage />} />
                    <Route path="/entreprise/deposer-une-offre" element={<CompanyDepositPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

const settle = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
});

describe('Points 2 et 3 : noms complets et niveaux Bac+', () => {
    it('répertoire : « BTS · Bac+2 » et noms complets, plus aucune abréviation seule', async () => {
        serve();
        mount('/entreprise/candidats');
        await settle();
        expect(screen.getAllByText('BTS · Bac+2').length).toBeGreaterThan(0);
        expect(screen.getByText('Commerce international · 1re année')).toBeTruthy();
        expect(screen.queryByText('CI - 1A')).toBeNull();
    });
});

describe('Point 1 : recherche sans résultat', () => {
    it('formations du domaine le plus proche, « Déposer une offre » et « Le Pôle Entreprises cherche pour vous »', async () => {
        serve({ query: 'commerce export', total: 0, groups: [], suggestions: [
            { slug: 'bts-ci1a', displayName: 'Commerce international · 1re année', level: 'BTS', domain: 'Commerce', cvCount: 7 },
        ] });
        mount('/entreprise/candidats?q=commerce%20export');
        await settle(700);
        await settle();
        const empty = screen.getByTestId('search-empty');
        const suggestion = within(screen.getByTestId('search-suggestions')).getByRole('link');
        expect(suggestion.getAttribute('href')).toBe('/entreprise/candidats/bts-ci1a');
        expect(suggestion.textContent).toContain('Commerce international · 1re année');
        expect(within(empty).getByTestId('search-empty-deposit').getAttribute('href')).toBe('/entreprise/deposer-une-offre');
        fireEvent.click(within(empty).getByTestId('search-empty-contact'));
        const dialog = screen.getByRole('dialog', { name: 'Contactez-nous' });
        expect((within(dialog).getByLabelText(/^Message/) as HTMLTextAreaElement).value).toContain('« commerce export »');
    });
});

describe('Point 5 : « Déposer une offre » depuis un profil', () => {
    it('formation du profil cochée d’avance, mention du profil, liste des formations groupée par niveau', async () => {
        serve();
        mount('/entreprise/deposer-une-offre', { fromProfile: { slug: 'bts-ci1a', studentId: 's1', name: 'Inès B.', formation: 'Commerce international · 1re année' } });
        await settle();
        expect(screen.getByTestId('deposit-from-profile').textContent).toContain('Inès B.');
        // La formation du profil est déjà choisie (puce), et n'est plus proposée dans la liste.
        expect(screen.getByRole('button', { name: 'Retirer Commerce international · 1re année' })).toBeTruthy();
        const group = document.querySelector('optgroup[label="BTS · Bac+2"]');
        expect(group).toBeTruthy();
        expect(Array.from(group!.querySelectorAll('option')).map((o) => o.textContent)).toEqual(['Management commercial opérationnel (MCO) · 1re année']);
    });
});

describe('Point 6 : demandes de rendez-vous (back-office)', () => {
    it('format et créneaux affichés ; « Confirmer ce créneau » envoie le créneau choisi ; « Annuler la demande »', async () => {
        const meeting = {
            id: 'r1', status: 'NEW', createdAt: '2026-12-16T10:00:00Z', company: 'Acme Fictive', contactName: 'Paul Durand',
            email: 'paul@acme-fictive.test', phone: null, message: 'Poste de commercial export.', studentId: 's1',
            studentName: 'Inès Bfictive', programName: 'Commerce international · 1re année', programSlug: 'bts-ci1a',
            handledBy: null, handledAt: null, kind: 'MEETING', meetingFormat: 'VISIO', confirmedSlot: null,
            meetingSlots: [
                { value: '2027-01-06 10:00-12:00', label: 'mer. 06/01/2027, 10:00 – 12:00' },
                { value: '2027-01-08 14:00-17:00', label: 'ven. 08/01/2027, 14:00 – 17:00' },
            ],
        };
        api.get.mockResolvedValue({ data: { data: { content: [meeting], totalElements: 1, totalPages: 1, newCount: 1 } } });
        api.patch.mockResolvedValue({ data: { data: { ...meeting, status: 'CONFIRMED' } } });
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(<QueryClientProvider client={client}><MemoryRouter><RequestsTab /></MemoryRouter></QueryClientProvider>);
        await settle();
        const details = screen.getByTestId('meeting-details');
        expect(details.textContent).toContain('En visio');
        expect(details.textContent).toContain('ven. 08/01/2027, 14:00 – 17:00');
        expect(screen.getByText('Rendez-vous')).toBeTruthy();
        await act(async () => { fireEvent.click(within(details).getAllByTestId('meeting-confirm')[1]); });
        expect(api.patch).toHaveBeenCalledWith('/company-space/requests/r1/rendez-vous', { action: 'CONFIRM', slot: '2027-01-08 14:00-17:00' });
        await act(async () => { fireEvent.click(screen.getByTestId('meeting-cancel')); });
        expect(api.patch).toHaveBeenLastCalledWith('/company-space/requests/r1/rendez-vous', { action: 'CANCEL', slot: undefined });
    });
});

describe('Point 6 : messages des entreprises côté étudiant', () => {
    it('conversation « [Entreprise] » à côté du fil de l’équipe ; l’ouvrir la marque lue ; la réponse part', async () => {
        const companyThread = {
            id: 't1', companyName: 'Acme Fictive', contactName: 'Paul Durand', lastMessageAt: '2026-12-16T10:00:00Z', unread: true,
            messages: [{ id: 'm1', author: 'COMPANY', subject: 'Votre profil nous intéresse : Acme Fictive',
                body: 'Bonjour Inès, seriez-vous disponible pour un échange ?', createdAt: '2026-12-16T10:00:00Z' }],
        };
        api.get.mockImplementation((url: string) => {
            if (url === '/me/messages-entreprises') return Promise.resolve({ data: { data: [companyThread] } });
            if (url === '/conversation/me') {
                return Promise.resolve({ data: { data: { conversationId: null, messages: [], hasMore: false, unreadCount: 0, lastReadMessageId: 0,
                    studentLastReadMessageId: null, student: null, referent: null } } });
            }
            return Promise.reject({ response: { status: 500 } });
        });
        api.post.mockImplementation((url: string, body: unknown) => {
            if (url === '/me/messages-entreprises/t1/reponses') {
                return Promise.resolve({ data: { data: { id: 'm2', author: 'STUDENT', subject: null, body: (body as { body: string }).body, createdAt: '2026-12-16T11:00:00Z' } } });
            }
            return Promise.resolve({ data: { data: null } });
        });
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(<QueryClientProvider client={client}><MemoryRouter><StudentMessagesPage /></MemoryRouter></QueryClientProvider>);
        await settle(60);
        const tabs = screen.getByTestId('message-threads');
        fireEvent.click(within(tabs).getByRole('tab', { name: /Acme Fictive/ }));
        await settle();
        const view = screen.getByTestId('company-thread');
        expect(view.textContent).toContain('Bonjour Inès, seriez-vous disponible');
        expect(api.post).toHaveBeenCalledWith('/me/messages-entreprises/t1/lu');
        fireEvent.change(within(view).getByLabelText('Ta réponse'), { target: { value: 'Oui, avec plaisir.' } });
        await act(async () => { fireEvent.click(within(view).getByRole('button', { name: 'Envoyer' })); });
        expect(api.post).toHaveBeenCalledWith('/me/messages-entreprises/t1/reponses', { body: 'Oui, avec plaisir.' });
    });
});
