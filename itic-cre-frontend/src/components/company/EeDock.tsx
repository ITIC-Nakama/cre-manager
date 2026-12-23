import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, FolderOpen, Home, Menu, Plus, Sparkles, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tapFeedback } from './feedback';
import { useDockScroll } from './useDockScroll';

interface DockItem {
    to: string;
    label: string;
    icon: LucideIcon;
    /** « Déposer une offre » : l'action mise en avant, en verre teinté de bleu. */
    strong?: boolean;
    /** Absent de la barre du téléphone et de la tablette (la place manque) : dans le menu complet, bouton « Menu ». */
    desktopOnly?: boolean;
}

/** Ressort de la bulle : vif au départ, un léger dépassement à l'arrivée. */
const LENS = { type: 'spring', stiffness: 420, damping: 30, mass: 0.9 } as const;
const PRESS = { type: 'spring', stiffness: 520, damping: 22 } as const;

const MotionLink = motion.create(Link);

/**
 * Menu flottant de l'Espace entreprise (réunion du 22/12, n° 5), en verre façon Apple (demande de Samuel, 23/12) :
 * une capsule transparente qui floute et avive la page derrière elle, un liseré qui accroche la lumière, un reflet qui
 * suit le curseur. Une bulle marque la page ouverte et glisse vers le bouton survolé ou choisi ; la capsule se fait
 * plus petite quand on descend, et le texte passe du sombre au clair selon le fond. Le nom de chaque page reste écrit.
 * Pas de transition de vue sur ces liens : la capture d'écran du navigateur figerait la bulle et le verre.
 */
export default function EeDock({ hasAccess, menuOpen, onOpenMenu }: {
    hasAccess: boolean;
    menuOpen: boolean;
    onOpenMenu: () => void;
}) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const ref = useRef<HTMLElement>(null);
    const [hovered, setHovered] = useState<string | null>(null);
    const { compact, tone, refresh } = useDockScroll(ref);
    // Nouvelle page : son fond n'est peut-être pas le même (deux temps, la page suivante peut encore se charger).
    useEffect(() => {
        const timers = [60, 500, 1200].map((ms) => setTimeout(refresh, ms));
        return () => timers.forEach(clearTimeout);
    }, [pathname, refresh]);

    const items: DockItem[] = [
        { to: '/entreprise', label: t('company.nav.home', 'Accueil'), icon: Home },
        { to: '/entreprise/candidats', label: t('company.dock.candidates', 'Candidats'), icon: Users },
        { to: '/entreprise/deposer-une-offre', label: t('company.nav.deposit', 'Déposer une offre'), icon: Plus, strong: true },
        { to: '/entreprise/forum-alternance', label: t('company.dock.forum', 'Forum'), icon: CalendarDays },
        ...(hasAccess ? [{ to: '/entreprise/mes-offres', label: t('company.nav.my_offers', 'Mes offres'), icon: FolderOpen, desktopOnly: true }] : []),
        { to: '/entreprise/pourquoi-itic', label: t('company.dock.why', 'Pourquoi ITIC'), icon: Sparkles, desktopOnly: true },
    ];
    const isCurrent = (to: string) => (to === '/entreprise' ? pathname === to : pathname.startsWith(to));
    const current = items.find((i) => isCurrent(i.to));
    // La bulle va sous le curseur, sinon sous la page ouverte ; « Déposer une offre » a déjà son propre verre bleu.
    const target = items.find((i) => i.to === hovered && !i.strong) ?? current;
    const lensAt = target && !target.strong ? target.to : null;

    const followLight = useCallback((e: PointerEvent<HTMLElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--ee-light', `${e.clientX - box.left}px`);
    }, []);

    return (
        <motion.nav ref={ref} layoutRoot data-testid="ee-dock" data-tone={tone} aria-label={t('company.nav.main', 'Menu principal')}
            className="ee-dock fixed z-50" onPointerMove={followLight} onPointerLeave={() => setHovered(null)}
            initial={{ y: 120, scale: 0.86 }} animate={{ y: 0, scale: compact ? 0.92 : 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
            {/* Le verre est posé derrière les boutons, en couches séparées : un flou placé sur le parent empêcherait la
                bulle de réfracter la page à son tour. */}
            <span className="ee-dock-glass" aria-hidden="true" />
            <span className="ee-dock-rim" aria-hidden="true" />
            {items.map((item) => (
                <MotionLink key={item.to} to={item.to} onClick={tapFeedback}
                    aria-current={isCurrent(item.to) ? 'page' : undefined}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHovered(item.to); }}
                    whileTap={{ scale: 0.92 }} whileHover={item.strong ? { scale: 1.045 } : undefined} transition={PRESS}
                    className={`ee-dock-item ${item.strong ? 'ee-dock-strong' : ''} ${item.desktopOnly ? 'hidden lg:flex' : 'flex'}`}>
                    <AnimatePresence initial={false}>
                        {lensAt === item.to && (
                            <motion.span key="lens" layoutId="ee-dock-lens" className="ee-dock-lens" aria-hidden="true" transition={LENS}
                                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="dock-lens" />
                        )}
                    </AnimatePresence>
                    <motion.span className="relative flex" animate={{ scale: hovered === item.to ? 1.18 : 1, y: hovered === item.to ? -1 : 0 }} transition={PRESS}>
                        <item.icon className="h-5 w-5 shrink-0 lg:h-[1.05rem] lg:w-[1.05rem]" aria-hidden="true" />
                    </motion.span>
                    <span className="relative">{item.label}</span>
                </MotionLink>
            ))}
            <motion.button type="button" onClick={onOpenMenu} data-testid="menu-button" aria-haspopup="dialog" aria-expanded={menuOpen}
                whileTap={{ scale: 0.92 }} transition={PRESS} className="ee-dock-item flex lg:hidden">
                <Menu className="relative h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="relative">{t('company.nav.menu', 'Menu')}</span>
            </motion.button>
        </motion.nav>
    );
}
