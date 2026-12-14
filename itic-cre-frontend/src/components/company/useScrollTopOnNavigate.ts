import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Retour de Jules (14/12) : chaque page de l'Espace entreprise s'ouvre en haut, pas à la hauteur où l'on
 * était sur la page précédente. Le bouton « Retour » du navigateur (POP) garde sa position, et un lien
 * vers une ancre (#contact) garde son saut.
 */
export function useScrollTopOnNavigate() {
    const { pathname, hash } = useLocation();
    const navigationType = useNavigationType();
    useEffect(() => {
        if (navigationType === 'POP' || hash) return;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }, [pathname, hash, navigationType]);
}
