import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** mixed : fond moitié clair, moitié sombre, ou photo — le verre se fait plus dense pour garder le texte lisible. */
export type DockTone = 'light' | 'dark' | 'mixed';

/** Fonds sombres reconnus directement (photo, vidéo ou dégradé : la couleur calculée ne dit rien). */
const DARK = '.ee-navy, .ee-night, .ee-band, .ee-stars-night, .ee-btn-primary';

/** Clarté de 0 à 1, null si transparent. Le navigateur rend rgb() ou, pour les couleurs de Tailwind v4, oklch(). */
export function luminance(color: string): number | null {
    const [r, g, b, a = 1] = (color.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
    if (b === undefined || a < 0.5) return null;
    if (/^okl/.test(color)) return r;
    if (/^lab|^lch/.test(color)) return r / 100;
    const max = color.startsWith('rgb') ? 255 : 1;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / max;
}

/** Clair ou sombre sous ce point de la page (le menu lui-même est ignoré). */
export function toneAt(x: number, y: number, dock: Element): DockTone {
    const stack = (document.elementsFromPoint?.(x, y) ?? []).filter((el) => !dock.contains(el));
    // Tout ce qui est empilé sous le point (un voile transparent peut cacher une photo), puis les parents.
    for (let el = stack[0]?.parentElement; el; el = el.parentElement) if (!stack.includes(el)) stack.push(el);
    for (const el of stack) {
        if (el.matches('img, video')) return el.closest(DARK) ? 'dark' : 'mixed';
        if (el.matches(DARK)) return 'dark';
        const light = luminance(getComputedStyle(el).backgroundColor);
        if (light !== null) return light < 0.45 ? 'dark' : 'light';
    }
    return 'light';
}

/**
 * Comportement du menu en verre au défilement : plus petit quand on descend, à sa taille dès qu'on remonte ; tone :
 * fond clair, sombre ou mêlé derrière lui (cinq points sur sa largeur), pour garder un texte lisible.
 */
export function useDockScroll(ref: RefObject<HTMLElement | null>) {
    const [compact, setCompact] = useState(false);
    const [tone, setTone] = useState<DockTone>('dark');

    const refresh = useCallback(() => {
        const dock = ref.current;
        if (!dock) return;
        const box = dock.getBoundingClientRect();
        const y = Math.min(box.top + box.height / 2, window.innerHeight - 1);
        const found = new Set([0.04, 0.27, 0.5, 0.73, 0.96].map((k) => toneAt(box.left + box.width * k, y, dock)));
        setTone(found.size === 1 ? [...found][0] : 'mixed');
    }, [ref]);

    useEffect(() => {
        let last = window.scrollY;
        let frame = 0;
        const onScroll = () => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const y = window.scrollY;
                if (Math.abs(y - last) > 6) {
                    setCompact(y > last && y > 80);
                    last = y;
                }
                refresh();
            });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        // Contenu arrivé après coup : le fond change sans que l'on défile.
        const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onScroll);
        grown?.observe(document.body);
        return () => {
            grown?.disconnect();
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, [refresh]);

    return { compact, tone, refresh };
}
