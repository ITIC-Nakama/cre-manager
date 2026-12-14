import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import logoWhite from '../../assets/itic-paris-logo-white.svg';
import { tapFeedback } from './feedback';
import { EASE } from './motion';

export interface EeMenuItem {
    to: string;
    label: string;
    /** Entrée mise en avant (« Déposer une offre ») : rendue en bouton pilule. */
    strong?: boolean;
}

/**
 * Menu plein écran du rail (lot 15.6, façon Monument) : fond marine à zigzag, liens en capitales condensées
 * géantes. Piège de focus (Tab reste dedans), Échap ferme, le focus revient au bouton du rail à la fermeture.
 */
export default function EeMenu({ items, onClose, footer }: {
    items: EeMenuItem[];
    onClose: () => void;
    /** Zone libre en bas (langue, accès en cours…). */
    footer?: React.ReactNode;
}) {
    const { t } = useTranslation();
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const panel = panelRef.current;
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        panel?.querySelector<HTMLElement>('a, button')?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
                return;
            }
            if (e.key !== 'Tab' || !panel) return;
            const focusables = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            before?.focus({ preventScroll: true });
        };
    }, [onClose]);

    return (
        <motion.div ref={panelRef} className="ee-navy ee-zigzag fixed inset-0 z-[80] overflow-y-auto"
            role="dialog" aria-modal="true" aria-label={t('company.nav.label', 'Espace entreprise')} data-testid="ee-menu"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }}>
            <div className="flex items-center justify-between px-5 py-4 sm:px-8">
                <img src={logoWhite} alt="ITIC Paris" className="h-7 w-auto" />
                <button type="button" onClick={onClose} data-testid="ee-menu-close"
                    aria-label={t('company.request.close', 'Fermer')}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>
            <nav className="mx-auto flex min-h-[70vh] w-full max-w-5xl flex-col justify-center gap-1 px-6 py-10 sm:px-10"
                aria-label={t('company.nav.label', 'Espace entreprise')}>
                {items.map((item, i) => (
                    <motion.div key={item.to} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, ease: EASE, delay: 0.05 + i * 0.045 }}>
                        <Link to={item.to} viewTransition onClick={() => { tapFeedback(); onClose(); }}
                            className={item.strong
                                ? 'ee-display ee-display-md group mt-3 inline-flex items-center gap-4 text-[var(--ee-accent-soft)]'
                                : 'ee-display ee-display-md group inline-flex items-center gap-4 text-[var(--ee-sand)] hover:text-[var(--ee-accent-soft)]'}>
                            {item.label}
                            <ArrowRight className="h-[0.7em] w-[0.7em] shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                                aria-hidden="true" />
                        </Link>
                    </motion.div>
                ))}
            </nav>
            {footer && <div className="mx-auto w-full max-w-5xl px-6 pb-10 sm:px-10">{footer}</div>}
        </motion.div>
    );
}
