/**
 * Lot 15.2 (Espace entreprise v2) : cartes anonymisées pour tous ; « Voir le profil complet » ouvre le formulaire à deux
 * choix sans accès, le profil complet (nom, CV, portfolio) avec un accès ; préremplissage de « Ce profil m'intéresse » ;
 * autocomplétion « Recherche d'entreprises » qui ne bloque jamais. Données fictives.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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
    candidates: [{ id: 's1', initials: 'L. M.', formation: 'Bachelor RH', rhythm: '2 jours école / 3 jours entreprise',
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

function renderView(p: CompanyProgramPage = page, preview = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<MemoryRouter><QueryClientProvider client={client}><ProgramView page={p} preview={preview} /></QueryClientProvider></MemoryRouter>);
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
    it('carte : initiales, formation, rythme, début, zone et 3 compétences ; ni nom, ni CV, ni portfolio', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess });
        const { container } = renderView();
        const card = screen.getByTestId('candidate-card');
        expect(within(card).getByText('Profil L. M.')).toBeTruthy();
        for (const text of ['Bachelor RH', '2 jours école / 3 jours entreprise', 'Septembre 2026', 'Paris (75)', 'Paie', 'SIRH', 'Recrutement']) {
            expect(within(card).getByText(text)).toBeTruthy();
        }
        expect(screen.queryByRole('button', { name: /Voir le CV/ })).toBeNull();
        expect(screen.queryByTestId('portfolio-link')).toBeNull();
        expect(screen.getByRole('button', { name: /Voir le profil complet/ })).toBeTruthy();
        expect(screen.getByText(/mise en place de contrat avec notre école exclusivement/)).toBeTruthy();
        expect(container.textContent).not.toMatch(/Lina|Martin|@/);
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

    it('« J’ai un poste à pourvoir » : intitulé, formation visée (celle de la page), date à venir et lieu obligatoires', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory, '/public/entreprise/recherche-entreprises': [] });
        api.post.mockResolvedValue({ data: {} });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        fireEvent.click(screen.getByRole('button', { name: /J’ai un poste à pourvoir/ }));
        await screen.findByRole('option', { name: 'Bachelor Communication' });
        expect((screen.getByLabelText(/Formation visée/) as HTMLSelectElement).value).toBe('bach-rh');
        fill(/Intitulé du poste/, 'Alternant(e) RH');
        fill(/^Lieu/, 'Paris 11e');
        fill(/Date de démarrage/, '2020-01-01');
        // Corrections du 12/12 (A.1) : une date passée est signalée sous le champ, le bouton reste cliquable.
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        expect(screen.getByText('La date de démarrage ne peut pas être passée')).toBeTruthy();
        expect(api.post).not.toHaveBeenCalled();
        fill(/Date de démarrage/, '2099-09-01');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Entreprise/);
        fill(/^Entreprise/, 'Acme Fictive');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        fill(/^Nom/, 'Paul Durand');
        fill(/E-mail professionnel/, 'paul@acme-fictive.test');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier ma demande/ }));
        await screen.findByTestId('access-recap');
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({
            choice: 'OFFER', offerTitle: 'Alternant(e) RH', offerProgramSlug: 'bach-rh', offerStartDate: '2099-09-01', offerLocation: 'Paris 11e',
        }), { params: {} });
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

describe('Lot 15.2 : avec un accès, profil complet', () => {
    it('profil complet : nom, promotion, « Voir le CV » (avec la clé du lien privé) ; « Ce profil m’intéresse » prérempli', async () => {
        rememberCompanySpaceKey('cle-privee');
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': profile });
        renderView();
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/public/entreprise/acces/moi', { params: { cle: 'cle-privee' } }));
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        const dialog = await screen.findByRole('dialog', { name: 'Lina Martin' });
        expect(api.get).toHaveBeenCalledWith('/public/entreprise/profils/s1', { params: { formation: 'bach-rh', cle: 'cle-privee' } });
        expect(within(dialog).getByText('Bachelor RH 2026-2027')).toBeTruthy();
        expect(within(dialog).queryByTestId('portfolio-link')).toBeNull();

        api.get.mockResolvedValueOnce({ data: new Blob(['%PDF']), headers: { 'content-type': 'application/pdf' } });
        globalThis.URL.createObjectURL = vi.fn(() => 'blob:cv');
        globalThis.URL.revokeObjectURL = vi.fn();
        await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: /Voir le CV/ })); });
        expect(api.get).toHaveBeenCalledWith('/public/entreprise/cv/jeton.signe?cle=cle-privee', { responseType: 'blob' });

        fireEvent.click(within(dialog).getByRole('button', { name: /Ce profil m’intéresse/ }));
        const request = screen.getByRole('dialog', { name: 'Ce profil m’intéresse' });
        const inputs = request.querySelectorAll('input:not([tabindex="-1"])');
        expect(Array.from(inputs).map((i) => (i as HTMLInputElement).value)).toEqual(['Acme Fictive', 'Paul Durand', 'paul@acme-fictive.test', '0102030405']);
        expect((request.querySelector('textarea') as HTMLTextAreaElement).value).toContain('Lina Martin');
    });

    it('lot 14 : « Voir le portfolio » seulement si l’étudiant en a donné un, nouvel onglet sans transmettre la page ; jamais javascript:', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': { ...profile, portfolioUrl: 'https://www.behance.net/lina' } });
        const { unmount } = renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        const link = await screen.findByRole('link', { name: /Voir le portfolio/ }) as HTMLAnchorElement;
        expect(link.href).toBe('https://www.behance.net/lina');
        expect(link.target).toBe('_blank');
        expect(link.rel.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer', 'nofollow']));
        unmount();

        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/profils/s1': { ...profile, portfolioUrl: 'javascript:alert(1)' } });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        await screen.findByRole('dialog', { name: 'Lina Martin' });
        expect(screen.queryByTestId('portfolio-link')).toBeNull();
    });

    it('accès retiré entre-temps (403) : le formulaire d’accès s’ouvre', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/annuaire': directory,
            '/public/entreprise/profils/s1': Object.assign(new Error('403'), { response: { status: 403 } }) });
        renderView();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        expect(await screen.findByRole('dialog', { name: 'Voir les profils complets' })).toBeTruthy();
    });
});
