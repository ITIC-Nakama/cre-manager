import { CircleAlert } from 'lucide-react';

/**
 * Corrections du 12/12 (A.1) : affichage des erreurs par champ. La logique (vérifications, focus sur le
 * premier champ fautif, erreurs serveur reliées au bon champ) est dans fieldChecks.ts.
 */

/** Message sous un champ fautif. `id` doit valoir `errorId(<id du champ>)` (voir fieldChecks.ts). */
export function FieldError({ id, message }: { id: string; message?: string | null }) {
    if (!message) return null;
    return (
        <p id={id} className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-rose-600">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {message}
        </p>
    );
}

/** Résumé en tête d'étape : « 2 champs à corriger ». Annoncé aux lecteurs d'écran. */
export function ErrorSummary({ count }: { count: number }) {
    if (count === 0) return null;
    return (
        <p role="alert" data-testid="error-summary"
            className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {count === 1 ? '1 champ à corriger' : `${count} champs à corriger`}
        </p>
    );
}
