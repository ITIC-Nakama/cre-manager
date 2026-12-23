/** Question « Montrer ta photo aux entreprises ? » sur le tableau de bord. Données fictives. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyPhotoBanner from './CompanyPhotoBanner';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const base = { visible: true, keySkills: [], photoVisible: false, hasPhoto: true, photoAsked: false };
async function mount(pref: Record<string, unknown>) {
    api.get.mockResolvedValue({ data: { data: pref } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompanyPhotoBanner /></QueryClientProvider>);
    await settle();
}

beforeEach(() => vi.clearAllMocks());

describe('CompanyPhotoBanner', () => {
    it.each([['Oui, la montrer', true], ['Non', false]])('« %s » enregistre la réponse et retire la question', async (name, photoVisible) => {
        await mount(base);
        api.put.mockResolvedValue({ data: { data: { ...base, photoVisible, photoAsked: true } } });
        fireEvent.click(screen.getByRole('button', { name }));
        await settle();
        expect(api.put).toHaveBeenCalledWith('/me/company-space', { photoVisible });
        expect(screen.queryByTestId('company-photo-ask')).toBeNull();
    });

    it.each([
        ['sans photo', { hasPhoto: false }],
        ['déjà répondu', { photoAsked: true }],
        ['absent de l’Espace entreprise', { visible: false }],
        ['serveur sans ce champ', { photoAsked: undefined }],
    ])('ne demande rien : %s', async (_, change) => {
        await mount({ ...base, ...change });
        expect(screen.queryByTestId('company-photo-ask')).toBeNull();
    });
});
