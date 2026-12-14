/**
 * Lot 15.6 — bouton flottant « Déposer une offre » : présent en bas à droite, il disparaît pendant le
 * défilement et revient quand le défilement s'arrête ; jamais sur la page de dépôt elle-même.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EeFloatingDeposit, { FLOATING_DEPOSIT_IDLE_MS } from './EeFloatingDeposit';

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <EeFloatingDeposit />
        </MemoryRouter>,
    );
}

describe('EeFloatingDeposit', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('affiche « Déposer une offre » vers la page de dépôt', () => {
        renderAt('/entreprise');
        const link = screen.getByRole('link', { name: /Déposer une offre/ });
        expect(link.getAttribute('href')).toBe('/entreprise/deposer-une-offre');
    });

    it('se cache pendant le défilement et revient à l’arrêt', async () => {
        renderAt('/entreprise');
        act(() => { fireEvent.scroll(window); });
        await act(async () => { await vi.advanceTimersByTimeAsync(FLOATING_DEPOSIT_IDLE_MS - 50); });
        expect(screen.getByTestId('ee-floating-deposit').getAttribute('data-shown')).toBe('false');
        await act(async () => { await vi.advanceTimersByTimeAsync(100); });
        expect(screen.getByTestId('ee-floating-deposit').getAttribute('data-shown')).toBe('true');
    });

    it('n’apparaît pas sur la page de dépôt', () => {
        renderAt('/entreprise/deposer-une-offre');
        expect(screen.queryByTestId('ee-floating-deposit')).toBeNull();
    });
});

describe('EeFloatingDeposit derrière le menu', () => {
    it('ne s’affiche pas quand le menu plein écran est ouvert', () => {
        render(
            <MemoryRouter initialEntries={['/entreprise']}>
                <EeFloatingDeposit hidden />
            </MemoryRouter>,
        );
        expect(screen.queryByTestId('ee-floating-deposit')).toBeNull();
    });
});
