import { Reveal } from './motionKit';
import { STAR_WORDS } from './starWords';

/**
 * Bande étoilée qui défile (réunion du 22/12, n° 7) : le motif de l'accueil, repris en tête de chaque page pour que
 * tout l'Espace entreprise ait le même air. Décorative : cachée aux lecteurs d'écran, arrêtée si l'on réduit les animations.
 */
export function StarStrip({ words, tone = 'night', className = '' }: {
    words: string[];
    /** night : sur fond marine ou photo ; paper : sur fond blanc. */
    tone?: 'night' | 'paper';
    className?: string;
}) {
    if (words.length === 0) return null;
    // Assez de mots pour remplir la largeur, même avec une liste courte.
    const line = Array.from({ length: Math.max(1, Math.ceil(10 / words.length)) }).flatMap(() => words);
    return (
        <div aria-hidden="true" data-testid="star-strip" className={`overflow-hidden py-3 ${tone === 'night' ? 'ee-stars-night' : 'ee-stars-paper'} ${className}`}>
            <div className="ee-marquee select-none">
                {[0, 1].map((copy) => (
                    <div key={copy} className="flex shrink-0 items-center gap-5 pr-0">
                        {line.map((word, i) => (
                            <span key={`${copy}-${i}`} className="flex shrink-0 items-center gap-5">
                                <span className="ee-display whitespace-nowrap text-xl sm:text-2xl">{word}</span>
                                <span className="ee-star-glyph text-lg sm:text-xl">✶</span>
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

/** En-tête commun des pages intérieures : fond marine, accroche étoilée, titre d'affiche, bande étoilée. */
export function EePageHeader({ kicker, title, text, children }: {
    kicker?: string;
    title: string;
    text?: React.ReactNode;
    children?: React.ReactNode;
}) {
    return (
        <header className="ee-navy ee-zigzag">
            <div className="mx-auto max-w-6xl px-6 pb-10 pt-16 sm:pb-14 sm:pt-28">
                {kicker && <Reveal><p className="ee-serif ee-star text-lg" style={{ color: 'var(--ee-accent-soft)' }}>{kicker}</p></Reveal>}
                <Reveal index={1}><h1 className="ee-display ee-display-lg mt-3 max-w-5xl" style={{ color: 'var(--ee-sand)' }}>{title}</h1></Reveal>
                {text && <Reveal index={2}><p className="ee-subtitle mt-5 max-w-2xl">{text}</p></Reveal>}
                {children}
            </div>
            <StarStrip words={STAR_WORDS} />
        </header>
    );
}
