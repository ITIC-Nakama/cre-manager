/**
 * Lot 15.6, étape 2 — « Déposer une offre » :
 * avec un accès valable : panneau direct, en-tête « Offre déposée au nom de … », aperçu, envoi vers
 * /public/entreprise/offres/deposer ; « Une autre entreprise » efface l'accès mais garde les champs du poste ;
 * sans accès : étapes entreprise et coordonnées, envoi par la demande d'accès (§28) ; formations suggérées ;
 * brouillon navigateur (§16). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { todayIso } from '../../../components/company/fieldChecks';
import CompanyDepositPage from './CompanyDepositPage';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = {
    homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null,
    phone: null, warningText: null, offerReviewDelay: '2 jours ouvrés',
};
const directory = {
    texts, levelColors: {},
    levels: [{ level: 'BACHELOR', domains: [{ domain: 'RH', programs: [
        { slug: 'bach-rh', label: 'RH', displayName: 'Bachelor RH', cvCount: 2 },
        { slug: 'bts-gpme', label: 'GPME', displayName: 'BTS GPME', cvCount: 1 },
    ] }] }],
};
const contractTypes = [
    { id: 'ct-alt', label: 'Alternance', code: null },
    { id: 'ct-stage', label: 'Stage', code: 'STAGE' },
    { id: 'ct-cdd', label: 'CDD', code: 'CDD' },
];
const withAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'rh@acme-fictive.test', phone: null, expiresAt: '2027-01-30T10:00:00Z' };
const noAccess = { active: false, companyName: null, contactName: null, email: null, phone: null, expiresAt: null };

function serve(access: unknown, suggestions: unknown[] = []) {
    api.get.mockImplementation((url: string) => {
        if (url.startsWith('/public/entreprise/annuaire')) return Promise.resolve({ data: { data: directory } });
        if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: access } });
        if (url.startsWith('/public/entreprise/types-de-contrat')) return Promise.resolve({ data: { data: contractTypes } });
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
    api.post.mockImplementation((url: string) => {
        if (url.startsWith('/public/entreprise/offres/suggestions')) return Promise.resolve({ data: { data: suggestions } });
        return Promise.resolve({ data: { data: null } });
    });
}

function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/entreprise/deposer-une-offre']}>
                <Routes>
                    <Route path="/entreprise/deposer-une-offre" element={<CompanyDepositPage />} />
                    <Route path="/entreprise/merci" element={<p data-testid="merci">Merci</p>} />
                    <Route path="/entreprise/acces" element={<p>Accès</p>} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });
// Changement d'étape : l'animation de sortie (AnimatePresence mode="wait") dure 0,25 s.
const settleStep = () => act(async () => { await new Promise((r) => setTimeout(r, 450)); });
const type = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });

/** Remplit le formulaire du poste au complet, sauf l'adresse de candidature (proposée avec un accès, à saisir sinon). */
async function fillPost() {
    type('depot-titre', 'Alternant(e) assistant(e) RH');
    fireEvent.change(document.getElementById('depot-formations')!, { target: { value: 'bach-rh' } });
    type('depot-contrat', 'ct-alt');
    fireEvent.click(screen.getByLabelText('3 semaines entreprise / 1 semaine école'));
    type('depot-debut', '2027-09-01');
    type('depot-lieu', 'Paris 11e');
    fireEvent.click(screen.getByLabelText('Télétravail possible'));
    type('depot-missions', 'Gestion administrative du personnel.');
    type('depot-profil', 'Rigueur et discrétion.');
    fireEvent.click(screen.getByLabelText(/ITIC Paris présélectionne/));
    await settle();
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
});

describe('Étape 2 : dépôt direct avec un accès valable', () => {
    it('affiche « Offre déposée au nom de », passe par l’aperçu et envoie vers /offres/deposer sans redemander l’entreprise', async () => {
        serve(withAccess);
        mount();
        await settle();
        const identity = screen.getByTestId('deposit-identity');
        expect(identity.textContent).toContain('Acme Fictive');
        expect(identity.textContent).toContain('Paul Durand');
        // Aucune étape entreprise/coordonnées : pas de champ e-mail professionnel.
        expect(document.getElementById('depot-email')).toBeNull();

        await fillPost();
        fireEvent.click(screen.getByRole('button', { name: /Vérifier l’aperçu/ }));
        await settle();
        const preview = screen.getByTestId('deposit-preview');
        // L'aperçu répète qui dépose, le poste et le délai de relecture.
        expect(preview.textContent).toContain('Acme Fictive');
        expect(preview.textContent).toContain('Alternant(e) assistant(e) RH');
        expect(preview.textContent).toContain('Bachelor RH');
        expect(preview.textContent).toContain('2 jours ouvrés');

        fireEvent.click(within(preview).getByRole('button', { name: /Déposer l’offre/ }));
        await settle();
        const call = api.post.mock.calls.find(([url]) => url === '/public/entreprise/offres/deposer');
        expect(call).toBeTruthy();
        expect(call![1]).toMatchObject({
            title: 'Alternant(e) assistant(e) RH', programSlugs: ['bach-rh'], programsUnknown: false,
            contractTypeId: 'ct-alt', remoteWork: 'HYBRID', missions: 'Gestion administrative du personnel.',
            rhythm: '3 semaines entreprise / 1 semaine école', candidateRouting: 'SCHOOL', applyEmail: 'rh@acme-fictive.test',
        });
        expect(screen.getByTestId('merci')).toBeTruthy();
    });

    it('« Une autre entreprise » efface l’accès (cookie oublié) mais garde les champs du poste déjà remplis', async () => {
        serve(withAccess);
        mount();
        await settle();
        type('depot-titre', 'Alternant(e) assistant(e) RH');
        fireEvent.click(screen.getByTestId('switch-company'));
        await settle();
        serve(noAccess);
        fireEvent.click(screen.getByRole('button', { name: 'Une autre entreprise' }));
        await settle();
        expect(api.post.mock.calls.some(([url]) => url === '/public/entreprise/acces/quitter')).toBe(true);
        // L'accès n'est plus là : les étapes entreprise/coordonnées apparaissent, le poste est gardé.
        expect(screen.getByTestId('deposit-no-access')).toBeTruthy();
        expect((document.getElementById('depot-titre') as HTMLInputElement).value).toBe('Alternant(e) assistant(e) RH');
    });

    it('propose des formations suggérées par les mots-clés et les ajoute d’un clic', async () => {
        serve(withAccess, [{ slug: 'bts-gpme', name: 'BTS GPME', score: 3 }]);
        mount();
        await settle();
        type('depot-titre', 'Assistant(e) de gestion PME');
        // La suggestion part après un délai de frappe (600 ms).
        await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
        const suggestions = screen.getByTestId('program-suggestions');
        fireEvent.click(within(suggestions).getByRole('button', { name: '+ BTS GPME' }));
        expect(screen.getByTestId('picked-programs').textContent).toContain('BTS GPME');
    });
});

describe('Étape 2 : sans accès, le dépôt passe par la demande d’accès (§28)', () => {
    it('ajoute les étapes entreprise et coordonnées, puis envoie l’offre complète avec la demande d’accès', async () => {
        serve(noAccess);
        mount();
        await settle();
        expect(screen.getByTestId('deposit-no-access')).toBeTruthy();
        expect(screen.getByText('J’ai déjà un accès')).toBeTruthy();

        await fillPost();
        type('depot-candidatures', 'candidatures@nova-fictive.test');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await settleStep();
        type('depot-entreprise', 'Nova Fictive');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await settleStep();
        type('depot-nom', 'Iris Lebrun');
        // L'adresse de candidature est proposée comme e-mail du contact.
        expect((document.getElementById('depot-email') as HTMLInputElement).value).toBe('candidatures@nova-fictive.test');
        type('depot-email', 'rh@nova-fictive.test');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier l’aperçu/ }));
        await settle();
        const preview = screen.getByTestId('deposit-preview');
        expect(preview.textContent).toContain('Nova Fictive');

        fireEvent.click(within(preview).getByRole('button', { name: /Déposer l’offre/ }));
        await settle();
        const call = api.post.mock.calls.find(([url]) => url === '/public/entreprise/acces');
        expect(call).toBeTruthy();
        expect(call![1]).toMatchObject({
            choice: 'OFFER', company: 'Nova Fictive', email: 'rh@nova-fictive.test', termsAccepted: true,
            offerTitle: 'Alternant(e) assistant(e) RH', offerProgramSlugs: ['bach-rh'], offerContractTypeId: 'ct-alt',
            offerRemote: 'HYBRID', offerMissions: 'Gestion administrative du personnel.',
            offerCandidateRouting: 'SCHOOL', offerApplyEmail: 'candidatures@nova-fictive.test',
        });
        // Jamais par le dépôt direct sans accès.
        expect(api.post.mock.calls.some(([url]) => url === '/public/entreprise/offres/deposer')).toBe(false);
        expect(screen.getByTestId('merci')).toBeTruthy();
    });

    it('champ obligatoire manquant : messages par champ, rien ne part', async () => {
        serve(noAccess);
        mount();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await settle();
        expect(screen.getByText(/Indiquez l’intitulé du poste/)).toBeTruthy();
        expect(screen.getByText(/Choisissez au moins une formation/)).toBeTruthy();
        // Réunion du 22/12 : l'adresse et l'envoi des candidatures sont obligatoires.
        expect(screen.getByText('Indiquez l’adresse e-mail où recevoir les candidatures')).toBeTruthy();
        expect(screen.getByText('Choisissez comment recevoir les candidatures')).toBeTruthy();
        expect(api.post.mock.calls.some(([url]) => url === '/public/entreprise/acces')).toBe(false);
        // L'erreur s'efface dès la saisie, sans attendre la sortie du champ.
        type('depot-missions', 'M');
        expect(screen.queryByText('Décrivez les missions confiées')).toBeNull();
    });
});

describe('Réunion du 22/12 : contrat, rythme, date et lieu de travail', () => {
    const rhythms = () => [...document.querySelectorAll('#depot-rythme input[type="radio"]')].map((i) => (i as HTMLInputElement).value);

    it('l’alternance et le stage ont chacun deux rythmes, les autres contrats un texte libre ; changer de contrat efface le rythme', async () => {
        serve(withAccess);
        mount();
        await settle();
        expect((document.getElementById('depot-rythme') as HTMLInputElement).disabled).toBe(true);
        type('depot-contrat', 'ct-alt');
        expect(rhythms()).toEqual(['3 semaines entreprise / 1 semaine école', '3 jours entreprise / 2 jours école']);
        fireEvent.click(screen.getByLabelText('3 jours entreprise / 2 jours école'));
        type('depot-contrat', 'ct-stage');
        expect(rhythms()).toEqual(['Stage alterné (en parallèle des cours)', 'Période de stage obligatoire']);
        expect(document.querySelector('#depot-rythme input:checked')).toBeNull();
        fireEvent.click(screen.getByLabelText('Période de stage obligatoire'));
        type('depot-contrat', 'ct-cdd');
        const free = document.getElementById('depot-rythme') as HTMLInputElement;
        expect(free.type).toBe('text');
        expect(free.value).toBe('');
    });

    it('« Dès aujourd’hui » remplit la date du jour ; deux lieux de travail, sans « Télétravail complet »', async () => {
        serve(withAccess);
        mount();
        await settle();
        fireEvent.click(screen.getByTestId('start-today'));
        expect((document.getElementById('depot-debut') as HTMLInputElement).value).toBe(todayIso());
        expect(screen.getByLabelText('Présentiel')).toBeTruthy();
        expect(screen.getByLabelText('Télétravail possible')).toBeTruthy();
        expect(screen.queryByLabelText('Télétravail complet')).toBeNull();
    });
});

describe('Étape 2 : brouillon navigateur (§16)', () => {
    it('propose de reprendre le brouillon à la réouverture, et le remet dans le formulaire', async () => {
        serve(withAccess);
        const first = mount();
        await settle();
        type('depot-titre', 'Alternant(e) comptable');
        // L'enregistrement du brouillon attend 800 ms après la frappe.
        await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
        first.unmount();

        serve(withAccess);
        mount();
        await settle();
        fireEvent.click(screen.getByRole('button', { name: 'Reprendre' }));
        expect((document.getElementById('depot-titre') as HTMLInputElement).value).toBe('Alternant(e) comptable');
    });
});
