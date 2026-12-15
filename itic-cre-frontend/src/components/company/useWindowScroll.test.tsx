/** Bug du 15/12 : dans l'Espace entreprise, c'est la fenêtre qui défile, pas le body. */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { useWindowScroll } from './useWindowScroll';

function Probe() {
    useWindowScroll();
    return null;
}

describe('useWindowScroll', () => {
    it('rend le défilement à la fenêtre pendant la visite, puis rend les styles d\'origine', () => {
        document.documentElement.style.height = '100%';
        document.body.style.height = '100%';
        const { unmount } = render(<Probe />);
        for (const el of [document.documentElement, document.body]) {
            expect(el.style.height).toBe('auto');
            expect(el.style.overflowX).toBe('clip');
        }
        unmount();
        for (const el of [document.documentElement, document.body]) {
            expect(el.style.height).toBe('100%');
            expect(el.style.overflowX).toBe('');
        }
        document.documentElement.style.height = '';
        document.body.style.height = '';
    });
});
