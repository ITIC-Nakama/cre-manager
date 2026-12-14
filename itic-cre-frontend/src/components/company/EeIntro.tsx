import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import logoWhite from '../../assets/itic-paris-logo-white.svg';
import { INTRO_SEEN_KEY } from './introGate';

/**
 * Écran de chargement façon Monument (lot 15.6) : fond marine, logo ITIC, pourcentage, vague bleue à crête
 * en zigzag qui monte. Seulement à la première visite de la session, au plus 1,2 s, jamais avec le mouvement
 * réduit (introGate), et jamais bloquant : la page se rend en dessous pendant ce temps.
 */
export default function EeIntro({ onDone }: { onDone: () => void }) {
    const [pct, setPct] = useState(0);

    useEffect(() => {
        try {
            sessionStorage.setItem(INTRO_SEEN_KEY, '1');
        } catch {
            /* stockage indisponible (navigation privée stricte) : l'écran joue quand même une fois */
        }
        const start = performance.now();
        let raf = 0;
        const tick = (now: number) => {
            const progress = Math.min(1, (now - start) / 850);
            setPct(Math.round(progress * 100));
            if (progress < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        // Montre la vague pleine un instant, puis rend la main — et jamais plus de 1,2 s en tout.
        const done = setTimeout(onDone, 1050);
        const hardStop = setTimeout(onDone, 1200);
        return () => {
            cancelAnimationFrame(raf);
            clearTimeout(done);
            clearTimeout(hardStop);
        };
    }, [onDone]);

    return (
        <motion.div className="ee-intro" data-testid="ee-intro" aria-hidden="true"
            initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            <div className="ee-intro-wave" style={{ height: `${pct}%` }} />
            <img src={logoWhite} alt="" className="relative h-10 w-auto sm:h-12" />
            <p className="absolute bottom-6 left-6 text-sm font-semibold uppercase tracking-[0.18em]">Chargement</p>
            <p className="ee-clock absolute bottom-6 right-6 text-2xl">{pct}%</p>
        </motion.div>
    );
}

