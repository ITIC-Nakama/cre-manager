/**
 * Lot 15.1 (CVthèque) : annuaire — légende et couleur de chaque niveau (réglables, valeur mal formée → couleur par défaut),
 * titres de domaines lisibles, annuaire vide ; réglages « Annuaire » du back-office (envoi, format vérifié, conseiller).
 * Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CompanyDirectoryPage from './CompanyDirectoryPage';
import CompanyHomePage from './CompanyHomePage';
import SettingsTab from '../../advisor/espace-entreprise/SettingsTab';
import ProgramsTab from '../../advisor/espace-entreprise/ProgramsTab';
import type { AdminProgram, CompanyDirectory, CompanySpaceSettings } from '../../../api-s/requests/CompanySpaceRequest';

/** Lot 15.3 : section « Validation des offres » des Réglages (réponse à part). */
const offerSettings = { roles: [], jobTitles: [], validatorIds: [], dailyCap: 3, staff: [], knownJobTitles: [], validators: [] };
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null, warningText: null };
const directory: CompanyDirectory = {
    texts,
    levels: [
        { level: 'BTS', domains: [{ domain: 'Informatique', programs: [{ slug: 'bts-sio1a', label: 'SIO - 1A', displayName: 'BTS SIO - 1A', cvCount: 3 }] }] },
        { level: 'MASTERE', domains: [{ domain: 'Finance', programs: [{ slug: 'mast-msfo2a', label: 'MSFO - M2', displayName: 'Mastère MSFO - M2', cvCount: 2 }] }] },
    ],
    levelColors: { BTS: '#ff8800', BACHELOR: '#3b82f6', MASTERE: 'pas-une-couleur' },
};

function wrap(ui: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
}
const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Annuaire : couleurs des niveaux', () => {
    it('légende des seuls niveaux présents, couleur du serveur, défaut si la valeur est mal formée', async () => {
        api.get.mockResolvedValue({ data: { data: directory } });
        wrap(<CompanyDirectoryPage />);
        const legend = await screen.findByTestId('level-legend');
        expect(within(legend).getAllByRole('link').map((a) => a.textContent)).toEqual(['BTS · Bac+2', 'Mastère · Bac+5']);
        const cards = screen.getAllByTestId('domain-card');
        // Barre de couleur à part, jamais une couleur de bordure (le mode sombre l'écrasait : défaut trouvé en recette).
        expect(within(cards[0]).getByTestId('level-accent').style.backgroundColor).toBe(rgb('#ff8800'));
        expect(within(cards[1]).getByTestId('level-accent').style.backgroundColor).toBe(rgb('#8b5cf6')); // « pas-une-couleur » → violet par défaut
        expect(cards.every((c) => !c.style.borderTopColor)).toBe(true);
        // Titre du domaine : un vrai titre lisible (h3, grand), pas une petite étiquette grise.
        const title = within(cards[0]).getByRole('heading', { level: 3 });
        expect(title.textContent).toBe('Informatique');
        expect(title.className).toContain('text-base');
        expect(screen.queryByTestId('directory-empty')).toBeNull();
    });

    it('annuaire vide (aucun CV nulle part) : message, ni légende ni niveau', async () => {
        api.get.mockResolvedValue({ data: { data: { ...directory, levels: [] } } });
        wrap(<CompanyDirectoryPage />);
        expect(await screen.findByTestId('directory-empty')).toBeTruthy();
        expect(screen.queryByTestId('level-legend')).toBeNull();
    });

    it('accueil : cartes des niveaux marquées de la couleur du niveau', async () => {
        api.get.mockResolvedValue({ data: { data: directory } });
        wrap(<CompanyHomePage />);
        const cards = await screen.findAllByTestId('level-card');
        expect(cards.map((c) => within(c).getByTestId('level-accent').style.backgroundColor)).toEqual([rgb('#ff8800'), rgb('#8b5cf6')]);
    });
});

const settings: CompanySpaceSettings = {
    homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null,
    promotionIntro: 'Les CV de nos étudiants en {formation}.', warningText: null, notificationEmail: null,
    privateAccess: false, accessKey: 'cle-fictive', hideEmptyPrograms: true,
    levelColorBts: '#06b6d4', levelColorBachelor: '#3b82f6', levelColorMastere: '#8b5cf6', accessLinkDays: 30,
};

describe('Back-office : réglages « Annuaire »', () => {
    it('admin : décoche le masquage, change une couleur, envoie les quatre réglages', async () => {
        api.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.includes('offer-settings') ? offerSettings : settings } }));
        api.put.mockImplementation((_url: string, body: Partial<CompanySpaceSettings>) => Promise.resolve({ data: { data: { ...settings, ...body } } }));
        wrap(<SettingsTab isAdmin />);
        const section = await screen.findByTestId('directory-settings');
        fireEvent.click(within(section).getByRole('checkbox'));
        fireEvent.change(within(section).getByLabelText('Code de la couleur BTS'), { target: { value: '#123abc' } });
        fireEvent.click(within(section).getByTestId('save-directory'));
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/company-space/settings', {
            hideEmptyPrograms: false, levelColorBts: '#123abc', levelColorBachelor: '#3b82f6', levelColorMastere: '#8b5cf6',
        }));
    });

    it('couleur mal formée : enregistrement impossible', async () => {
        api.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.includes('offer-settings') ? offerSettings : settings } }));
        wrap(<SettingsTab isAdmin />);
        const section = await screen.findByTestId('directory-settings');
        fireEvent.change(within(section).getByLabelText('Code de la couleur Mastère'), { target: { value: 'violet' } });
        expect((within(section).getByTestId('save-directory') as HTMLButtonElement).disabled).toBe(true);
    });

    it('conseiller : réglages en lecture seule', async () => {
        api.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.includes('offer-settings') ? offerSettings : settings } }));
        wrap(<SettingsTab isAdmin={false} />);
        const section = await screen.findByTestId('directory-settings');
        expect((within(section).getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
        expect(within(section).queryByTestId('save-directory')).toBeNull();
    });
});

const program = (slug: string, visible: boolean): AdminProgram => ({
    id: slug, level: 'MASTERE', domain: 'Finance', label: slug, displayName: slug, slug, slugConfirmed: true, legacyUrl: null,
    matchKeywords: null, studyYear: null, romeCodes: null, offerKeywords: null, pedagogyUrl: null, rhythm: null, availability: null,
    visible, sortOrder: 0, manualPromotions: [], linkedPromotions: [{ id: 'p', name: 'Promotion fictive' }],
    cvCount: 0, pageViews30d: 0, cvViews30d: 0, requests30d: 0,
});

function mockBackOffice(hideEmptyPrograms: boolean) {
    api.get.mockImplementation((url: string) => Promise.resolve({ data: { data:
        url === '/company-space/programs' ? [program('mast-vide', true), program('mast-masquee', false)]
            : url === '/company-space/settings' ? { ...settings, hideEmptyPrograms }
                : [] } }));
}

describe('Back-office : repère « 0 » de l’onglet Formations', () => {
    // Relecture du lot 15.1 : masquée à l'œil, la page est introuvable (404) ; le message ne doit pas promettre le lien.
    it('masquage automatique actif : « retirée de l’annuaire, lien valable », sauf formation masquée à l’œil', async () => {
        mockBackOffice(true);
        wrap(<ProgramsTab isAdmin />);
        await waitFor(() => expect(screen.getAllByTestId('zero-visible')).toHaveLength(2));
        await waitFor(() => expect(screen.getAllByTestId('zero-visible')[0].getAttribute('title')).toContain('retirée de l’annuaire'));
        const [shown, masked] = screen.getAllByTestId('zero-visible').map((e) => e.getAttribute('title') ?? '');
        expect(shown).toContain('son lien direct reste valable');
        expect(masked).toContain('sa page est introuvable');
        expect(masked).not.toContain('lien direct');
    });

    it('masquage automatique coupé : « la page publique est vide »', async () => {
        mockBackOffice(false);
        wrap(<ProgramsTab isAdmin />);
        await waitFor(() => expect(screen.getAllByTestId('zero-visible')[0].getAttribute('title')).toContain('la page publique est vide'));
    });
});
