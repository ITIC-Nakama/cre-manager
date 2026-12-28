/** « Ta carte vue par les entreprises » sur le tableau de bord : compétences clés et photo. Données fictives. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyCardPanel from './CompanyCardPanel';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const base = { visible: true, keySkills: ['React', 'Java'], photoVisible: false, hasPhoto: true, photoAsked: true };
async function mount(pref: Record<string, unknown>) {
    api.get.mockResolvedValue({ data: { data: pref } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompanyCardPanel /></QueryClientProvider>);
    await settle();
}

beforeEach(() => vi.clearAllMocks());

describe('CompanyCardPanel', () => {
    it('montre les 3 compétences clés, déjà remplies, sur le tableau de bord', async () => {
        await mount(base);
        expect(screen.getByTestId('company-card-panel')).toBeTruthy();
        expect((screen.getByLabelText('Compétence 1') as HTMLInputElement).value).toBe('React');
        expect((screen.getByLabelText('Compétence 2') as HTMLInputElement).value).toBe('Java');
        expect((screen.getByLabelText('Compétence 3') as HTMLInputElement).value).toBe('');
    });

    it('la photo reste éteinte par défaut et s’active en un clic', async () => {
        await mount(base);
        const toggle = screen.getByRole('switch') as HTMLInputElement;
        expect(toggle.checked).toBe(false);
        api.put.mockResolvedValue({ data: { data: { ...base, photoVisible: true } } });
        fireEvent.click(toggle);
        await settle();
        expect(api.put).toHaveBeenCalledWith('/me/company-space', { photoVisible: true });
        expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(true);
    });

    it('ne double pas la question « Montrer ta photo ? » tant qu’elle est posée au-dessus', async () => {
        await mount({ ...base, photoAsked: false });
        expect(screen.getByTestId('key-skills')).toBeTruthy();
        expect(screen.queryByTestId('company-photo')).toBeNull();
    });

    it.each([
        ['absent de l’Espace entreprise', { visible: false }],
    ])('ne montre rien : %s', async (_, change) => {
        await mount({ ...base, ...change });
        expect(screen.queryByTestId('company-card-panel')).toBeNull();
    });
});
