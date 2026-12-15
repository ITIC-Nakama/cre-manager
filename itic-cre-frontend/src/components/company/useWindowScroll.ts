import { useEffect } from 'react';

/**
 * Correctif du 15/12. Ailleurs sur le CRE, html et body ont height: 100 % (index.html) et overflow-x: hidden
 * (index.css) : le body devient alors un conteneur de défilement et la fenêtre ne défile jamais. Dans
 * l'Espace entreprise, cela faisait qu'une page s'ouvrait à la hauteur de la précédente (window.scrollTo sans
 * effet), que le bouton « Déposer une offre » ne se cachait pas au défilement et que le fond du héros perdait
 * sa parallaxe.
 *
 * Le temps de la visite, on rend le défilement à la fenêtre : hauteur automatique, et overflow-x: clip, qui
 * coupe toujours le débordement horizontal sans créer de conteneur. Les styles d'origine sont rendus au
 * départ : le reste du CRE ne change pas.
 */
export function useWindowScroll() {
    useEffect(() => {
        const targets = [document.documentElement, document.body];
        const before = targets.map((el) => ({ height: el.style.height, overflowX: el.style.overflowX }));
        const y = document.body.scrollTop;
        for (const el of targets) {
            el.style.height = 'auto';
            el.style.overflowX = 'clip';
        }
        if (y) window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
        return () => {
            targets.forEach((el, i) => {
                el.style.height = before[i].height;
                el.style.overflowX = before[i].overflowX;
            });
        };
    }, []);
}
