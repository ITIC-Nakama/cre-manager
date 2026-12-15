/** Lot 15.6 : l'écran de chargement ne joue qu'une fois par session, et jamais avec le mouvement réduit. */

export const INTRO_SEEN_KEY = 'ee-intro-vue';

export function introWanted(): boolean {
    try {
        if (sessionStorage.getItem(INTRO_SEEN_KEY)) return false;
    } catch {
        return false;
    }
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return false;
    }
    return true;
}
