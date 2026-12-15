/** Retour de Jules (14/12) : une nouvelle page s'ouvre en haut ; « Retour » et les ancres gardent leur position. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { useScrollTopOnNavigate } from './useScrollTopOnNavigate';

function Probe() {
    useScrollTopOnNavigate();
    const navigate = useNavigate();
    return (
        <>
            <button type="button" onClick={() => navigate('/entreprise/deposer-une-offre')}>page</button>
            <button type="button" onClick={() => navigate('/entreprise/candidats#contact')}>ancre</button>
            <button type="button" onClick={() => navigate(-1)}>retour</button>
        </>
    );
}

describe('useScrollTopOnNavigate', () => {
    afterEach(() => vi.restoreAllMocks());

    it('remonte en haut quand on ouvre une autre page', () => {
        const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        render(<MemoryRouter initialEntries={['/entreprise']}><Probe /></MemoryRouter>);
        spy.mockClear();
        fireEvent.click(screen.getByText('page'));
        expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    });

    it('remet aussi le body en haut quand c\'est lui qui défile (bug du 15/12)', () => {
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        render(<MemoryRouter initialEntries={['/entreprise']}><Probe /></MemoryRouter>);
        document.body.scrollTop = 1800;
        fireEvent.click(screen.getByText('page'));
        expect(document.body.scrollTop).toBe(0);
    });

    it('le navigateur ne remet pas l\'ancienne position au « Retour » pendant la visite', () => {
        window.history.scrollRestoration = 'auto';
        const { unmount } = render(<MemoryRouter initialEntries={['/entreprise']}><Probe /></MemoryRouter>);
        expect(window.history.scrollRestoration).toBe('manual');
        unmount();
        expect(window.history.scrollRestoration).toBe('auto');
    });

    it('ne bouge pas pour une ancre', () => {
        const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        render(<MemoryRouter initialEntries={['/entreprise']}><Probe /></MemoryRouter>);
        spy.mockClear();
        fireEvent.click(screen.getByText('ancre'));
        expect(spy).not.toHaveBeenCalled();
    });

    it('remonte aussi en haut avec le bouton Retour (demande du 15/12)', () => {
        const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        render(<MemoryRouter initialEntries={['/entreprise', '/entreprise/candidats']} initialIndex={1}><Probe /></MemoryRouter>);
        spy.mockClear();
        fireEvent.click(screen.getByText('retour'));
        expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    });
});
