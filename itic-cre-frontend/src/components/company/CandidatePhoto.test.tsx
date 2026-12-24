/**
 * Corrections du 22/12 (Jules, Espace entreprise) : photo à côté du nom des candidats. Floue tant que l'entreprise n'a
 * proposé aucune offre, nette ensuite, absente si l'étudiant ne l'a pas mise sur son CV. Données fictives.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProgramView from './ProgramView';
import type { CompanyAccess, CompanyProgramPage } from '../../api-s/requests/CompanySpaceRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const texts = { homeTitle: 'Espace Entreprise', homeIntro: null, contactTitle: 'Un profil vous intéresse ?', contactText: null,
    address: null, phone: null, warningText: null };
const page = {
    texts, slug: 'bach-rh', level: 'BACHELOR', domain: 'Ressources humaines', label: 'RH', displayName: 'Ressources humaines',
    intro: 'CV de nos étudiants.',
    candidates: [
        { id: 's1', name: 'Lina M.', initials: 'LM', formation: 'Ressources humaines', rhythm: null, availability: null, zone: null,
            skills: [], hasPhoto: true },
        { id: 's2', name: 'Omar C.', initials: 'OC', formation: 'Ressources humaines', rhythm: null, availability: null, zone: null,
            skills: [], hasPhoto: false },
    ],
} as unknown as CompanyProgramPage;
const base: CompanyAccess = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test',
    phone: null, expiresAt: '2027-01-30T10:00:00Z' };

function serve(access: CompanyAccess) {
    api.get.mockImplementation((url: string, config?: { responseType?: string }) => {
        if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: access } });
        if (url.includes('/candidats/') && url.endsWith('/photo') && config?.responseType === 'blob') {
            return Promise.resolve({ data: new Blob(['jpeg'], { type: 'image/jpeg' }) });
        }
        return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
    });
}

async function renderView() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<MemoryRouter initialEntries={['/entreprise/candidats/bach-rh']}><QueryClientProvider client={client}>
        <Routes><Route path="/entreprise/candidats/:slug" element={<ProgramView page={page} />} /></Routes>
    </QueryClientProvider></MemoryRouter>);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
}

describe('Photo des cartes candidats (corrections du 22/12)', () => {
    beforeEach(() => {
        api.get.mockReset();
        vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:photo'), revokeObjectURL: vi.fn() }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('sans offre proposée : photo floutée, avec l’explication au survol', async () => {
        serve({ ...base, photosVisible: false });
        await renderView();
        const avatar = await screen.findByTestId('candidate-avatar');
        expect(avatar.dataset.sharp).toBe('false');
        expect(avatar.getAttribute('title')).toMatch(/première offre/);
        expect(screen.getByTestId('candidate-photo').className).toContain('blur');
    });

    it('après une offre : photo nette, sans flou', async () => {
        serve({ ...base, photosVisible: true });
        await renderView();
        expect((await screen.findByTestId('candidate-avatar')).dataset.sharp).toBe('true');
        expect(screen.getByTestId('candidate-photo').className).not.toContain('blur');
    });

    it('étudiant sans photo sur son CV : aucune requête, aucune pastille de photo', async () => {
        serve({ ...base, photosVisible: true });
        await renderView();
        expect(await screen.findAllByTestId('candidate-avatar')).toHaveLength(1);
        const photoCalls = api.get.mock.calls.filter(([url]) => String(url).endsWith('/photo'));
        expect(photoCalls.map(([url]) => url)).toEqual(['/public/entreprise/formations/bach-rh/candidats/s1/photo']);
    });

    it('photo introuvable (erreur) : rien ne s’affiche, la carte reste', async () => {
        api.get.mockImplementation((url: string) => {
            if (url.startsWith('/public/entreprise/acces/moi')) return Promise.resolve({ data: { data: base } });
            return Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }));
        });
        await renderView();
        expect(screen.queryByTestId('candidate-avatar')).toBeNull();
        expect(screen.getAllByTestId('candidate-card')).toHaveLength(2);
    });
});
