/**
 * Lot 15.3 (Espace entreprise v2) : « Proposer une offre » (avec ou sans accès, accès perdu, plafond), description du
 * formulaire d'accès, onglet « Offres à valider » (lecture seule pour un non-valideur, relecture puis validation,
 * refus avec motif), réglage des valideurs (admin), pastilles et étiquette « Espace entreprise ». Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProgramView from '../../../components/company/ProgramView';
import OfferCard from '../../../components/shared/OfferCard';
import OffersTab from './OffersTab';
import { guessContractTypeId } from './offerContractGuess';
import OfferValidationSection from './OfferValidationSection';
import { fetchNewCompanyRequestCount } from '../../../api-s/requests/CompanySpaceRequest';
import type {
    AdminCompanyOffer, CompanyAccess, CompanyOfferQueue, CompanyProgramPage, OfferValidationSettings,
} from '../../../api-s/requests/CompanySpaceRequest';
import type { JobOffer } from '../../../types/models/JobOffer';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Contact', contactText: null, address: null, phone: null, warningText: null };
const page: CompanyProgramPage = {
    texts, slug: 'bach-rh', level: 'BACHELOR', domain: 'Ressources humaines', label: 'RH', displayName: 'Bachelor RH', intro: 'Intro.',
    candidates: [{ id: 's1', initials: 'L. M.', formation: 'Bachelor RH', rhythm: null, availability: null, zone: 'Paris (75)', skills: [] }],
};
const directory = { texts, levelColors: {}, levels: [{ level: 'BACHELOR', domains: [{ domain: 'Ressources humaines', programs: [
    { slug: 'bach-rh', label: 'RH', displayName: 'Bachelor RH', cvCount: 1 },
] }] }] };
const noAccess: CompanyAccess = { active: false, companyName: null, contactName: null, email: null, phone: null, expiresAt: null };
const access: CompanyAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
    phone: null, expiresAt: '2027-01-30T10:00:00Z' };

const offer: AdminCompanyOffer = {
    id: 'o1', status: 'PENDING', title: 'Alternant(e) chargé(e) de recrutement', description: 'Recrutement et intégration.',
    location: 'Paris 11e', startDate: '2027-09-01', programId: 'p1', programName: 'Bachelor RH', companyId: 'c1',
    companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'rh@acme-fictive.test', phone: null, studentId: 's1',
    studentName: 'Lina Martin', studentPromotion: 'Bachelor RH 2026-2027', createdAt: '2026-12-09T09:00:00Z', decidedAt: null,
    decidedBy: null, refusalReason: null, jobOfferId: null,
    // Lot 15.6 : champs du dépôt direct (offre d'avant le lot : tout à vide).
    programIds: ['p1'], programNames: ['Bachelor RH'], programsUnknown: false, contractTypeId: null, contractTypeLabel: null,
    rhythm: null, remoteWork: null, missions: null, candidateProfile: null, salary: null, applyEmail: null, filledAt: null,
};
const contractTypes = [
    { id: 'ct-cdi', label: 'CDI', description: null, active: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'ct-alt', label: 'Alternance', description: null, active: true, createdAt: '2026-01-01T00:00:00Z' },
];
const staff = [
    { id: 'u1', name: 'Nadia Conseil', role: 'ADVISOR' as const, jobTitle: null },
    { id: 'u2', name: 'Romane Relations', role: 'ADVISOR' as const, jobTitle: 'Chargée de relations entreprises' },
];
const validation: OfferValidationSettings = {
    roles: [], jobTitles: [], validatorIds: [], dailyCap: 3, staff, knownJobTitles: ['Chargée de relations entreprises'], validators: staff,
};

/** Réponses de l'API selon l'adresse (le reste : 404). */
function serve(routes: Record<string, unknown>) {
    api.get.mockImplementation((url: string) => {
        for (const [prefix, body] of Object.entries(routes)) {
            if (url.startsWith(prefix)) return Promise.resolve({ data: { data: body } });
        }
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
}
const httpError = (status: number) => Promise.reject(Object.assign(new Error(String(status)), { response: { status, data: {} } }));

function wrap(ui: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<MemoryRouter><QueryClientProvider client={client}>{ui}</QueryClientProvider></MemoryRouter>);
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const nextYear = `${new Date().getFullYear() + 1}-03-01`;

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    api.get.mockReset();
    api.post.mockReset();
    api.put.mockReset();
});

describe('Lot 15.3 : « Proposer une offre » côté entreprise', () => {
    it('avec un accès : formulaire court, envoi au serveur (candidat et formation), confirmation « relue par l’équipe »', async () => {
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockResolvedValue({ data: {} });
        wrap(<ProgramView page={page} />);
        await settle();
        fireEvent.click(screen.getByTestId('propose-offer'));
        const dialog = screen.getByRole('dialog', { name: 'Proposer une offre à ce candidat' });
        expect(within(dialog).getByText(/Profil L\. M\./)).toBeTruthy();
        const submit = within(dialog).getByRole('button', { name: 'Envoyer l’offre à l’équipe' }) as HTMLButtonElement;
        // Corrections du 12/12 (A.1) : le bouton reste cliquable ; un clic à vide affiche un message sous chaque champ fautif.
        expect(submit.disabled).toBe(false);
        fireEvent.click(submit);
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByTestId('error-summary').textContent).toContain('3 champs à corriger');
        expect(screen.getByText('Indiquez la date de démarrage')).toBeTruthy();
        fill(/Intitulé du poste/, 'Alternant(e) RH');
        fill(/Date de démarrage/, nextYear);
        fill(/^Lieu/, 'Paris 11e');
        fill(/Description/, 'Paie et recrutement.');
        await act(async () => { fireEvent.click(submit); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/offres', {
            slug: 'bach-rh', studentId: 's1', title: 'Alternant(e) RH', startDate: nextYear, location: 'Paris 11e',
            description: 'Paie et recrutement.',
        }, { params: {} });
        expect(screen.getByTestId('offer-sent').textContent).toContain('relit');
    });

    it('sans accès : le formulaire d’accès s’ouvre (rien n’est envoyé)', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory });
        wrap(<ProgramView page={page} />);
        await settle();
        fireEvent.click(screen.getByTestId('propose-offer'));
        expect(screen.getByRole('dialog', { name: 'Voir les profils complets' })).toBeTruthy();
        expect(screen.queryByRole('dialog', { name: 'Proposer une offre à ce candidat' })).toBeNull();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('accès retiré entre-temps (403) : le formulaire d’accès remplace la proposition', async () => {
        serve({ '/public/entreprise/acces/moi': access, '/public/entreprise/annuaire': directory });
        api.post.mockImplementation(() => httpError(403));
        wrap(<ProgramView page={page} />);
        await settle();
        fireEvent.click(screen.getByTestId('propose-offer'));
        fill(/Intitulé du poste/, 'Alternant(e) RH');
        fill(/Date de démarrage/, nextYear);
        fill(/^Lieu/, 'Paris 11e');
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer l’offre à l’équipe' })); });
        await waitFor(() => expect(screen.getByRole('dialog', { name: 'Voir les profils complets' })).toBeTruthy());
        expect(screen.queryByRole('dialog', { name: 'Proposer une offre à ce candidat' })).toBeNull();
    });

    it('plafond du jour atteint (429) : message clair, la saisie est gardée', async () => {
        serve({ '/public/entreprise/acces/moi': access });
        api.post.mockImplementation(() => httpError(429));
        wrap(<ProgramView page={page} />);
        await settle();
        fireEvent.click(screen.getByTestId('propose-offer'));
        fill(/Intitulé du poste/, 'Alternant(e) RH');
        fill(/Date de démarrage/, nextYear);
        fill(/^Lieu/, 'Paris 11e');
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer l’offre à l’équipe' })); });
        expect(screen.getByRole('alert').textContent).toContain('plusieurs offres aujourd’hui');
        expect((screen.getByLabelText(/Intitulé du poste/) as HTMLInputElement).value).toBe('Alternant(e) RH');
    });

    it('aperçu du back-office : bouton désactivé', () => {
        wrap(<ProgramView page={page} preview />);
        expect((screen.getByTestId('propose-offer') as HTMLButtonElement).disabled).toBe(true);
    });

    it('formulaire d’accès « J’ai un poste à pourvoir » : la description part avec l’offre', async () => {
        serve({ '/public/entreprise/acces/moi': noAccess, '/public/entreprise/annuaire': directory });
        api.post.mockResolvedValue({ data: {} });
        wrap(<ProgramView page={page} />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Voir le profil complet/ }));
        // Parcours en 3 étapes (lot 15.5) : besoin (avec le poste) → entreprise → coordonnées → récapitulatif.
        fireEvent.click(screen.getByRole('button', { name: /J’ai un poste à pourvoir/ }));
        fill(/Intitulé du poste/, 'Alternant(e) RH');
        fill(/Date de démarrage/, nextYear);
        fill(/^Lieu/, 'Paris 11e');
        fireEvent.change(screen.getByTestId('offer-description'), { target: { value: 'Missions de paie.' } });
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Entreprise/);
        fill(/^Entreprise/, 'Acme Fictive');
        fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
        await screen.findByLabelText(/^Nom/);
        fill(/^Nom/, 'Paul Durand');
        fill(/E-mail professionnel/, 'paul@acme-fictive.test');
        fireEvent.click(screen.getByTestId('terms'));
        fireEvent.click(screen.getByRole('button', { name: /Vérifier ma demande/ }));
        await act(async () => { fireEvent.click(screen.getByTestId('access-recap-ok')); });
        expect(api.post).toHaveBeenCalledWith('/public/entreprise/acces', expect.objectContaining({
            choice: 'OFFER', offerTitle: 'Alternant(e) RH', offerDescription: 'Missions de paie.',
        }), { params: {} });
    });
});

describe('Lot 15.3 : onglet « Offres à valider »', () => {
    const queue = (canDecide: boolean): CompanyOfferQueue => ({ content: [offer], pendingCount: 1, canDecide });

    it('non-valideur : il voit l’offre (candidat visé, contact) mais aucun bouton de décision', async () => {
        serve({ '/company-space/offers': queue(false) });
        wrap(<OffersTab />);
        await settle();
        const card = screen.getByTestId('company-offer');
        expect(within(card).getByText('Alternant(e) chargé(e) de recrutement')).toBeTruthy();
        expect(within(card).getByText('Lina Martin')).toBeTruthy();
        expect(within(card).getByText('rh@acme-fictive.test')).toBeTruthy();
        expect(screen.getByRole('note').textContent).toContain('valideurs');
        expect(screen.queryByRole('button', { name: /Relire et valider/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Refuser/ })).toBeNull();
        expect(screen.getByRole('button', { name: 'À valider · 1' })).toBeTruthy();
    });

    it('valideur : relecture préremplie (Alternance, adresse de l’entreprise), seules les corrections partent avec la validation', async () => {
        serve({ '/company-space/offers': queue(true), '/jobboard/contract-types/active/list': contractTypes });
        api.post.mockResolvedValue({ data: { data: { ...offer, status: 'APPROVED' } } });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Relire et valider/ }));
        await settle();
        const dialog = screen.getByRole('dialog', { name: 'Relire l’offre de Acme Fictive' });
        expect(within(dialog).getByText(/messagerie de Lina Martin/)).toBeTruthy();
        expect((within(dialog).getByTestId('offer-contract') as HTMLSelectElement).value).toBe('ct-alt');
        expect((within(dialog).getByLabelText('Adresse de candidature') as HTMLInputElement).value).toBe('rh@acme-fictive.test');
        fireEvent.change(within(dialog).getByLabelText('Intitulé du poste'), { target: { value: 'Chargé(e) de recrutement H/F' } });
        await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: /Valider et publier/ })); });
        expect(api.post).toHaveBeenCalledWith('/company-space/offers/o1/approve', {
            title: 'Chargé(e) de recrutement H/F', contractTypeId: 'ct-alt', applyEmail: 'rh@acme-fictive.test',
        });
    });

    it('valideur : une offre restée en file avec une date déjà passée se corrige sans renvoyer cette date', async () => {
        const stale = { ...offer, startDate: '2026-01-05' };
        serve({ '/company-space/offers': { ...queue(true), content: [stale] }, '/jobboard/contract-types/active/list': contractTypes });
        api.put.mockResolvedValue({ data: { data: stale } });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Relire et valider/ }));
        await settle();
        const dialog = screen.getByRole('dialog', { name: 'Relire l’offre de Acme Fictive' });
        const date = within(dialog).getByLabelText('Date de démarrage') as HTMLInputElement;
        expect(date.min).toBe('');
        fireEvent.change(within(dialog).getByLabelText('Lieu'), { target: { value: 'Lyon 3e' } });
        await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: /^Enregistrer/ })); });
        expect(api.put).toHaveBeenCalledWith('/company-space/offers/o1', { location: 'Lyon 3e' });
    });

    it('valideur : adresse de candidature invalide ou intitulé trop court, « Valider » reste désactivé', async () => {
        serve({ '/company-space/offers': queue(true), '/jobboard/contract-types/active/list': contractTypes });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Relire et valider/ }));
        await settle();
        const approve = screen.getByRole('button', { name: /Valider et publier/ }) as HTMLButtonElement;
        expect(approve.disabled).toBe(false);
        fireEvent.change(screen.getByLabelText('Adresse de candidature'), { target: { value: 'pas-une-adresse' } });
        expect(approve.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText('Adresse de candidature'), { target: { value: 'rh@acme-fictive.test' } });
        fireEvent.change(screen.getByLabelText('Intitulé du poste'), { target: { value: 'RH' } });
        expect(approve.disabled).toBe(true);
    });

    it('valideur : refus avec motif envoyé à l’entreprise', async () => {
        serve({ '/company-space/offers': queue(true) });
        api.post.mockResolvedValue({ data: { data: { ...offer, status: 'REFUSED' } } });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /^Refuser$/ }));
        fireEvent.change(screen.getByLabelText(/Motif/), { target: { value: 'Poste hors de nos formations.' } });
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refuser l’offre' })); });
        expect(api.post).toHaveBeenCalledWith('/company-space/offers/o1/refuse', { reason: 'Poste hors de nos formations.' });
    });

    it('offres refusées : décideur, date et motif affichés', async () => {
        serve({ '/company-space/offers': { content: [{ ...offer, status: 'REFUSED', decidedAt: '2026-12-09T10:00:00Z',
            decidedBy: 'Nadia Conseil', refusalReason: 'Poste hors de nos formations.' }], pendingCount: 0, canDecide: true } });
        wrap(<OffersTab />);
        fireEvent.click(screen.getByRole('button', { name: 'Refusées' }));
        await settle();
        expect(api.get).toHaveBeenCalledWith('/company-space/offers', { params: { status: 'REFUSED' } });
        expect(screen.getByText(/Refusée par Nadia Conseil/)).toBeTruthy();
        expect(screen.getByText(/Poste hors de nos formations\./)).toBeTruthy();
    });

    it('erreur de chargement : message, pas de chargement sans fin', async () => {
        api.get.mockImplementation(() => httpError(500));
        wrap(<OffersTab />);
        await settle();
        expect(screen.getByRole('alert').textContent).toContain('n’ont pas pu être chargées');
    });
});

describe('Lot 15.3 : réglage des valideurs', () => {
    it('conseiller : il voit la règle (toute l’équipe) sans pouvoir la modifier', async () => {
        serve({ '/company-space/offer-settings': validation });
        wrap(<OfferValidationSection isAdmin={false} />);
        await settle();
        expect(screen.getByTestId('current-validators').textContent).toContain('toute l’équipe (2 personne(s))');
        expect((screen.getByTestId('offer-cap') as HTMLInputElement).disabled).toBe(true);
        expect(screen.queryByTestId('save-offer-validation')).toBeNull();
    });

    it('réglage illisible (erreur serveur) : message, le reste des Réglages reste utilisable', async () => {
        api.get.mockImplementation(() => httpError(500));
        wrap(<OfferValidationSection isAdmin />);
        await settle();
        expect(screen.getByRole('alert').textContent).toContain('n’a pas pu être chargé');
    });

    it('admin : rôle, fonction, personne nommée et plafond envoyés ensemble ; plafond hors bornes refusé', async () => {
        serve({ '/company-space/offer-settings': validation });
        api.put.mockResolvedValue({ data: { data: validation } });
        wrap(<OfferValidationSection isAdmin />);
        await settle();
        fireEvent.click(screen.getByLabelText('Administrateurs'));
        fireEvent.change(screen.getByPlaceholderText(/Chargée de relations/), { target: { value: 'Responsable  relations entreprises' } });
        fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }));
        fireEvent.click(screen.getByLabelText(/Nadia Conseil/));
        const save = screen.getByTestId('save-offer-validation') as HTMLButtonElement;
        fireEvent.change(screen.getByTestId('offer-cap'), { target: { value: '0' } });
        expect(save.disabled).toBe(true);
        fireEvent.change(screen.getByTestId('offer-cap'), { target: { value: '5' } });
        await act(async () => { fireEvent.click(save); });
        expect(api.put).toHaveBeenCalledWith('/company-space/offer-settings', {
            roles: ['ADMIN'], jobTitles: ['Responsable relations entreprises'], validatorIds: ['u1'], dailyCap: 5,
        });
    });
});

describe('Lot 15.3 : pastilles et étiquette', () => {
    it('pastille : demandes, offres et accès à valider (ancien serveur sans ces champs : 0)', async () => {
        api.get.mockResolvedValueOnce({ data: { data: { count: 2, offersToValidate: 3, accessToApprove: 1 } } });
        expect(await fetchNewCompanyRequestCount()).toEqual({ count: 2, offersToValidate: 3, accessToApprove: 1 });
        api.get.mockResolvedValueOnce({ data: { data: { count: 1 } } });
        expect(await fetchNewCompanyRequestCount()).toEqual({ count: 1, offersToValidate: 0, accessToApprove: 0 });
    });

    it('offre publiée depuis l’Espace entreprise : étiquette « Espace entreprise » sur la carte de l’étudiant', () => {
        const job = {
            id: 'j1', title: 'Alternant(e) RH', company: 'Acme Fictive', description: 'Texte', location: 'Paris',
            contractType: contractTypes[1], sector: null, externalLink: null, active: true, createdAt: '2026-12-09T09:00:00Z',
            updatedAt: '2026-12-09T09:00:00Z', applicationCount: 0, source: 'MANUAL', companyLogoUrl: null, expiresAt: null,
            publishedAt: null, createdByFirstName: 'Nadia', createdByLastName: 'Conseil', emailCandidature: 'rh@acme-fictive.test',
            fromCompanySpace: true,
        } as JobOffer;
        const props = { isApplied: false, applicationId: undefined, isApplying: false, onSelect: () => {}, onApply: () => {},
            onPostuler: () => {}, onWithdraw: () => {} };
        const { rerender } = wrap(<OfferCard offer={job} {...props} />);
        expect(screen.getByTestId('company-space-badge').textContent).toBe('Espace entreprise');
        rerender(<MemoryRouter><QueryClientProvider client={new QueryClient()}><OfferCard offer={{ ...job, fromCompanySpace: false }} {...props} /></QueryClientProvider></MemoryRouter>);
        expect(screen.queryByTestId('company-space-badge')).toBeNull();
    });
});

describe('Corrections du 12/12 : type de contrat proposé d’après l’intitulé de l’offre', () => {
    const types = [...contractTypes, { id: 'ct-stage', label: 'Stage', description: null, active: true, createdAt: '2026-01-01T00:00:00Z' }];

    it('« stage » donne Stage ; alternance, apprentissage ou professionnalisation donnent Alternance ; sinon aucun choix', () => {
        expect(guessContractTypeId('Stage assistant(e) comptable', types)).toBe('ct-stage');
        expect(guessContractTypeId('Recherche STAGIAIRE marketing', types)).toBe('ct-stage');
        expect(guessContractTypeId('Alternance développeur web', types)).toBe('ct-alt');
        expect(guessContractTypeId('Contrat d’apprentissage — vente', types)).toBe('ct-alt');
        expect(guessContractTypeId('Contrat de professionnalisation', types)).toBe('ct-alt');
        expect(guessContractTypeId('Chargé(e) de clientèle', types)).toBe('');
        // « stage » au milieu d’un mot ne compte pas.
        expect(guessContractTypeId('Community manager backstage', types)).toBe('');
    });

    it('intitulé ambigu : aucun type présélectionné et « Valider et publier » désactivé tant que le type n’est pas choisi', async () => {
        const ambiguous = { ...offer, title: 'Chargé(e) de clientèle' };
        serve({ '/company-space/offers': { content: [ambiguous], pendingCount: 1, canDecide: true }, '/jobboard/contract-types/active/list': types });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Relire et valider/ }));
        await settle();
        const dialog = screen.getByRole('dialog', { name: 'Relire l’offre de Acme Fictive' });
        expect((within(dialog).getByTestId('offer-contract') as HTMLSelectElement).value).toBe('');
        const approve = within(dialog).getByRole('button', { name: /Valider et publier/ }) as HTMLButtonElement;
        expect(approve.disabled).toBe(true);
        fireEvent.change(within(dialog).getByTestId('offer-contract'), { target: { value: 'ct-stage' } });
        expect(approve.disabled).toBe(false);
    });

    it('« Stage … » : le type Stage est présélectionné dans la relecture', async () => {
        const stage = { ...offer, title: 'Stage assistant(e) RH' };
        serve({ '/company-space/offers': { content: [stage], pendingCount: 1, canDecide: true }, '/jobboard/contract-types/active/list': types });
        wrap(<OffersTab />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: /Relire et valider/ }));
        await settle();
        expect((screen.getByTestId('offer-contract') as HTMLSelectElement).value).toBe('ct-stage');
    });
});
