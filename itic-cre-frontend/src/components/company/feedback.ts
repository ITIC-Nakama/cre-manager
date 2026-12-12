import { toast } from 'sonner';

/**
 * Lot 15.5 : un module unique pour tous les retours de l'Espace entreprise — vibration (téléphones Android,
 * `navigator.vibrate`) et notification visuelle (sonner, style iOS : glisse depuis le bas, empilable, refermable).
 *
 * Les vibrations sont toujours courtes, et coupées si l'utilisateur réduit les animations
 * (`prefers-reduced-motion`). iOS ne propose pas `navigator.vibrate` : l'appel est alors sans effet.
 */

const reducedMotion = () =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function vibrate(pattern: number | number[]) {
    try {
        if (!reducedMotion()) navigator.vibrate?.(pattern);
    } catch {
        // navigateur sans vibration : rien
    }
}

/** Petit retour tactile : choix d'une formation, passage à l'étape suivante. */
export function tapFeedback() {
    vibrate(10);
}

/** Envoi réussi : double impulsion brève + notification. */
export function successFeedback(message: string, description?: string) {
    vibrate([12, 60, 12]);
    toast.success(message, { description });
}

/** Erreur : impulsion un peu plus longue + notification. Sans message : vibration seule (les erreurs sont déjà sous les champs). */
export function errorFeedback(message?: string, description?: string) {
    vibrate([45]);
    if (message) toast.error(message, { description });
}

/** Information sans succès ni erreur (« Accès ouvert », « Demande envoyée »…). */
export function infoFeedback(message: string, description?: string) {
    vibrate(10);
    toast(message, { description });
}
