/**
 * Lot 15.6, étape 3 — filtres de la page d'une formation (sans serveur, gardés dans l'adresse), recherche
 * « Je cherche… » sur l'annuaire, page « Mes offres » (statuts, motif de refus, Modifier, « Poste pourvu »,
 * Dupliquer, demandes envoyées), formulaire « J'ai déjà un accès » (réponse neutre). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyProgramPage from './CompanyProgramPage';
import CompanyDirectoryPage from './CompanyDirectoryPage';
import CompanyOffersPage from './CompanyOffersPage';
import CompanyDepositPage from './CompanyDepositPage';
import CompanyAccessPage from './CompanyAccessPage';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = {
    homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null,
    phone: null, warningText: null, offerReviewDelay: '2 jours ouvrés',
};
const directory = {
    texts, levelColors: {},
    levels: [{ level: 'BACHELOR', domains: [{ domain: 'RH', programs: [
        { slug: 'bach-rh', label: 'RH', displayName: 'Bachelor RH', cvCount: 3 },
    ] }] }],
};
const programPage = {
    texts, slug: 'bach-rh', level: 'BACHELOR', domain: 'RH', label: 'RH', displayName: 'Bachelor RH',
    intro: 'Les CV du Bachelor RH.',
    candidates: [
        { id: 's1', name: 'Alice A.', initials: 'AA', formation: 'Bachelor RH', rhythm: '3j/2j', availability: 'Dès septembre', zone: 'Paris (75)', skills: ['Excel', 'Paie'], skillsDeclared: false },
        { id: 's2', name: 'Bruno B.', initials: 'BB', formation: 'Bachelor RH', rhythm: '4j/1j', availability: 'Dès janvier', zone: 'Créteil (94)', skills: ['Excel'], skillsDeclared: false },
        { id: 's3', name: 'Chloé C.', initials: 'CC', formation: 'Bachelor RH', rhythm: '3j/2j', availability: 'Dès septembre', zone: 'Paris (75)', skills: ['Paie'], skillsDeclared: false },
    ],
};
const withAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'rh@acme-fictive.test', phone: null, expiresAt: '2027-01-30T10:00:00Z' };
const noAccess = { active: false, companyName: null, contactName: null, email: null, phone: null, expiresAt: null };
const contractTypes = [{ id: 'ct-alt', label: 'Alternance', code: null }];

const pendingOffer = {
    id: 'o1', status: 'PENDING', title: 'Alternant(e) assistant(e) RH', startDate: '2027-09-01', location: 'Paris 11e',
    rhythm: '3 semaines / 1 semaine', remoteWork: 'HYBRID', missions: 'Gestion administrative.', candidateProfile: 'Rigueur.',
    salary: null, applyEmail: 'rh@acme-fictive.test', contractTypeId: 'ct-alt', contractTypeLabel: 'Alternance',
    programSlugs: ['bach-rh'], programNames: ['Bachelor RH'], programsUnknown: false, createdAt: '2026-12-10T10:00:00Z',
    decidedAt: null, refusalReason: null, filledAt: null, editable: true, canMarkFilled: false,
};
const approvedOffer = {
    ...pendingOffer, id: 'o2', status: 'APPROVED', title: 'Chargé(e) de paie', decidedAt: '2026-12-11T10:00:00Z',
    editable: false, canMarkFilled: true,
};
const refusedOffer = {
    ...pendingOffer, id: 'o3', status: 'REFUSED', title: 'Stagiaire mystère', decidedAt: '2026-12-11T11:00:00Z',
    refusalReason: 'Offre trop vague pour nos étudiants.', editable: false, canMarkFilled: false,
};
const mySpace = {
    offers: [pendingOffer, approvedOffer, refusedOffer],
    requests: [{ id: 'r1', programName: 'Bachelor RH', studentInitials: 'A. A.', createdAt: '2026-12-09T10:00:00Z', handled: false }],
};

type Served = { access?: unknown; search?: unknown; offers?: unknown };
function serve({ access = withAccess, search, offers = mySpace }: Served = {}) {
    api.get.mockImplementation((url: string, config?: { params?: { q?: string } }) => {
        if (url.startsWith('/public/entreprise/annuaire')) return Promise.resolve({ data: { data: directory } });
        if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: access } });
        if (url.startsWith('/public/entreprise/formations/')) return Promise.resolve({ data: { data: programPage } });
        if (url.startsWith('/public/entreprise/types-de-contrat')) return Promise.resolve({ data: { data: contractTypes } });
        if (url.startsWith('/public/entreprise/recherche-candidats')) {
            return Promise.resolve({ data: { data: search ?? { query: config?.params?.q ?? '', total: 0, groups: [] } } });
        }
        if (url.startsWith('/public/entreprise/mes-offres')) return Promise.resolve({ data: { data: offers } });
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
    api.post.mockImplementation((url: string) => {
        if (url.startsWith('/public/entreprise/offres/suggestions')) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: { data: null } });
    });
    api.put.mockResolvedValue({ data: { data: pendingOffer } });
}

function UrlProbe() {
    const location = useLocation();
    return <span data-testid="url-search">{location.search}</span>;
}

function mount(initialPath: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[initialPath]}>
                <Routes>
                    <Route path="/entreprise/candidats" element={<CompanyDirectoryPage />} />
                    <Route path="/entreprise/candidats/:slug" element={<><CompanyProgramPage /><UrlProbe /></>} />
                    <Route path="/entreprise/mes-offres" element={<CompanyOffersPage />} />
                    <Route path="/entreprise/deposer-une-offre" element={<CompanyDepositPage />} />
                    <Route path="/entreprise/acces" element={<CompanyAccessPage />} />
                    <Route path="/entreprise/merci" element={<p data-testid="merci">Merci</p>} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });
/** Recherche de l'annuaire : la saisie attend 450 ms, puis la réponse demande un tour de boucle de plus. */
const settleSearch = async () => {
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    await act(async () => {});
};

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
});

describe('A. Filtres de la page d’une formation (sans serveur)', () => {
    it('filtre par rythme puis compétence, compte les profils, garde les filtres dans l’adresse, « Tout effacer », état vide', async () => {
        serve();
        mount('/entreprise/candidats/bach-rh');
        await settle();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(3);

        // Rythme « 3j/2j » : 2 profils, et le filtre est dans l'adresse (partageable).
        fireEvent.change(screen.getByTestId('filter-rythme'), { target: { value: '3j/2j' } });
        await settle();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(2);
        expect(screen.getByTestId('filters-count').textContent).toContain('2 profil(s) sur 3');
        expect(screen.getByTestId('url-search').textContent).toContain('rythme=3j%2F2j');

        // + compétence « Excel » : 1 profil (A. A.).
        fireEvent.change(screen.getByTestId('filter-competence'), { target: { value: 'Excel' } });
        await settle();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(1);
        expect(screen.getByTestId('url-search').textContent).toContain('competence=Excel');

        // « Tout effacer » : tout revient, l'adresse est nettoyée.
        fireEvent.click(screen.getByTestId('filters-clear'));
        await settle();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(3);
        expect(screen.getByTestId('url-search').textContent).not.toContain('rythme');

        // Combinaison impossible : état vide avec son bouton « Tout effacer ».
        fireEvent.change(screen.getByTestId('filter-rythme'), { target: { value: '4j/1j' } });
        fireEvent.change(screen.getByTestId('filter-competence'), { target: { value: 'Paie' } });
        await settle();
        expect(screen.queryAllByTestId('candidate-card')).toHaveLength(0);
        expect(screen.getByTestId('filters-empty')).toBeTruthy();
    });

    it('les filtres arrivés par l’adresse s’appliquent dès l’ouverture (département)', async () => {
        serve();
        mount('/entreprise/candidats/bach-rh?departement=Cr%C3%A9teil%20(94)');
        await settle();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(1);
        expect(screen.getByTestId('filters-count').textContent).toContain('1 profil(s) sur 3');
    });
});

describe('B. « Je cherche… » sur tout l’annuaire', () => {
    it('interroge la recherche après la saisie et affiche les cartes anonymisées groupées par formation', async () => {
        serve({
            search: {
                query: 'excel', total: 2,
                groups: [{ slug: 'bach-rh', displayName: 'Bachelor RH', level: 'BACHELOR', candidates: [programPage.candidates[0], programPage.candidates[1]] }],
            },
        });
        mount('/entreprise/candidats');
        await settle();
        fireEvent.change(screen.getByTestId('candidate-search'), { target: { value: 'excel' } });
        await settleSearch();
        const call = api.get.mock.calls.find(([url]) => url === '/public/entreprise/recherche-candidats');
        expect(call).toBeTruthy();
        expect(call![1].params.q).toBe('excel');
        const results = await screen.findByTestId('search-results');
        expect(results.textContent).toContain('2 profil(s) trouvé(s)');
        expect(results.textContent).toContain('Bachelor RH');
        expect(within(results).getAllByTestId('search-card')).toHaveLength(2);
        expect(results.textContent).toContain('Alice A.');
        // L'annuaire classique s'efface pendant la recherche.
        expect(screen.queryByTestId('domain-card')).toBeNull();
    });

    it('aucun résultat : état vide explicite ; champ vidé : l’annuaire revient', async () => {
        serve({ search: { query: 'zzz', total: 0, groups: [] } });
        mount('/entreprise/candidats');
        await settle();
        fireEvent.change(screen.getByTestId('candidate-search'), { target: { value: 'zzz' } });
        await settleSearch();
        expect(await screen.findByTestId('search-empty')).toBeTruthy();
        fireEvent.change(screen.getByTestId('candidate-search'), { target: { value: '' } });
        await settleSearch();
        expect(screen.queryByTestId('search-empty')).toBeNull();
        expect(screen.getByTestId('domain-card')).toBeTruthy();
    });

    it('recherche en erreur (limite atteinte) : message explicite, jamais une roue sans fin', async () => {
        serve();
        api.get.mockImplementation((url: string) => {
            if (url.startsWith('/public/entreprise/annuaire')) return Promise.resolve({ data: { data: directory } });
            if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: withAccess } });
            if (url.startsWith('/public/entreprise/recherche-candidats')) {
                return Promise.reject(Object.assign(new Error('429'), { response: { status: 429 } }));
            }
            return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
        });
        mount('/entreprise/candidats');
        await settle();
        fireEvent.change(screen.getByTestId('candidate-search'), { target: { value: 'excel' } });
        await settleSearch();
        expect(await screen.findByTestId('search-error')).toBeTruthy();
        expect(screen.queryByTestId('search-loading')).toBeNull();
    });
});

describe('C. Page « Mes offres »', () => {
    it('affiche les statuts, le motif de refus, les formations et les demandes envoyées ; « Poste pourvu » passe par une confirmation', async () => {
        serve();
        mount('/entreprise/mes-offres');
        await settle();
        const cards = screen.getAllByTestId('my-offer');
        expect(cards).toHaveLength(3);
        expect(cards[0].textContent).toContain('En relecture');
        expect(cards[0].textContent).toContain('2 jours ouvrés');
        expect(cards[1].textContent).toContain('Publiée');
        expect(cards[2].textContent).toContain('Non retenue');
        expect(within(cards[2]).getByTestId('refusal-reason').textContent).toContain('Offre trop vague pour nos étudiants.');
        expect(cards[0].textContent).toContain('Bachelor RH');
        // Modifier : en relecture seulement. « Poste pourvu » : offre publiée seulement.
        expect(within(cards[0]).getByTestId('offer-edit')).toBeTruthy();
        expect(within(cards[1]).queryByTestId('offer-edit')).toBeNull();
        expect(within(cards[1]).getByTestId('offer-fill')).toBeTruthy();
        expect(within(cards[0]).queryByTestId('offer-fill')).toBeNull();
        // Demandes envoyées.
        expect(screen.getByTestId('requests-list').textContent).toContain('Bachelor RH');

        fireEvent.click(within(cards[1]).getByTestId('offer-fill'));
        await settle();
        const confirm = screen.getByTestId('fill-confirm');
        expect(confirm.textContent).toContain('Chargé(e) de paie');
        fireEvent.click(within(confirm).getByRole('button', { name: /Oui, le poste est pourvu/ }));
        await settle();
        expect(api.post.mock.calls.some(([url]) => url === '/public/entreprise/mes-offres/o2/pourvu')).toBe(true);
    });

    it('sans accès valable : la page le dit et propose « J’ai déjà un accès » (jamais les offres d’une autre fiche)', async () => {
        serve({ access: noAccess });
        mount('/entreprise/mes-offres');
        await settle();
        expect(screen.getByTestId('offers-no-access')).toBeTruthy();
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/public/entreprise/mes-offres'))).toBe(false);
    });

    it('« Dupliquer » préremplit le dépôt (date de démarrage vidée) ; « Modifier » envoie un PUT vers /mes-offres/{id}', async () => {
        serve();
        mount('/entreprise/mes-offres');
        await settle();
        // Dupliquer l'offre publiée : dépôt prérempli, date vidée.
        fireEvent.click(within(screen.getAllByTestId('my-offer')[1]).getByTestId('offer-duplicate'));
        await settle();
        expect(screen.getByTestId('deposit-page')).toBeTruthy();
        expect((document.getElementById('depot-titre') as HTMLInputElement).value).toBe('Chargé(e) de paie');
        expect((document.getElementById('depot-debut') as HTMLInputElement).value).toBe('');
        expect(screen.queryByTestId('deposit-editing')).toBeNull();
    });

    it('« Modifier » ouvre le dépôt en mode modification et enregistre par PUT, puis revient à « Mes offres »', async () => {
        serve();
        mount('/entreprise/mes-offres');
        await settle();
        fireEvent.click(within(screen.getAllByTestId('my-offer')[0]).getByTestId('offer-edit'));
        await settle();
        expect(screen.getByTestId('deposit-editing')).toBeTruthy();
        expect((document.getElementById('depot-titre') as HTMLInputElement).value).toBe('Alternant(e) assistant(e) RH');
        // La date de l'offre est gardée en modification.
        expect((document.getElementById('depot-debut') as HTMLInputElement).value).toBe('2027-09-01');

        fireEvent.change(document.getElementById('depot-titre')!, { target: { value: 'Alternant(e) RH confirmé(e)' } });
        fireEvent.click(screen.getByRole('button', { name: /Vérifier l’aperçu/ }));
        await settle();
        const preview = screen.getByTestId('deposit-preview');
        fireEvent.click(within(preview).getByRole('button', { name: /Enregistrer les modifications/ }));
        await settle();
        const call = api.put.mock.calls.find(([url]) => url === '/public/entreprise/mes-offres/o1');
        expect(call).toBeTruthy();
        expect(call![1]).toMatchObject({ title: 'Alternant(e) RH confirmé(e)', programSlugs: ['bach-rh'] });
        // Retour au suivi, pas à la page « Merci » du dépôt.
        expect(screen.getByTestId('my-offers-page')).toBeTruthy();
        expect(screen.queryByTestId('merci')).toBeNull();
    });
});

describe('D. « J’ai déjà un accès » (renvoi d’un lien)', () => {
    it('e-mail seul : envoie vers /acces/renvoyer et affiche une réponse neutre (jamais « adresse inconnue »)', async () => {
        serve({ access: noAccess });
        mount('/entreprise/acces');
        await settle();
        const form = screen.getByTestId('resend-form');
        fireEvent.change(document.getElementById('renvoi-email')!, { target: { value: 'rh@acme-fictive.test' } });
        fireEvent.click(within(form).getByTestId('resend-submit'));
        await settle();
        const call = api.post.mock.calls.find(([url]) => url === '/public/entreprise/acces/renvoyer');
        expect(call).toBeTruthy();
        expect(call![1]).toMatchObject({ email: 'rh@acme-fictive.test', website: '' });
        const sent = screen.getByTestId('resend-sent');
        expect(sent.textContent).toContain('Si cette adresse correspond à un accès');
    });

    it('adresse mal écrite : message sous le champ, rien ne part', async () => {
        serve({ access: noAccess });
        mount('/entreprise/acces');
        await settle();
        fireEvent.change(document.getElementById('renvoi-email')!, { target: { value: 'pas-une-adresse' } });
        fireEvent.click(screen.getByTestId('resend-submit'));
        await settle();
        expect(api.post.mock.calls.some(([url]) => url === '/public/entreprise/acces/renvoyer')).toBe(false);
        expect(screen.getByTestId('resend-form').textContent).toContain('Adresse e-mail');
    });
});
