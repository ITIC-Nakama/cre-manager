import { useState } from 'react';

/**
 * Corrections du 12/12 (A.1) : messages d'erreur par champ, partout dans l'Espace entreprise.
 *
 * Règles : le bouton d'envoi reste cliquable (plus de bouton grisé muet) ; au clic et à la sortie de chaque champ,
 * un message clair s'affiche sous chaque champ fautif ; le premier champ fautif reçoit le focus et défile à
 * l'écran ; un résumé (« 2 champs à corriger ») s'affiche en tête ; `aria-invalid` et `aria-describedby` relient
 * chaque message à son champ, et le résumé est annoncé aux lecteurs d'écran (role="alert").
 * Les composants d'affichage (message sous le champ, résumé) sont dans formErrors.tsx.
 */

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

/** Identifiant du message d'erreur d'un champ (pour `aria-describedby`). */
export const errorId = (fieldId: string) => `${fieldId}-erreur`;

/**
 * Fait défiler l'écran jusqu'au champ et lui donne le focus (A.1). Si le champ n'est pas encore monté
 * (changement d'étape animé), réessaie à chaque image pendant un instant.
 */
export function focusField(fieldId: string, deadlineMs = 1200) {
    const start = Date.now();
    const tryFocus = () => {
        const element = document.getElementById(fieldId);
        if (!element) {
            if (Date.now() - start < deadlineMs) requestAnimationFrame(tryFocus);
            return;
        }
        const reduced = typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        element.focus({ preventScroll: true });
    };
    tryFocus();
}

export function useFieldErrors<K extends string>() {
    const [errors, setErrors] = useState<FieldErrors<K>>({});
    /** Nombre de champs fautifs au dernier clic sur le bouton (0 : pas de résumé affiché). */
    const [summaryCount, setSummaryCount] = useState(0);

    /** À la sortie d'un champ : vérifie ce champ seulement (message null = champ correct). */
    const touch = (field: K, message: string | null) => {
        setErrors((previous) => {
            const next = { ...previous };
            if (message) next[field] = message;
            else delete next[field];
            return next;
        });
    };

    /**
     * Au clic sur le bouton : affiche toutes les erreurs, focalise et fait défiler le premier champ fautif
     * (dans l'ordre du formulaire). Rend vrai si tout est bon.
     */
    const submitCheck = (all: FieldErrors<K>, order: readonly K[], idOf: (field: K) => string): boolean => {
        const faulty = order.filter((field) => all[field]);
        setErrors(all);
        setSummaryCount(faulty.length);
        if (faulty.length === 0) return true;
        focusField(idOf(faulty[0]));
        return false;
    };

    const reset = () => {
        setErrors({});
        setSummaryCount(0);
    };

    return { errors, summaryCount, touch, submitCheck, reset };
}

// ─── Vérifications partagées par les formulaires de l'Espace entreprise ────────────

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const checkCompany = (value: string) =>
    value.trim().length >= 2 ? null : 'Indiquez le nom de votre entreprise';

export const checkContactName = (value: string) =>
    value.trim() ? null : 'Indiquez votre nom et prénom';

export const checkEmail = (value: string) =>
    EMAIL.test(value.trim()) ? null : 'Adresse e-mail incomplète (exemple : prenom.nom@entreprise.fr)';

/** SIRET facultatif : vide accepté ; sinon exactement 14 chiffres, avec le compte de ce qui manque. */
export function checkSiret(value: string): string | null {
    const digits = value.replace(/\s/g, '');
    if (digits === '') return null;
    if (/^\d{14}$/.test(digits)) return null;
    if (/\D/.test(digits)) return 'Le SIRET ne contient que des chiffres (14 au total)';
    const difference = 14 - digits.length;
    return difference > 0
        ? `Le SIRET compte 14 chiffres : il en manque ${difference}`
        : `Le SIRET compte 14 chiffres : il y en a ${-difference} de trop`;
}

/** Téléphone facultatif : vide accepté ; sinon au moins 6 chiffres. */
export const checkPhone = (value: string) =>
    value.trim() === '' || value.replace(/\D/g, '').length >= 6 ? null : 'Ce numéro de téléphone semble incomplet';

export const checkTerms = (accepted: boolean) =>
    accepted ? null : 'Cochez cette case pour continuer';

/** Date du jour (AAAA-MM-JJ, heure locale). */
export function todayIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function checkStartDate(value: string): string | null {
    if (!value) return 'Indiquez la date de démarrage';
    if (value < todayIso()) return 'La date de démarrage ne peut pas être passée';
    return null;
}

/**
 * Erreur du serveur reliée au bon champ quand c'est possible, sinon message clair : plus jamais d'échec
 * silencieux. Rend `{ field, message }` (field absent : message général).
 */
export function serverError(err: unknown, fallback: string): { field?: string; message: string } {
    const response = (err as { response?: { status?: number; data?: { messageKey?: string; message?: string } } })?.response;
    const key = response?.data?.messageKey;
    switch (key) {
        case 'company-space-terms-required':
            return { field: 'terms', message: 'Cochez cette case pour continuer' };
        case 'company-space-siret-invalid':
            return { field: 'siret', message: 'Le SIRET compte 14 chiffres : vérifiez-le ou laissez le champ vide' };
        case 'too-many-requests':
            return { message: 'Trop de demandes pour le moment. Patientez un peu, puis réessayez — ou appelez le Pôle Entreprises.' };
        case 'company-space-access-invalid':
            return { message: 'Une information est manquante ou mal écrite : vérifiez les champs puis réessayez.' };
        case 'company-space-request-invalid':
            return { message: 'Une information est manquante ou mal écrite : vérifiez les champs puis réessayez.' };
        case 'company-space-offer-invalid':
            return { message: 'Vérifiez le poste : intitulé, formation, date de démarrage (à venir) et lieu sont nécessaires.' };
        case 'company-space-offer-cap':
            return { message: 'Vous avez déjà envoyé plusieurs offres aujourd’hui : réessayez demain, ou contactez le Pôle Entreprises.' };
        case 'company-space-offer-decided':
            return { message: 'L’équipe a déjà relu cette offre : elle ne peut plus être modifiée ici. Dupliquez-la pour en déposer une nouvelle, ou contactez le Pôle Entreprises.' };
        default:
            break;
    }
    if (response?.status === 404) {
        return { message: 'Ce lien privé n’est plus valable. Contactez le Pôle Entreprises d’ITIC Paris.' };
    }
    if (response?.status === 429) {
        return { message: 'Trop de demandes pour le moment. Patientez un peu, puis réessayez — ou appelez le Pôle Entreprises.' };
    }
    const message = response?.data?.message;
    return { message: typeof message === 'string' && message ? message : fallback };
}
