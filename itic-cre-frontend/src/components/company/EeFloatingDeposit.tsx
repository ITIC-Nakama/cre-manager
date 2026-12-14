import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Délai sans défilement après lequel le bouton revient (ms). */
export const FLOATING_DEPOSIT_IDLE_MS = 350;

/**
 * Lot 15.6 : bouton « Déposer une offre » toujours présent en bas à droite de l'Espace entreprise.
 * Il descend hors de l'écran dès que la page défile (il ne gêne pas la lecture) et revient avec un
 * léger rebond quand le défilement s'arrête. Masqué sur la page de dépôt elle-même.
 */
export default function EeFloatingDeposit({ hidden = false }: { hidden?: boolean }) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const [visible, setVisible] = useState(true);
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        const onScroll = () => {
            setVisible(false);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setVisible(true), FLOATING_DEPOSIT_IDLE_MS);
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', onScroll);
            window.clearTimeout(timer.current);
        };
    }, []);

    // Pas sur la page de dépôt elle-même, ni derrière le menu plein écran.
    if (hidden || pathname.startsWith('/entreprise/deposer-une-offre')) return null;

    return (
        <motion.div
            data-testid="ee-floating-deposit"
            data-shown={visible ? 'true' : 'false'}
            className="fixed bottom-5 right-5 z-40 sm:bottom-7 sm:right-7"
            initial={{ y: 120, opacity: 0, scale: 0.9 }}
            animate={visible
                ? { y: 0, opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 420, damping: 26 } }
                : { y: 120, opacity: 0, scale: 0.94, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            style={{ pointerEvents: visible ? 'auto' : 'none' }}
        >
            <Link
                to="/entreprise/deposer-une-offre"
                viewTransition
                className="ee-btn ee-btn-primary !px-5 !py-3.5 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.45)]"
            >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('company.nav.deposit', 'Déposer une offre')}
            </Link>
        </motion.div>
    );
}
