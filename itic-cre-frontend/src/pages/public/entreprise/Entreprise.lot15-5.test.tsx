/**
 * Lot 15.5 (design cinématique) + corrections du test du 12/12 :
 * A.1 — erreurs reliées aux champs (aria-invalid, aria-describedby, focus sur le premier champ fautif) ;
 * A.2 — piège à robots insensible au remplissage automatique d'un gestionnaire de mots de passe ;
 * A.6 — pas de pastille « Accès ouvert » sur la page du lien ; erreur du lien avec issue de secours ;
 * page de confirmation « /entreprise/merci ». Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AccessRequestModal from '../../../components/company/AccessRequestModal';
import EeModal, { EeConfirm } from '../../../components/company/EeModal';
import CompanyAccessPage from './CompanyAccessPage';
import CompanyLayout from './CompanyLayout';
import CompanyThanksPage from './CompanyThanksPage';
import type { CompanyAccess } from '../../../api-s/requests/CompanySpaceRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null, warningText: null };
const directory = { texts, levelColors: {}, levels: [] };
const access: CompanyAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand',
    email: 'paul@acme-fictive.test', phone: null, expiresAt: '2027-01-30T10:00:00Z' };

function serve(routes: Record<string, unknown>) {
    api.get.mockImplementation((url: string) => {
        for (const [prefix, body] of Object.entries(routes)) {
            if (url.startsWith(prefix)) {
                if (body instanceof Error) return Promise.reject(body);
                return Promise.resolve({ data: { data: body } });
            }
        }
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
}

function wrap(ui: React.ReactElement, entries: (string | { pathname: string; state?: unknown })[] = ['/']) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={entries}>{ui}</MemoryRouter>
        </QueryClientProvider>,
    );
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
});

describe('A.2 : piège à robots et remplissage automatique', () => {
    it('un gestionnaire de mots de passe remplit les champs étiquetés, jamais le piège : la demande passe, piège vide', async () => {
        serve({ '/public/entreprise/acces/moi': { ...access, active: false }, '/public/entreprise/annuaire': directory, '/public/entreprise/recherche-entreprises': [] });
        api.post.mockResolvedValue({ data: {} });
        wrap(<AccessRequestModal onClose={() => {}} />);
        fireEvent.click(screen.getByRole('button', { name: /Je veux juste voir les profils/ }));
        await screen.findByLabelText(/^Entreprise/);

        // Le piège : hors écran, caché aux lecteurs d'écran, hors clavier, sans autocomplete attirant.
        const trap = screen.getByTestId('robot-trap') as HTMLInputElement;
        expect(trap.getAttribute('autocomplete')).toBe('off');
        expect(trap.tabIndex).toBe(-1);
        expect(trap.closest('[aria-hidden="true"]')).toBeTruthy();
        expect(trap.name).toBe('ne-pas-remplir');

        // Remplissage automatique « honnête » : seuls les champs avec un autocomplete standard sont remplis.
        const autofill = () => {
            document.querySelectorAll('input').forEach((input) => {
                const kind = input.getAttribute('autocomplete');
                if (kind === 'organization') fireEvent.change(input, { target: { value: 'Acme Fictive' } });
                if (kind === 'name') fireEvent.change(input, { target: { value: 'Paul Durand' } });
                if (kind === 'email') fireEvent.change(input, { target: { value: 'paul@acme-fictive.test' } });
                if (kind === 'tel') fireEvent.change(input, { target: { value: '0102030405' } });
            });
        };
        autofill();
        expect((screen.getByLabelText(/^Entreprise/) as HTMLInputElement).value).toBe('Acme Fictive');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        autofill();
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier ma demande/ }));
        await screen.findByTestId('access-recap');
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({
            company: 'Acme Fictive', email: 'paul@acme-fictive.test', website: '', formElapsedMs: expect.any(Number),
        }), { params: {} });
    });
});

describe('A.1 : erreurs reliées aux champs', () => {
    it('champ fautif : aria-invalid, message relié par aria-describedby, focus sur le premier fautif', async () => {
        serve({ '/public/entreprise/acces/moi': { ...access, active: false }, '/public/entreprise/annuaire': directory, '/public/entreprise/recherche-entreprises': [] });
        wrap(<AccessRequestModal onClose={() => {}} />);
        fireEvent.click(screen.getByRole('button', { name: /Je veux juste voir les profils/ }));
        const company = await screen.findByLabelText(/^Entreprise/) as HTMLInputElement;
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        expect(company.getAttribute('aria-invalid')).toBe('true');
        const describedBy = company.getAttribute('aria-describedby');
        expect(describedBy).toBeTruthy();
        expect(document.getElementById(describedBy!)?.textContent).toContain('Indiquez le nom de votre entreprise');
        expect(document.activeElement).toBe(company);
        expect(screen.getByTestId('error-summary').textContent).toContain('1 champ à corriger');
        // Champ corrigé à la sortie : le message disparaît.
        fill(/^Entreprise/, 'Acme Fictive');
        fireEvent.blur(company);
        expect(company.getAttribute('aria-invalid')).toBe('false');
    });
});

describe('A.6 : page du lien d’accès', () => {
    it('jamais de pastille « Accès ouvert » sur /entreprise/acces, même avec un accès actif', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/annuaire': directory });
        window.history.replaceState(null, '', '/entreprise/acces');
        wrap(
            <Routes>
                <Route element={<CompanyLayout />}>
                    <Route path="/entreprise/acces" element={<CompanyAccessPage />} />
                </Route>
            </Routes>,
            ['/entreprise/acces'],
        );
        await settle();
        expect(screen.queryByTestId('access-banner')).toBeNull();
        expect(screen.queryByTestId('access-banner-mobile')).toBeNull();
    });

    it('lien mort mais accès encore ouvert sur ce navigateur : la page propose de continuer avec cet accès', async () => {
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockRejectedValue({ response: { status: 410, data: { message: 'Ce lien a expiré.' } } });
        window.history.replaceState(null, '', '/entreprise/acces?jeton=vieux');
        wrap(<CompanyAccessPage />, ['/entreprise/acces?jeton=vieux']);
        await settle();
        const rescue = await screen.findByTestId('existing-access');
        expect(rescue.textContent).toContain('Acme Fictive');
        expect(within(rescue).getByRole('link', { name: /Continuer avec cet accès/ })).toBeTruthy();
    });

    it('lien mort sans accès : la page explique comment redemander un lien', async () => {
        serve({ '/public/entreprise/acces/moi': { ...access, active: false } });
        api.post.mockRejectedValue({ response: { status: 410, data: { message: 'Ce lien a expiré.' } } });
        window.history.replaceState(null, '', '/entreprise/acces?jeton=vieux');
        wrap(<CompanyAccessPage />, ['/entreprise/acces?jeton=vieux']);
        await settle();
        expect(screen.getByText('Pour recevoir un nouveau lien')).toBeTruthy();
        expect(screen.queryByTestId('existing-access')).toBeNull();
    });
});

describe('Page de confirmation /entreprise/merci', () => {
    it('après une demande : l’adresse e-mail, et la mention de l’offre quand elle accompagne la demande', () => {
        wrap(<CompanyThanksPage />, [{ pathname: '/entreprise/merci', state: { email: 'paul@acme-fictive.test', offerSent: true } }]);
        const page = screen.getByTestId('thanks-page');
        expect(page.textContent).toContain('paul@acme-fictive.test');
        expect(page.textContent).toContain('l’équipe du Pôle Entreprises la relit avant toute publication');
    });

    it('arrivée directe sans demande : retour à l’accueil', () => {
        wrap(
            <Routes>
                <Route path="/entreprise" element={<p>Accueil entreprise</p>} />
                <Route path="/entreprise/merci" element={<CompanyThanksPage />} />
            </Routes>,
            ['/entreprise/merci'],
        );
        expect(screen.getByText('Accueil entreprise')).toBeTruthy();
        expect(screen.queryByTestId('thanks-page')).toBeNull();
    });
});

describe('Fenêtres empilées (récapitulatif au-dessus du formulaire)', () => {
    it('Échap ne ferme que la fenêtre du dessus, jamais le formulaire en dessous', async () => {
        const closeForm = vi.fn();
        const closeRecap = vi.fn();
        wrap(
            <>
                <EeModal onClose={closeForm} label="Formulaire"><p>Saisie en cours</p></EeModal>
                <EeConfirm title="Tout est bon ?" confirmLabel="Envoyer" onConfirm={() => {}} onCancel={closeRecap} />
            </>,
        );
        await settle();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(closeRecap).toHaveBeenCalledTimes(1);
        expect(closeForm).not.toHaveBeenCalled();
    });
});
