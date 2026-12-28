/**
 * Lot 15.2 (Espace entreprise v2) : cartes anonymisées pour tous ; « Voir le profil complet » ouvre le formulaire à deux
 * choix sans accès, le profil complet (nom, CV, portfolio) avec un accès ; préremplissage de « Ce profil m'intéresse » ;
 * autocomplétion « Recherche d'entreprises » qui ne bloque jamais. Données fictives.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes as RouterRoutes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProgramView from './ProgramView';
import { rememberCompanySpaceKey } from '../../api-s/requests/CompanySpaceRequest';
import type { CompanyAccess, CompanyFullProfile, CompanyProgramPage } from '../../api-s/requests/CompanySpaceRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Un profil vous intéresse ?', contactText: null,
    address: null, phone: '01 43 73 20 40', warningText: '⚠️ Les profils sont soumis à une mise en place de contrat avec notre école exclusivement.' };
const page: CompanyProgramPage = {
    texts, slug: 'bach-rh', level: 'BACHELOR', domain: 'Ressources humaines', label: 'RH', displayName: 'Bachelor RH',
    intro: 'Vous pouvez retrouver ici l’ensemble des CV de nos étudiants en Bachelor RH.',
    candidates: [{ id: 's1', name: 'Lina M.', initials: 'LM', formation: 'Bachelor RH', rhythm: '2 jours école / 3 jours entreprise',
        availability: 'Septembre 2026', zone: 'Paris (75)', skills: ['Paie', 'SIRH', 'Recrutement'] }],
};
const directory = { texts, levelColors: {}, levels: [{ level: 'BACHELOR', domains: [{ domain: 'Ressources humaines', programs: [
    { slug: 'bach-rh', label: 'RH', displayName: 'Bachelor RH', cvCount: 1 },
    { slug: 'bach-com', label: 'Communication', displayName: 'Bachelor Communication', cvCount: 2 },
] }] }] };
const noAccess: CompanyAccess = { active: false, companyName: null, contactName: null, email: null, phone: null, expiresAt: null };
const access: CompanyAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
    phone: '0102030405', expiresAt: '2027-01-30T10:00:00Z' };
const profile: CompanyFullProfile = { id: 's1', firstName: 'Lina', lastName: 'Martin', formation: 'Bachelor RH', promotion: 'Bachelor RH 2026-2027',
    rhythm: '2 jours école / 3 jours entreprise', availability: 'Septembre 2026', zone: 'Paris (75)', skills: ['Paie'],
    cvToken: 'jeton.signe', portfolioUrl: null, linkExpiresAt: new Date().toISOString() };

type Routes = Record<string, unknown>;
/** Réponses de l'API selon l'adresse (le reste : 404). */
function serve(routes: Routes) {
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

/** Page « Déposer une offre » de test : montre l'état reçu (lot 15.8, point 5). */
function DepositProbe() {
    const location = useLocation();
    return <pre data-testid="deposit-state">{JSON.stringify(location.state)}</pre>;
}

function renderView(p: CompanyProgramPage = page, preview = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<MemoryRouter initialEntries={['/entreprise/candidats/bach-rh']}><QueryClientProvider client={client}>
        <RouterRoutes>
            <Route path="/entreprise/candidats/:slug" element={<ProgramView page={p} preview={preview} />} />
            <Route path="/entreprise/deposer-une-offre" element={<DepositProbe />} />
        </RouterRoutes>
    </QueryClientProvider></MemoryRouter>);
}

/** Laisse la requête « accès » se résoudre avant d'agir. */
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    sessionStorage.clear();
    api.get.mockReset();
    api.post.mockReset();
});

describe('Lot 15.2 : cartes anonymisées', () => {
    it('carte (lot 15.8, point 4) : « Prénom N. », formation, rythme, début, zone et 3 compétences ; ni nom de famille, ni CV, ni portfolio', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess });
        const { container } = renderView();
        const card = screen.getByTestId('candidate-card');
        expect(within(card).getByText('Lina M.')).toBeTruthy();
        expect(within(card).getByText('LM')).toBeTruthy();
        for (const text of ['Bachelor RH', '2 jours école / 3 jours entreprise', 'Septembre 2026', 'Paris (75)', 'Paie', 'SIRH', 'Recrutement']) {
            expect(within(card).getByText(text)).toBeTruthy();
        }
        expect(screen.queryByRole('button', { name: /Voir le CV/ })).toBeNull();
        expect(screen.queryByTestId('portfolio-link')).toBeNull();
        expect(screen.getByRole('button', { name: /Voir le profil complet/ })).toBeTruthy();
        expect(screen.getByText(/mise en place de contrat avec notre école exclusivement/)).toBeTruthy();
        expect(container.textContent).not.toMatch(/Martin|@/);
        expect(container.textContent).toContain('le nom complet et le CV s’affichent après une courte demande d’accès');
    });

    it('aperçu du back-office : bouton désactivé, aucun appel à l’accès', () => {
        renderView(page, true);
        expect((screen.getByRole('button', { name: /Voir le profil complet/ }) as HTMLButtonElement).disabled).toBe(true);
        expect(api.get).not.toHaveBeenCalled();
    });

    it('formation vide : message', () => {
        serve({ '/public/entreprise/acces/moi': noAccess });
        renderView({ ...page, candidates: [] });
        expect(screen.getByText('Aucun CV disponible pour le moment')).toBeTruthy();
    });
});

describe('Lot 15.2 : sans accès, formulaire à deux choix', () => {
    it('« Je veux juste voir les profils » : case d’usage obligatoire, envoi des coordonnées, champ piège vide', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory, '/public/entreprise/recherche-entreprises': [] });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/public/entreprise/acces/moi', { params: {} }));
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        const dialog = screen.getByRole('dialog', { name: 'Voir les profils complets' });
        // Parcours en 3 étapes (lot 15.5) : besoin → entreprise → coordonnées → récapitulatif.
        fireEvent.click(within(dialog).getByRole('button', { name: /Je veux juste voir les profils/ }));
        await screen.findByLabelText(/^Entreprise/);
        fill(/^Entreprise/, 'Acme Fictive');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        expect(within(dialog).getByRole('link', { name: 'Politique de confidentialité' }).getAttribute('href')).toBe('/privacy');
        fill(/^Nom/, 'Paul Durand');
        fill(/E-mail professionnel/, 'paul@acme-fictive.test');
        // Corrections du 12/12 (A.1) : le bouton reste cliquable ; sans la case d'usage, un message sous la case.
        const verify = screen.getByRole('button', { name: /Vérifier ma demande/ }) as HTMLButtonElement;
        expect(verify.disabled).toBe(false);
        fireEvent.click(verify);
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByText('Cochez cette case pour continuer')).toBeTruthy();
        expect(screen.getByTestId('error-summary').textContent).toContain('1 champ à corriger');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(verify);
        await screen.findByTestId('access-recap');
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({
            choice: 'PROFILES', company: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
            termsAccepted: true, website: '', formElapsedMs: expect.any(Number),
        }), { params: {} });
        expect(api.post.mock.calls[0][1]).not.toHaveProperty('offerTitle');
    });

    it('lot 15.8 (point 5) : « J’ai un poste à pourvoir » ouvre « Déposer une offre », formation du profil cochée d’avance', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        fireEvent.click(screen.getByRole('button', { name: /J’ai un poste à pourvoir/ }));
        const state = JSON.parse((await screen.findByTestId('deposit-state')).textContent ?? '{}');
        expect(state.fromProfile).toEqual({ slug: 'bach-rh', studentId: 's1', name: 'Lina M.', formation: 'Bachelor RH' });
        expect(screen.queryByLabelText(/Intitulé du poste/)).toBeNull();
    });

    it('lot 15.8 (point 5) : « Proposer une offre » d’une carte sans accès ouvre le même formulaire', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('propose-offer'));
        const state = JSON.parse((await screen.findByTestId('deposit-state')).textContent ?? '{}');
        expect(state.fromProfile.studentId).toBe('s1');
    });

    it('autocomplétion : la suggestion remplit SIRET, effectif, NAF et IDCC ; API absente : saisie libre, jamais bloquée', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory,
            '/public/entreprise/recherche-entreprises': [{ name: 'ACME FICTIVE', siret: '12345678900012', city: 'PARIS',
                headcount: '20 à 49 salariés', nafCode: '70.22Z', idcc: '1486' }] });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        fireEvent.click(screen.getByRole('button', { name: /Je veux juste voir les profils/ }));
        await screen.findByLabelText(/^Entreprise/);
        fill(/^Entreprise/, 'acme fic');
        const option = await screen.findByRole('option', { name: /ACME FICTIVE/ }, { timeout: 2000 });
        fireEvent.mouseDown(option);
        expect((screen.getByLabelText(/^Entreprise/) as HTMLInputElement).value).toBe('ACME FICTIVE');
        expect((screen.getByLabelText(/SIRET/) as HTMLInputElement).value).toBe('12345678900012');
        expect(screen.getByTestId('company-found').textContent).toContain('20 à 49 salariés');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        fill(/^Nom/, 'Paul Durand');
        fill(/E-mail professionnel/, 'paul@acme-fictive.test');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier ma demande/ }));
        await screen.findByTestId('access-recap');
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({
            company: 'ACME FICTIVE', siret: '12345678900012', headcount: '20 à 49 salariés', nafCode: '70.22Z', idcc: '1486',
        }), { params: {} });
    });

    it('API « Recherche d’entreprises » en panne : aucune suggestion, le formulaire part en saisie manuelle', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory,
            '/public/entreprise/recherche-entreprises': new Error('réseau') });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        fireEvent.click(screen.getByRole('button', { name: /Je veux juste voir les profils/ }));
        await screen.findByLabelText(/^Entreprise/);
        fill(/^Entreprise/, 'Petite Boîte Fictive');
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/public/entreprise/recherche-entreprises', expect.anything()), { timeout: 2000 });
        expect(await screen.findByText('Aucune entreprise trouvée : saisie libre.')).toBeTruthy();
        expect(screen.queryByRole('listbox')).toBeNull();
        // Corrections du 12/12 (A.1) : SIRET incomplet signalé avec le compte des chiffres manquants.
        fill(/SIRET/, '1234');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        expect(screen.getByText('Le SIRET compte 14 chiffres : il en manque 10')).toBeTruthy();
        expect(api.post).not.toHaveBeenCalled();
        fill(/SIRET/, '');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        fill(/^Nom/, 'Eva');
        fill(/E-mail professionnel/, 'eva@boite-fictive.test');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier ma demande/ }));
        await screen.findByTestId('access-recap');
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({ company: 'Petite Boîte Fictive' }), { params: {} });
    });
});

describe('Lot 15.2 : accès inconnu', () => {
    it('question « ai-je un accès ? » en échec : le profil est demandé quand même, le serveur tranche', async () => {
        serve({ '/public/entreprise/acces/moi': new Error('réseau'), '/public/entreprise/profils/s1': profile });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        expect(await screen.findByText('Lina Martin')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Je veux juste voir les profils/ })).toBeNull();
    });
});

describe('Lot 15.8 (point 6) : avec un accès, « Voir le CV » et « Ce profil m’intéresse »', () => {
    const pdf = () => {
        globalThis.URL.createObjectURL = vi.fn(() => 'blob:cv');
        globalThis.URL.revokeObjectURL = vi.fn();
    };

    it('carte avec accès : deux boutons ; « Voir le CV » ouvre directement le CV (consultation enregistrée)', async () => {
        rememberCompanySpaceKey('cle-privee');
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': profile, '/public/entreprise/cv/': new Blob(['%PDF']) });
        renderView();
        await settle();
        const card = screen.getByTestId('candidate-card');
        expect(within(card).queryByRole('button', { name: /Voir le profil complet/ })).toBeNull();
        expect(within(card).queryByRole('button', { name: /Proposer une offre/ })).toBeNull();
        expect(within(card).getByText('Lina M.')).toBeTruthy();
        pdf();
        api.get.mockImplementation((url: string) => {
            if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: access } });
            if (url.startsWith('/public/entreprise/profils/s1')) return Promise.resolve({ data: { data: profile } });
            return Promise.resolve({ data: new Blob(['%PDF']), headers: { 'content-type': 'application/pdf' } });
        });
        await act(async () => { fireEvent.click(within(card).getByRole('button', { name: /Voir le CV/ })); });
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/public/entreprise/cv/jeton.signe?cle=cle-privee', { responseType: 'blob' }));
        expect(api.get).toHaveBeenCalledWith('/public/entreprise/profils/s1', { params: { formation: 'bach-rh', cle: 'cle-privee' } });
    });

    it('« Ce profil m’intéresse » : onglet Pôle Entreprises — format et créneau obligatoires, coordonnées reprises de l’accès', async () => {
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('card-interested'));
        const dialog = screen.getByRole('dialog', { name: 'Ce profil m’intéresse' });
        expect(within(dialog).getByText('Lina M. · Bachelor RH')).toBeTruthy();
        expect(within(dialog).getByRole('tab', { name: 'Contacter le Pôle Entreprises' }).getAttribute('aria-selected')).toBe('true');
        expect((within(dialog).getByLabelText(/^Entreprise/) as HTMLInputElement).value).toBe('Acme Fictive');
        expect((within(dialog).getByLabelText(/^E-mail/) as HTMLInputElement).value).toBe('paul@acme-fictive.test');
        await act(async () => { fireEvent.click(within(dialog).getByTestId('interest-send-pole')); });
        expect(api.post).not.toHaveBeenCalled();
        expect(within(dialog).getByText('Choisissez le format du rendez-vous')).toBeTruthy();
        expect(within(dialog).getByText(/Indiquez le jour, l’heure de début et l’heure de fin/)).toBeTruthy();

        fireEvent.click(within(dialog).getByLabelText(/Visio/));
        fireEvent.change(within(dialog).getByLabelText('Jour du créneau 1'), { target: { value: '2099-01-06' } });
        fireEvent.change(within(dialog).getByLabelText('Début du créneau 1'), { target: { value: '10:00' } });
        fireEvent.change(within(dialog).getByLabelText('Fin du créneau 1'), { target: { value: '09:00' } });
        await act(async () => { fireEvent.click(within(dialog).getByTestId('interest-send-pole')); });
        expect(within(dialog).getByText('L’heure de fin doit être après l’heure de début')).toBeTruthy();
        fireEvent.change(within(dialog).getByLabelText('Fin du créneau 1'), { target: { value: '12:00' } });
        fireEvent.click(within(dialog).getByTestId('interest-add-slot'));
        fireEvent.click(within(dialog).getByTestId('interest-add-slot'));
        expect(within(dialog).queryByTestId('interest-add-slot')).toBeNull();
        fireEvent.click(within(dialog).getByLabelText('Retirer le créneau 3'));
        fireEvent.click(within(dialog).getByLabelText('Retirer le créneau 2'));
        await act(async () => { fireEvent.click(within(dialog).getByTestId('interest-send-pole')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/rendez-vous', expect.objectContaining({
            slug: 'bach-rh', studentId: 's1', format: 'VISIO', slots: [{ date: '2099-01-06', from: '10:00', to: '12:00' }],
            company: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
        }), { params: {} });
        expect(within(dialog).getByTestId('interest-sent').textContent).toContain('Demande envoyée au Pôle Entreprises');
    });

    it('onglet « Contacter l’étudiant » : objet et message préremplis, « Votre e-mail » = e-mail de l’accès (lot 20 : montré à l’étudiant), mention de la copie ; onglets au clavier', async () => {
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('card-interested'));
        const dialog = screen.getByRole('dialog', { name: 'Ce profil m’intéresse' });
        fireEvent.keyDown(within(dialog).getByRole('tab', { name: 'Contacter le Pôle Entreprises' }), { key: 'ArrowRight' });
        expect(within(dialog).getByRole('tab', { name: 'Contacter l’étudiant' }).getAttribute('aria-selected')).toBe('true');
        expect((within(dialog).getByLabelText(/^Objet/) as HTMLInputElement).value).toBe('Votre profil nous intéresse : Acme Fictive');
        expect((within(dialog).getByLabelText(/^Message/) as HTMLTextAreaElement).value).toContain('Bonjour Lina');
        expect((within(dialog).getByLabelText(/^Votre e-mail/) as HTMLInputElement).value).toBe('paul@acme-fictive.test');
        expect(within(dialog).getByTestId('interest-copy-note').textContent).toContain('copie est envoyée au Pôle Entreprises');
        await act(async () => { fireEvent.click(within(dialog).getByTestId('interest-send-student')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/messages-etudiant', {
            slug: 'bach-rh', studentId: 's1', subject: 'Votre profil nous intéresse : Acme Fictive',
            message: expect.stringContaining('Bonjour Lina'), replyTo: 'paul@acme-fictive.test', phone: '0102030405',
        }, { params: {} });
        expect(within(dialog).getByTestId('interest-sent').textContent).toContain('Message envoyé');
    });

    it('fiche (clic sur le nom) : nom complet, « Voir le CV » et « Ce profil m’intéresse » ; plus de « Proposer une offre à ce candidat »', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': profile });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('card-name'));
        const dialog = await screen.findByRole('dialog', { name: 'Lina Martin' });
        expect(within(dialog).getByText('Bachelor RH 2026-2027')).toBeTruthy();
        expect(within(dialog).getByRole('button', { name: /Voir le CV/ })).toBeTruthy();
        expect(within(dialog).queryByTestId('profile-propose-offer')).toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: /Ce profil m’intéresse/ }));
        expect(screen.getByRole('dialog', { name: 'Ce profil m’intéresse' })).toBeTruthy();
    });

    it('lot 15.9 : GitHub et portfolio — sans accès un indicateur sans lien, avec accès un clic enregistré par le serveur puis ouvert ; jamais javascript:', async () => {
        const withLinks = { ...page, candidates: [{ ...page.candidates[0], hasGithub: true, hasPortfolio: true }] };
        serve({ '/public/entreprise/acces/moi': noAccess });
        const { unmount } = renderView(withLinks);
        await settle();
        expect(screen.getByTestId('talent-indicator-github').closest('a, button')).toBeNull();
        expect(screen.getByTestId('talent-indicator-portfolio').closest('a, button')).toBeNull();
        expect(screen.queryByTestId('talent-link-github')).toBeNull();
        unmount();

        const win = { opener: {} as unknown, location: { href: 'about:blank' }, close: vi.fn() };
        const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window);
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockResolvedValueOnce({ data: { data: { url: 'https://github.com/lina-fictive', portfolioFile: false } } });
        const second = renderView(withLinks);
        await settle();
        fireEvent.click(screen.getByTestId('talent-link-github'));
        await settle();
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/liens', { slug: 'bach-rh', studentId: 's1', kind: 'GITHUB' }, expect.anything());
        expect(open).toHaveBeenCalledWith('about:blank', '_blank');
        expect(win.opener).toBeNull();
        expect(win.location.href).toBe('https://github.com/lina-fictive');

        api.post.mockResolvedValueOnce({ data: { data: { url: 'javascript:alert(1)', portfolioFile: false } } });
        fireEvent.click(screen.getByTestId('talent-link-portfolio'));
        await settle();
        expect(win.close).toHaveBeenCalled();
        expect(win.location.href).toBe('https://github.com/lina-fictive');
        second.unmount();
        open.mockRestore();
    });

    it('lot 15.9 : fiche complète — liens GitHub/portfolio présents seulement s’ils existent, plus de lien direct', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': { ...profile, githubUrl: 'https://github.com/lina-fictive' } });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('card-name'));
        const dialog = await screen.findByRole('dialog', { name: 'Lina Martin' });
        expect(within(dialog).getByTestId('talent-link-github')).toBeTruthy();
        expect(within(dialog).queryByTestId('talent-link-portfolio')).toBeNull();
        expect(within(dialog).queryByRole('link', { name: /portfolio|GitHub/i })).toBeNull();
    });

    it('accès retiré entre-temps (403) : le formulaire d’accès s’ouvre', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/annuaire': directory,
            '/public/entreprise/profils/s1': Object.assign(new Error('403'), { response: { status: 403 } }) });
        renderView();
        await settle();
        fireEvent.click(screen.getByTestId('card-view-cv'));
        expect(await screen.findByRole('dialog', { name: 'Voir les profils complets' })).toBeTruthy();
    });
});
