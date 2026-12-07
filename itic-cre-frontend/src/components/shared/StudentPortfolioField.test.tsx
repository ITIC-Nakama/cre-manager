/**
 * Lot 14 : fiche étudiant (équipe), lien du portfolio. Bug de la recette du 07/12 : le champ (type url) laissait le
 * navigateur refuser « nom-domaine.fr » sans https ; le formulaire ne fait plus de contrôle natif, la règle commune s'applique.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import StudentPortfolioField from './StudentPortfolioField';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

beforeEach(() => {
    api.put.mockReset();
    api.put.mockImplementation((_url: string, body: { url: string }) => Promise.resolve({ data: { data: { url: body.url || null } } }));
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

describe('Fiche étudiant : lien du portfolio (équipe)', () => {
    it('sans lien : « Pas de portfolio » ; adresse sans https acceptée, complétée et ouvrable', async () => {
        render(<StudentPortfolioField studentId="s1" portfolioUrl={null} />);
        expect(screen.getByText('Pas de portfolio')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Modifier le lien du portfolio' }));
        const input = screen.getByLabelText('Lien du portfolio') as HTMLInputElement;
        expect(input.form?.noValidate).toBe(true);
        fireEvent.change(input, { target: { value: 'omar-diallo-rh.fr' } });
        fireEvent.submit(input.form!);
        await flush();
        expect(api.put).toHaveBeenCalledWith('/dashboard/students/s1/portfolio', { url: 'https://omar-diallo-rh.fr' });
        const link = screen.getByRole('link', { name: /omar-diallo-rh\.fr/ }) as HTMLAnchorElement;
        expect(link.href).toBe('https://omar-diallo-rh.fr/');
        expect(link.target).toBe('_blank');
    });

    it('lien invalide : rien n’est envoyé ; compte anonymisé : lecture seule', async () => {
        const { unmount } = render(<StudentPortfolioField studentId="s1" portfolioUrl={null} />);
        fireEvent.click(screen.getByRole('button', { name: 'Modifier le lien du portfolio' }));
        const input = screen.getByLabelText('Lien du portfolio') as HTMLInputElement;
        fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
        fireEvent.submit(input.form!);
        await flush();
        expect(api.put).not.toHaveBeenCalled();
        unmount();
        render(<StudentPortfolioField studentId="s1" portfolioUrl="https://nina.design" readOnly />);
        expect(screen.queryByRole('button', { name: 'Modifier le lien du portfolio' })).toBeNull();
    });

    it('serveur indisponible (503, sans message) : « n’a pas pu être enregistré », jamais « non valide »', async () => {
        const spy = vi.spyOn(toast, 'error');
        api.put.mockRejectedValue({ response: { status: 503, data: '' } });
        render(<StudentPortfolioField studentId="s1" portfolioUrl={null} />);
        fireEvent.click(screen.getByRole('button', { name: 'Modifier le lien du portfolio' }));
        const input = screen.getByLabelText('Lien du portfolio') as HTMLInputElement;
        fireEvent.change(input, { target: { value: 'omar-diallo-rh.fr' } });
        fireEvent.submit(input.form!);
        await flush();
        expect(spy).toHaveBeenCalledWith('Le lien n’a pas pu être enregistré. Réessayez dans un instant.');
        spy.mockRestore();
    });
});
