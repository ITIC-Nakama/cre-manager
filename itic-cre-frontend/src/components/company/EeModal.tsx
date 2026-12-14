import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModalLayer } from '../../hooks/useModalLayer';

/**
 * Lot 15.5 : coquille commune des fenêtres de l'Espace entreprise. Feuille qui monte du bas sur téléphone,
 * fenêtre centrée sur ordinateur ; entrée douce (courbe commune), fond assombri et flouté ; Échap et un clic à
 * côté ferment (sans perte de saisie : c'est à l'appelant de confirmer si besoin).
 */
export default function EeModal({ onClose, label, children, size = 'md', testId }: {
    onClose: () => void;
    label: string;
    children: React.ReactNode;
    size?: 'sm' | 'md' | 'lg';
    testId?: string;
}) {
    // covered = une autre modale (récapitulatif, confirmation…) est ouverte par-dessus : Échap ne doit alors
    // fermer QUE celle du dessus, jamais ce formulaire (sinon toute la saisie disparaît d'un coup).
    const covered = useModalLayer();
    useEffect(() => {
        if (covered) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, covered]);

    // Focus : la fenêtre prend le focus à l'ouverture (annonce par les lecteurs d'écran, Tab part du bon
    // endroit) et le rend à l'élément qui l'avait au moment de la fermeture.
    const panelRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        panelRef.current?.focus({ preventScroll: true });
        return () => before?.focus({ preventScroll: true });
    }, []);

    const width = size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';
    return (
        <div className="ee fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
            role="dialog" aria-modal="true" aria-label={label} data-testid={testId}>
            <motion.button type="button" aria-label="Fermer" tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[2px]"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} />
            <motion.div
                ref={panelRef} tabIndex={-1}
                initial={{ opacity: 0, y: 26, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className={`relative w-full ${width} max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[1.75rem]
                    bg-white text-[#1d1d1f] shadow-2xl outline-none sm:rounded-[1.75rem]`}>
                {children}
            </motion.div>
        </div>
    );
}

/** En-tête commun : titre, sous-titre et bouton de fermeture. */
export function EeModalHeader({ title, subtitle, onClose }: { title: string; subtitle?: React.ReactNode; onClose: () => void }) {
    const { t } = useTranslation();
    return (
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-black/5 bg-white/85 px-6 py-5 backdrop-blur-xl">
            <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight">{title}</h2>
                {subtitle && <p className="mt-0.5 text-sm text-[#6e6e73]">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')}
                className="ee-btn ee-btn-quiet -mr-2 h-9 w-9 shrink-0 !p-0">
                <X className="h-4.5 w-4.5" />
            </button>
        </div>
    );
}

/**
 * Fenêtre de confirmation élégante pour les actions importantes (envoi d'une demande, « Oublier sur cet
 * appareil »…) : titre court, phrase d'explication, deux boutons pilule.
 */
export function EeConfirm({ title, text, confirmLabel, cancelLabel = 'Annuler', danger = false, busy = false,
    onConfirm, onCancel, children, testId }: {
    title: string;
    text?: string;
    confirmLabel: string;
    cancelLabel?: string;
    danger?: boolean;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    /** Contenu riche (récapitulatif) entre le texte et les boutons. */
    children?: React.ReactNode;
    testId?: string;
}) {
    return (
        <EeModal onClose={onCancel} label={title} size={children ? 'md' : 'sm'} testId={testId}>
            <div className="px-6 py-6 sm:px-7">
                <h2 className="text-xl font-bold tracking-tight">{title}</h2>
                {text && <p className="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">{text}</p>}
                {children}
                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button type="button" onClick={onCancel} className="ee-btn ee-btn-quiet !text-[15px]">
                        {cancelLabel}
                    </button>
                    <button type="button" onClick={onConfirm} disabled={busy} data-testid={testId ? `${testId}-ok` : undefined}
                        className={`ee-btn !text-[15px] text-white disabled:opacity-60 ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'ee-btn-primary'}`}>
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </EeModal>
    );
}
