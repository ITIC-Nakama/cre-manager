/**
 * Lot 15.6 « Monument », étape 1 — fondation du style :
 * rail vertical fixe (logo, menu, « Défiler ») et heure de Paris ;
 * menu plein écran au clavier (Tab piégé, Échap ferme, focus rendu au bouton) ;
 * écran de chargement : une fois par session, jamais avec le mouvement réduit.
 * Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LEGAL_LINKS, QUALIOPI_CERTIFICATE_URL } from '../../../components/company/legalLinks';
import CompanyLayout from './CompanyLayout';
import { INTRO_SEEN_KEY, introWanted } from '../../../components/company/introGate';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Un profil vous intéresse ?', contactText: null, address: null, phone: null, warningText: null };
const directory = { texts, levelColors: {}, levels: [] };

function serve(access: unknown) {
    api.get.mockImplementation((url: string) => {
        if (url.startsWith('/public/entreprise/annuaire')) return Promise.resolve({ data: { data: directory } });
        if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: access } });
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
}

function mount(path = '/entreprise') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route element={<CompanyLayout />}>
                        <Route path="/entreprise" element={<p>Contenu accueil</p>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
});

describe('Réunion du 22/12 : menu flottant, heure de Paris et menu plein écran', () => {
    it('le menu flottant écrit le nom de chaque page, met « Déposer une offre » en avant et marque la page ouverte ; plus de rail ni de « Défiler »', async () => {
        serve({ active: false });
        mount();
        await settle();
        const dock = screen.getByTestId('ee-dock');
        const links = within(dock).getAllByRole('link');
        expect(links.map((l) => l.textContent)).toEqual(['Accueil', 'Candidats', 'Déposer une offre', 'Forum', 'Pourquoi ITIC']);
        expect(links[2].className).toContain('ee-dock-strong');
        expect(links[0].getAttribute('aria-current')).toBe('page');
        expect(links[1].getAttribute('aria-current')).toBeNull();
        // La bulle de verre marque la page ouverte, et elle seule.
        expect(screen.getAllByTestId('dock-lens')).toHaveLength(1);
        expect(links[0].contains(screen.getByTestId('dock-lens'))).toBe(true);
        expect(screen.queryByTestId('ee-rail')).toBeNull();
        expect(screen.queryByText('Défiler')).toBeNull();
        // Heure au format « 14:32 » (fuseau Europe/Paris).
        expect(screen.getByTestId('paris-clock').textContent).toMatch(/\d{2}:\d{2}/);
    });

    it('le menu s’ouvre, piège Tab, se ferme avec Échap et rend le focus au bouton du menu', async () => {
        serve({ active: false });
        mount();
        await settle();
        const button = screen.getByTestId('menu-button');
        button.focus();
        fireEvent.click(button);
        await settle();
        const menu = screen.getByTestId('ee-menu');
        expect(menu.getAttribute('aria-modal')).toBe('true');
        // Le focus entre dans le menu à l'ouverture (premier élément focusable : le bouton Fermer).
        expect(document.activeElement).toBe(screen.getByTestId('ee-menu-close'));
        // Tab arrière depuis le premier élément focusé boucle sur le dernier : le focus reste dans le menu.
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(menu.contains(document.activeElement)).toBe(true);
        // Échap ferme (l'animation de sortie dure 0,25 s) et rend le focus au bouton du menu.
        fireEvent.keyDown(window, { key: 'Escape' });
        await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
        expect(screen.queryByTestId('ee-menu')).toBeNull();
        expect(document.activeElement).toBe(button);
    });

    it('« Mes offres » n’apparaît dans le menu qu’avec un accès valable ; « Déposer une offre » toujours', async () => {
        serve({ active: true, companyName: 'Acme Fictive', contactName: 'Paul', email: 'p@acme-fictive.test', phone: null, expiresAt: '2027-01-30T10:00:00Z' });
        mount();
        await settle();
        fireEvent.click(screen.getByTestId('menu-button'));
        await settle();
        for (const zone of ['ee-menu', 'ee-dock']) {
            expect(within(screen.getByTestId(zone)).getByText('Mes offres')).toBeTruthy();
            expect(within(screen.getByTestId(zone)).getByText('Déposer une offre')).toBeTruthy();
        }
        fireEvent.keyDown(window, { key: 'Escape' });
        await settle();

        serve({ active: false });
        sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    });

    it('sans accès, « Mes offres » reste absent du menu', async () => {
        serve({ active: false });
        mount();
        await settle();
        fireEvent.click(screen.getByTestId('menu-button'));
        await settle();
        expect(screen.queryByText('Mes offres')).toBeNull();
        expect(within(screen.getByTestId('ee-menu')).getByText('Déposer une offre')).toBeTruthy();
    });

    it('bas de page : le logo Qualiopi ouvre le certificat, un seul bouton mène à toutes les mentions', async () => {
        serve({ active: false });
        mount();
        await settle();
        const qualiopi = screen.getByTestId('qualiopi');
        expect(qualiopi.getAttribute('href')).toBe(QUALIOPI_CERTIFICATE_URL);
        expect(qualiopi.getAttribute('target')).toBe('_blank');
        expect(screen.getByTestId('legal-button').getAttribute('href')).toBe('/entreprise/mentions');
        const footer = document.querySelector('footer')!;
        for (const link of LEGAL_LINKS) expect(footer.querySelector(`a[href="${link.url}"]`)).toBeNull();
    });
});

describe('Étape 1 : écran de chargement (une fois par session, jamais en mouvement réduit)', () => {
    it('joue à la première visite puis se marque comme vu', () => {
        expect(introWanted()).toBe(true);
        sessionStorage.setItem(INTRO_SEEN_KEY, '1');
        expect(introWanted()).toBe(false);
    });

    it('ne joue pas quand le système demande moins d’animations', () => {
        const original = window.matchMedia;
        window.matchMedia = ((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        })) as typeof window.matchMedia;
        try {
            expect(introWanted()).toBe(false);
        } finally {
            window.matchMedia = original;
        }
    });

    it('s’affiche dans la coquille à la première visite, pas à la suivante', async () => {
        serve({ active: false });
        const first = mount();
        await settle();
        expect(screen.getByTestId('ee-intro')).toBeTruthy();
        first.unmount();

        mount();
        await settle();
        expect(screen.queryByTestId('ee-intro')).toBeNull();
    });
});
