/**
 * Lot 14 : profil étudiant, « Mon portfolio » (lien facultatif). « https:// » complété, lien invalide refusé avant l'envoi,
 * lien effacé en vidant le champ ; mention des entreprises seulement quand la CVthèque est ouverte.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PortfolioCard from './PortfolioCard';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

beforeEach(() => {
    api.get.mockReset();
    api.put.mockReset();
    api.get.mockResolvedValue({ data: { data: { url: null } } });
    api.put.mockImplementation((_url: string, body: { url: string }) => Promise.resolve({ data: { data: { url: body.url || null } } }));
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

function renderCard(companySpaceEnabled = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}><PortfolioCard companySpaceEnabled={companySpaceEnabled} /></QueryClientProvider>);
}

const input = () => screen.getByLabelText(/Lien vers ton portfolio/) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement;

describe('Profil étudiant : mon portfolio', () => {
    it('champ vide et facultatif ; « Enregistrer » grisé tant que rien ne change ; pas de mention des entreprises si la CVthèque est fermée', async () => {
        renderCard(false);
        await flush();
        expect(screen.getByText('Mon portfolio')).toBeTruthy();
        expect(input().value).toBe('');
        expect(save().disabled).toBe(true);
        expect(screen.getByText('Ton conseiller et l’équipe ITIC voient ce lien.')).toBeTruthy();
        expect(screen.queryByText(/entreprises partenaires/)).toBeNull();
    });

    it('CVthèque ouverte : les entreprises partenaires sont mentionnées', async () => {
        renderCard(true);
        await flush();
        expect(screen.getByText(/les entreprises partenaires voient ce lien/)).toBeTruthy();
    });

    it('adresse sans https : complétée avant l’envoi, puis bouton « Ouvrir »', async () => {
        renderCard();
        await flush();
        fireEvent.change(input(), { target: { value: '  behance.net/nina ' } });
        fireEvent.click(save());
        await flush();
        expect(api.put).toHaveBeenCalledWith('/me/portfolio', { url: 'https://behance.net/nina' });
        const open = screen.getByRole('link', { name: /Ouvrir/ }) as HTMLAnchorElement;
        expect(open.href).toBe('https://behance.net/nina');
        expect(open.target).toBe('_blank');
        expect(open.rel).toContain('noopener');
    });

    it('lien invalide : message sous le champ, rien n’est envoyé', async () => {
        renderCard();
        await flush();
        fireEvent.change(input(), { target: { value: 'javascript:alert(1)' } });
        fireEvent.click(save());
        await flush();
        expect(api.put).not.toHaveBeenCalled();
        expect(screen.getByRole('alert').textContent).toMatch(/n’est pas valide/);
        expect(input().getAttribute('aria-invalid')).toBe('true');
    });

    it('vider le champ retire le lien', async () => {
        api.get.mockResolvedValue({ data: { data: { url: 'https://nina.design' } } });
        renderCard();
        await flush();
        expect(input().value).toBe('https://nina.design');
        fireEvent.change(input(), { target: { value: '' } });
        fireEvent.click(save());
        await flush();
        expect(api.put).toHaveBeenCalledWith('/me/portfolio', { url: '' });
        expect(screen.queryByRole('link', { name: /Ouvrir/ })).toBeNull();
    });
});
