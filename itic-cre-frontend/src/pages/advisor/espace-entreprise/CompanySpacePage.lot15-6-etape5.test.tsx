/**
 * Lot 15.6, étape 5 : le bouton « Ouvrir l'Espace entreprise » du back-office doit emporter la clé
 * du lien privé quand l'accès par lien privé est activé — sinon l'équipe tombe sur « Page non
 * disponible » en voulant vérifier la vitrine.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanySpacePage from './CompanySpacePage';
import { useUserStore } from '../../../store/UserStore';
import { Role } from '../../../types/models/Auth';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

let privateAccess = false;

function mockApi() {
    api.get.mockImplementation((url: string) => Promise.resolve({ data: { data:
        url === '/public/config' ? { companySpaceEnabled: true }
            : url.includes('new-count') ? { count: 0, offersToValidate: 0, accessToApprove: 0 }
                : url === '/company-space/settings' ? { privateAccess, accessKey: 'cle-secrete', homeTitle: '', homeIntro: '', contactTitle: '', contactText: '', address: '', phone: '', notifyEmail: '' }
                    : url.includes('/company-space/pro') ? [] : 0 } }));
}

function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}><MemoryRouter><CompanySpacePage /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
    vi.clearAllMocks();
    if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};
    useUserStore.setState({ user: { id: 'u1', firstName: 'Test', lastName: 'Staff', email: 'staff@example.test', role: Role.ADVISOR, mustChangePassword: false } as never });
    mockApi();
});

describe('bouton « Ouvrir l’Espace entreprise »', () => {
    it('accès par lien privé activé : le lien emporte la clé (?cle=…)', async () => {
        privateAccess = true;
        mount();
        const link = await screen.findByRole('link', { name: /Ouvrir l’Espace entreprise/ });
        expect(link.getAttribute('href')).toBe('/entreprise?cle=cle-secrete');
    });

    it('accès public : le lien reste /entreprise, sans clé', async () => {
        privateAccess = false;
        mount();
        const link = await screen.findByRole('link', { name: /Ouvrir l’Espace entreprise/ });
        expect(link.getAttribute('href')).toBe('/entreprise');
    });
});
