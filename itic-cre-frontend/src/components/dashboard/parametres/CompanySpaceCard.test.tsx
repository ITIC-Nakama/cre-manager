/** Réunion du 22/12 (n° 20) : l'étudiant choisit lui-même de montrer sa photo aux entreprises. Données fictives. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanySpaceCard from './CompanySpaceCard';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
async function mount(pref: Record<string, unknown>) {
    api.get.mockResolvedValue({ data: { data: pref } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompanySpaceCard /></QueryClientProvider>);
    await settle();
}

beforeEach(() => vi.clearAllMocks());

describe('« Montrer ma photo aux entreprises »', () => {
    it('enregistre le choix de l’étudiant, sans toucher au reste', async () => {
        await mount({ visible: true, keySkills: [], photoVisible: false, hasPhoto: true });
        api.put.mockResolvedValue({ data: { data: { visible: true, keySkills: [], photoVisible: true, hasPhoto: true } } });
        const toggle = within(screen.getByTestId('company-photo')).getByRole('switch') as HTMLInputElement;
        expect(toggle.checked).toBe(false);
        fireEvent.click(toggle);
        await settle();
        expect(api.put).toHaveBeenCalledWith('/me/company-space', { photoVisible: true });
        expect((within(screen.getByTestId('company-photo')).getByRole('switch') as HTMLInputElement).checked).toBe(true);
    });

    it('sans photo : le dit, et explique où l’ajouter', async () => {
        await mount({ visible: true, keySkills: [], photoVisible: false, hasPhoto: false });
        expect(screen.getByTestId('company-photo').textContent).toContain('Tu n’as pas encore de photo');
    });
});
