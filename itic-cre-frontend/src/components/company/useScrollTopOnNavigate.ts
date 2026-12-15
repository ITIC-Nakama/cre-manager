import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Retour de Jules (14/12) : chaque page de l'Espace entreprise s'ouvre en haut, pas à la hauteur où l'on
 * était sur la page précédente. Seul un lien vers une ancre (#contact) garde son saut. Depuis le 15/12
 * (demande de Samuel), le bouton « Retour » du navigateur rouvre lui aussi la page en haut.
 *
 * Correctif du 15/12 : sur le CRE, html et body ont height: 100 % et overflow-x: hidden, ce qui fait du body
 * le vrai conteneur de défilement : window.scrollTo ne bougeait rien et la page gardait la position de la
 * précédente. L'Espace entreprise rend désormais le défilement à la fenêtre (useWindowScroll) ;
 * on remet quand même le body à zéro, au cas où.
 */
export function useScrollTopOnNavigate() {
    const { pathname, hash } = useLocation();
    // Sans cela, le navigateur remet lui-même l'ancienne position après « Retour », juste après notre remontée.
    useEffect(() => {
        if (!('scrollRestoration' in window.history)) return;
        const before = window.history.scrollRestoration;
        window.history.scrollRestoration = 'manual';
        return () => {
            window.history.scrollRestoration = before;
        };
    }, []);
    useEffect(() => {
        if (hash) return;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        document.body.scrollTop = 0;
    }, [pathname, hash]);
}
