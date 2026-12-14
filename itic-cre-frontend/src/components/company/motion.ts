/**
 * Lot 15.5 : constantes de mouvement de l'Espace entreprise (les composants sont dans motionKit.tsx).
 * Courbe douce commune, durées de 200 à 600 ms (jamais plus de 900 ms), animations en transform et opacity
 * uniquement.
 */

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Ressort léger pour les interactions (boutons, tuiles). */
export const SPRING = { type: 'spring', stiffness: 420, damping: 32 } as const;
