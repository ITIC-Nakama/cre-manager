import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';
import type { EePhoto } from './photos';
import { Photo } from './Photo';
import { EASE } from './motion';

/**
 * Lot 15.5 : une seule grammaire de mouvement pour tout l'Espace entreprise (constantes dans motion.ts).
 * Courbe douce commune, durées de 200 à 600 ms (jamais plus de 900 ms), animations en transform et opacity
 * uniquement. `MotionConfig reducedMotion="user"` (posé par CompanyLayout) retire les déplacements quand
 * l'utilisateur réduit les animations : il reste des fondus simples.
 */

/** Fondu et légère montée à l'entrée dans l'écran (une seule fois). `index` décale en cascade. */
export function Reveal({ children, index = 0, y = 26, className, as = 'div' }: {
    children: React.ReactNode;
    index?: number;
    y?: number;
    className?: string;
    as?: 'div' | 'section' | 'li' | 'p' | 'span';
}) {
    const tags = { div: motion.div, section: motion.section, li: motion.li, p: motion.p, span: motion.span };
    const Tag = tags[as];
    return (
        <Tag initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25, margin: '0px 0px -8% 0px' }}
            transition={{ duration: 0.6, ease: EASE, delay: Math.min(index * 0.08, 0.5) }}
            className={className}>
            {children}
        </Tag>
    );
}

/** Grand titre qui apparaît mot par mot (ouverture cinématique). */
export function WordReveal({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
    // Espaces ordinaires seulement : une espace insécable garde « ? » collé au dernier mot.
    const words = text.split(/[ \n]+/).filter(Boolean);
    return (
        <span className={className} aria-label={text} role="text">
            {words.map((word, i) => (
                <span key={`${word}-${i}`} className="inline-block overflow-hidden pt-[0.16em] -mt-[0.16em] pb-[0.08em] -mb-[0.08em] align-bottom" aria-hidden="true">
                    <motion.span className="inline-block will-change-transform"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.6, ease: EASE, delay: delay + i * 0.09 }}>
                        {word}
                    </motion.span>
                    {i < words.length - 1 ? ' ' : ''}
                </span>
            ))}
        </span>
    );
}

/** Chiffre qui compte jusqu'à sa valeur quand il entre dans l'écran. */
export function CountUp({ value, suffix = '', className }: { value: number; suffix?: string; className?: string }) {
    const ref = useRef<HTMLSpanElement>(null);
    const inView = useInView(ref, { once: true, amount: 0.6 });
    const reduced = useReducedMotion();
    const [shown, setShown] = useState(0);
    useEffect(() => {
        if (!inView || reduced) return;
        const controls = animate(0, value, {
            duration: 1.4,
            ease: EASE,
            onUpdate: (v) => setShown(Math.round(v)),
        });
        return () => controls.stop();
    }, [inView, value, reduced]);
    // Animations réduites : la valeur finale s'affiche directement, sans comptage.
    const display = reduced && inView ? value : shown;
    return (
        <span ref={ref} className={className} aria-label={`${value}${suffix}`}>
            <span aria-hidden="true">{display}{suffix}</span>
        </span>
    );
}

/** Fondu enchaîné entre plusieurs photos (bande d'ambiance), coupé si l'utilisateur réduit les animations. */
export function Crossfade({ photos, interval = 4500, sizes, className = '' }: {
    photos: EePhoto[];
    interval?: number;
    sizes?: string;
    className?: string;
}) {
    const [active, setActive] = useState(0);
    const reduced = useReducedMotion();
    useEffect(() => {
        if (reduced || photos.length < 2) return;
        const timer = setInterval(() => setActive((a) => (a + 1) % photos.length), interval);
        return () => clearInterval(timer);
    }, [photos.length, interval, reduced]);
    return (
        <div className={`relative overflow-hidden ${className}`}>
            {photos.map((p, i) => (
                <div key={p.name} className="ee-crossfade" data-active={i === active}>
                    <Photo photo={p} sizes={sizes} eager={i === 0} />
                </div>
            ))}
        </div>
    );
}

/**
 * Photo qui se dévoile en diagonale : deux pans inclinés balaient l'image à l'entrée dans l'écran
 * (transform uniquement, 60 images/s).
 */
export function DiagonalReveal({ children, className = '', panelClassName = 'bg-white' }: {
    children: React.ReactNode;
    className?: string;
    /** Couleur des pans : celle du fond de la section (blanc par défaut, noir sur une section sombre). */
    panelClassName?: string;
}) {
    return (
        <div className={`relative overflow-hidden ${className}`}>
            {children}
            <motion.span aria-hidden="true"
                className={`absolute inset-y-[-20%] left-[-30%] w-[90%] ${panelClassName} will-change-transform`}
                style={{ rotate: -10 }}
                initial={{ x: '0%' }}
                whileInView={{ x: '-130%' }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.8, ease: EASE }} />
            <motion.span aria-hidden="true"
                className={`absolute inset-y-[-20%] right-[-30%] w-[110%] ${panelClassName} will-change-transform`}
                style={{ rotate: -10 }}
                initial={{ x: '0%' }}
                whileInView={{ x: '140%' }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.85, ease: EASE, delay: 0.06 }} />
        </div>
    );
}
