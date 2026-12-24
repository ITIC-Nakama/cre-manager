/**
 * Lot 15.7 « Forum alternance » :
 * anciennes adresses (« Comment ça marche », « Questions fréquentes ») redirigées vers /entreprise ;
 * menu final sans ces pages, avec « Forum alternance » ;
 * bande « Voir nos candidats » en bleu profond (plus d'orange), bande Forum vers la nouvelle page ;
 * page du forum : présentation, formulaire d'inscription (envoi, doublon 409), inscriptions closes ;
 * pop-up d'annonce : une seule fois par visite, jamais sur la page du forum.
 * Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../../../App';
import CompanyLayout from './CompanyLayout';
import CompanyHomePage from './CompanyHomePage';
import CompanyForumPage from './CompanyForumPage';
import { FORUM_SEEN_KEY } from '../../../components/company/EeForumAnnounce';
import { INTRO_SEEN_KEY } from '../../../components/company/introGate';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Un profil vous intéresse ?', contactText: null, address: null, phone: null, warningText: null };
const directory = { texts, levelColors: {}, levels: [] };
const forumInfo = {
    date: '2027-04-21', title: 'Forum alternance ITIC Paris',
    intro: 'Une journée pour rencontrer nos candidats. L’entrée est gratuite pour les entreprises.',
    place: 'ITIC Paris, 190 bis boulevard de Charonne, 75020 Paris', registrationOpen: true,
};

const ok = (data: unknown) => Promise.resolve({ data: { data } });
const reject404 = () => Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));

/** forum : la réponse de GET /public/entreprise/forum (null : 404, forum coupé). */
function serve(forum: typeof forumInfo | null) {
    api.get.mockImplementation((url: string) => {
        if (url.startsWith('/public/config')) return ok({ companySpaceEnabled: true });
        if (url.startsWith('/public/entreprise/annuaire')) return ok(directory);
        if (url.startsWith('/public/entreprise/acces/moi')) return ok({ active: false });
        if (url.startsWith('/public/entreprise/forum')) return forum ? ok(forum) : reject404();
        return reject404();
    });
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });

function mountLayout(path = '/entreprise') {
    return render(
        <QueryClientProvider client={client()}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route element={<CompanyLayout />}>
                        <Route path="/entreprise" element={<CompanyHomePage />} />
                        <Route path="/entreprise/forum-alternance" element={<p>Page du forum</p>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function mountForumPage() {
    return render(
        <QueryClientProvider client={client()}>
            <MemoryRouter initialEntries={['/entreprise/forum-alternance']}>
                <Routes>
                    <Route path="/entreprise/forum-alternance" element={<CompanyForumPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    // L'écran d'intro et l'annonce ne parasitent pas les tests qui ne les visent pas.
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    sessionStorage.setItem(FORUM_SEEN_KEY, '1');
});

describe('Lot 15.7 : anciennes adresses redirigées vers /entreprise (jamais de 404)', () => {
    const mountApp = (path: string) => {
        window.history.pushState({}, '', path);
        return render(
            <QueryClientProvider client={client()}>
                <App />
            </QueryClientProvider>,
        );
    };

    it.each(['/entreprise/comment-ca-marche', '/entreprise/questions-frequentes'])('%s → /entreprise', async (path) => {
        serve(null);
        const view = mountApp(path);
        await waitFor(() => expect(window.location.pathname).toBe('/entreprise'), { timeout: 8000 });
        view.unmount();
    });
});

describe('Lot 15.7 : menu final et bandes de l’accueil', () => {
    it('le menu propose Accueil, Nos candidats, Pourquoi recruter à ITIC, Déposer une offre et Forum de l’alternance — sans les pages supprimées', async () => {
        serve(null);
        mountLayout();
        await settle();
        fireEvent.click(screen.getByTestId('menu-button'));
        await settle();
        const menu = screen.getByTestId('ee-menu');
        const labels = Array.from(menu.querySelectorAll('a')).map((a) => a.textContent?.trim());
        expect(labels).toContain('Accueil');
        expect(labels).toContain('Nos candidats');
        expect(labels).toContain('Pourquoi recruter à ITIC');
        expect(labels).toContain('Déposer une offre');
        expect(labels).toContain('Forum de l’alternance');
        expect(labels).not.toContain('Comment ça marche');
        expect(labels).not.toContain('Questions fréquentes');
    });

    it('la bande « Voir nos candidats » est en bleu profond (plus d’orange) et la bande Forum mène à la nouvelle page', async () => {
        serve(null);
        const { container } = mountLayout();
        await settle();
        const bands = screen.getByTestId('cta-bands');
        const blueDeep = bands.querySelector('a.ee-band-blue-deep');
        expect(blueDeep?.textContent).toContain('Voir nos candidats');
        expect(container.querySelector('.ee-band-orange')).toBeNull();
        const forumBand = Array.from(bands.querySelectorAll('a')).find((a) => a.getAttribute('href') === '/entreprise/forum-alternance');
        expect(forumBand?.textContent).toContain('Forum de l’alternance');
        // Réunion du 22/12 : trois grands boutons juste sous la photo, plus aucun bouton posé dessus.
        const hero = screen.getByTestId('home-hero');
        expect(hero.nextElementSibling).toBe(bands);
        expect(bands.querySelectorAll('a')).toHaveLength(3);
        expect(hero.querySelectorAll('a, button')).toHaveLength(0);
    });
});

describe('Lot 15.7 : page du forum et formulaire d’inscription', () => {
    const fill = (containerEl: HTMLElement) => {
        fireEvent.change(containerEl.querySelector('#forum-company')!, { target: { value: 'Banque Hémisphère' } });
        fireEvent.change(containerEl.querySelector('#forum-name')!, { target: { value: 'Iris Lebrun' } });
        fireEvent.change(containerEl.querySelector('#forum-email')!, { target: { value: 'rh@banque-hemisphere.test' } });
    };

    it('affiche la date, le lieu, la gratuité et le grand bouton — sans texte de présentation —, et envoie une inscription complète', async () => {
        serve(forumInfo);
        api.post.mockResolvedValue({ data: {} });
        const { container } = mountForumPage();
        await settle();
        expect(screen.getByTestId('forum-date').textContent).toContain('21 avril 2027');
        expect(screen.getByTestId('forum-date').textContent).toContain('Mercredi');
        expect(screen.getAllByText(/190 bis boulevard de Charonne/).length).toBeGreaterThan(0);
        expect(screen.getByText('Inscription gratuite pour les entreprises')).toBeTruthy();
        expect(screen.queryByText(/Une journée pour rencontrer nos candidats/)).toBeNull();
        const cta = screen.getByTestId('forum-cta');
        expect(cta.textContent).toBe('S’inscrire au forum de l’alternance');
        expect(cta.getAttribute('href')).toBe('#inscription');

        fill(container);
        fireEvent.change(container.querySelector('#forum-attendees')!, { target: { value: '2' } });
        fireEvent.change(container.querySelector('#forum-sectors')!, { target: { value: 'développement, comptabilité' } });
        fireEvent.submit(screen.getByTestId('forum-form'));
        await settle();
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/forum/inscriptions', expect.objectContaining({
            company: 'Banque Hémisphère', contactName: 'Iris Lebrun', email: 'rh@banque-hemisphere.test',
            attendees: 2, sectors: 'développement, comptabilité', website: '', formElapsedMs: expect.any(Number),
        }), expect.anything());
        expect(screen.getByTestId('forum-sent')).toBeTruthy();
    });

    it('montre les visuels du forum fournis par l’école : quatre photos et la boucle vidéo muette de l’en-tête', async () => {
        serve(forumInfo);
        mountForumPage();
        await settle();
        const gallery = screen.getByTestId('forum-media');
        expect(gallery.querySelectorAll('li')).toHaveLength(4);
        expect(gallery.querySelectorAll('img[src*="forum-"]')).toHaveLength(4);
        // Lot 19 (n° 12) : les visuels choisis par Jules et Manu, plus les photos de la seule édition 2025.
        for (const name of ['forum-accueil-itic', 'forum-badge', 'forum-participante', 'forum-arrivee']) {
            expect(gallery.querySelector(`img[src*="${name}"]`), name).toBeTruthy();
        }
        const loop = screen.getByTestId('forum-loop') as HTMLVideoElement;
        expect(loop.muted).toBe(true);
        expect(loop.loop).toBe(true);
        expect(loop.getAttribute('src')).toContain('forum-boucle');
        expect(screen.queryByTestId('forum-video')).toBeNull();
    });

    it('moins d’animations demandé : pas de boucle vidéo, la photo reste seule', async () => {
        const original = window.matchMedia;
        window.matchMedia = ((query: string) => ({
            ...original(query), matches: query.includes('prefers-reduced-motion'),
        })) as typeof window.matchMedia;
        try {
            serve(forumInfo);
            mountForumPage();
            await settle();
            expect(screen.queryByTestId('forum-loop')).toBeNull();
            expect(screen.getByTestId('forum-media')).toBeTruthy();
        } finally {
            window.matchMedia = original;
        }
    });

    it('champs obligatoires vides : rien ne part, les messages s’affichent', async () => {
        serve(forumInfo);
        mountForumPage();
        await settle();
        fireEvent.submit(screen.getByTestId('forum-form'));
        await settle();
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByText('Indiquez le nom de votre entreprise')).toBeTruthy();
    });

    it('doublon (409) : message clair, pas d’écran de confirmation', async () => {
        serve(forumInfo);
        api.post.mockRejectedValue(Object.assign(new Error('409'), {
            response: { status: 409, data: { messageKey: 'company-forum-already-registered' } },
        }));
        const { container } = mountForumPage();
        await settle();
        fill(container);
        fireEvent.submit(screen.getByTestId('forum-form'));
        await settle();
        expect(screen.getByText(/déjà inscrite au forum/).textContent).toBeTruthy();
        expect(screen.queryByTestId('forum-sent')).toBeNull();
    });

    it('date passée : inscriptions closes, pas de formulaire', async () => {
        serve({ ...forumInfo, registrationOpen: false });
        mountForumPage();
        await settle();
        expect(screen.getByTestId('forum-closed')).toBeTruthy();
        expect(screen.queryByTestId('forum-form')).toBeNull();
    });

    it('forum coupé (404) : la page explique qu’aucune édition n’est annoncée', async () => {
        serve(null);
        mountForumPage();
        await settle();
        expect(screen.getByText('Pas d’édition annoncée')).toBeTruthy();
    });
});

describe('Lot 15.7 : pop-up d’annonce du forum', () => {
    it('s’affiche à la première page vue, une seule fois par visite', async () => {
        serve(forumInfo);
        sessionStorage.removeItem(FORUM_SEEN_KEY);
        const first = mountLayout();
        await settle();
        const announce = screen.getByTestId('forum-announce');
        expect(announce.textContent).toContain('Forum alternance ITIC Paris');
        // Corrections du 22/12 (Jules) : plus de phrase de description sous le lieu.
        expect(announce.textContent).not.toMatch(/Rencontrez nos candidats|entrée est gratuite/);
        // Date mise en avant (demande de Jules, 16/12) : « 21 » en grand, mois, jour et année, phrase complète pour les lecteurs d'écran.
        const bigDate = screen.getByTestId('forum-announce-date');
        expect(bigDate.getAttribute('aria-label')).toBe('Mercredi 21 avril 2027');
        expect(bigDate.textContent).toContain('21');
        expect(bigDate.textContent).toContain('avril');
        expect(announce.querySelector('img[src*="forum-accueil-badge"]')).toBeTruthy();
        // « S'inscrire » mène à la page du forum.
        expect(screen.getByTestId('forum-announce-cta').getAttribute('href')).toBe('/entreprise/forum-alternance');
        // Fermer marque l'annonce comme vue pour la session.
        fireEvent.click(screen.getByText('Fermer'));
        await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
        expect(screen.queryByTestId('forum-announce')).toBeNull();
        expect(sessionStorage.getItem(FORUM_SEEN_KEY)).toBe('1');
        first.unmount();

        mountLayout();
        await settle();
        expect(screen.queryByTestId('forum-announce')).toBeNull();
    });

    it('Échap ferme l’annonce', async () => {
        serve(forumInfo);
        sessionStorage.removeItem(FORUM_SEEN_KEY);
        mountLayout();
        await settle();
        expect(screen.getByTestId('forum-announce')).toBeTruthy();
        fireEvent.keyDown(window, { key: 'Escape' });
        await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
        expect(screen.queryByTestId('forum-announce')).toBeNull();
    });

    it('n’apparaît jamais sur la page du forum, qui vaut annonce vue — y compris en continuant la visite', async () => {
        serve(forumInfo);
        sessionStorage.removeItem(FORUM_SEEN_KEY);
        mountLayout('/entreprise/forum-alternance');
        await settle();
        expect(screen.queryByTestId('forum-announce')).toBeNull();
        expect(sessionStorage.getItem(FORUM_SEEN_KEY)).toBe('1');
        // Arrivée par un lien direct vers le forum puis navigation vers l'accueil : toujours pas d'annonce
        // (le layout n'est pas re-monté, l'état du composant doit suivre le sessionStorage).
        fireEvent.click(screen.getByTestId('menu-button'));
        await settle();
        fireEvent.click(within(screen.getByTestId('ee-menu')).getByText('Accueil'));
        await settle();
        expect(screen.getByTestId('cta-bands')).toBeTruthy();
        expect(screen.queryByTestId('forum-announce')).toBeNull();
    });

    it('n’apparaît pas quand le forum est coupé (404) ou sa date passée', async () => {
        serve({ ...forumInfo, registrationOpen: false });
        sessionStorage.removeItem(FORUM_SEEN_KEY);
        const view = mountLayout();
        await settle();
        expect(screen.queryByTestId('forum-announce')).toBeNull();
        view.unmount();

        serve(null);
        sessionStorage.removeItem(FORUM_SEEN_KEY);
        mountLayout();
        await settle();
        expect(screen.queryByTestId('forum-announce')).toBeNull();
    });
});
