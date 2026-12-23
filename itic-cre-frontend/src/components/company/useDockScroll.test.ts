/** Menu en verre : le texte suit le fond (clair, sombre, photo). */
import { afterEach, describe, expect, it } from 'vitest';
import { luminance, toneAt } from './useDockScroll';

const original = document.elementsFromPoint;
afterEach(() => { document.elementsFromPoint = original; document.body.innerHTML = ''; });

function under(html: string) {
    document.body.innerHTML = `<nav id="dock"><a id="item"></a></nav>${html}`;
    document.elementsFromPoint = () => [document.getElementById('item')!, document.getElementById('x')!];
    return toneAt(0, 0, document.getElementById('dock')!);
}

describe('toneAt', () => {
    it('lit aussi les couleurs de Tailwind v4 (oklch)', () => {
        expect(luminance('oklch(0.984 0.003 247.858)')).toBeCloseTo(0.984);
        expect(luminance('oklch(0.2 0.04 260)')).toBeCloseTo(0.2);
        expect(luminance('rgb(255, 255, 255)')).toBeCloseTo(1);
        expect(luminance('rgba(255, 255, 255, 0.1)')).toBeNull();
    });

    it('ignore le menu et lit le fond de la page', () => {
        expect(under('<div style="background-color: rgb(255,255,255)"><p id="x"></p></div>')).toBe('light');
        expect(under('<div style="background-color: rgb(11,27,58)"><p id="x"></p></div>')).toBe('dark');
        expect(under('<div class="ee-navy"><p id="x" style="background-color: rgba(255,255,255,0.1)"></p></div>')).toBe('dark');
    });

    it('une photo donne un verre plus dense, sauf dans une section sombre', () => {
        expect(under('<div><img id="x" alt=""></div>')).toBe('mixed');
        document.body.innerHTML = '<nav id="dock"></nav><img id="photo" alt=""><div id="voile"></div>';
        document.elementsFromPoint = () => ['voile', 'photo'].map((id) => document.getElementById(id)!);
        expect(toneAt(0, 0, document.getElementById('dock')!)).toBe('mixed');
        expect(under('<div class="ee-navy"><img id="x" alt=""></div>')).toBe('dark');
    });
});
