import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { CalendarDays, FolderOpen, Home, Menu, Plus, Sparkles, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tapFeedback } from './feedback';
import { EASE } from './motion';

interface DockItem {
    to: string;
    label: string;
    icon: LucideIcon;
    /** « Déposer une offre » : l'action mise en avant. */
    strong?: boolean;
    /** Absent de la barre du téléphone et de la tablette (la place manque) : dans le menu complet, bouton « Menu ». */
    desktopOnly?: boolean;
}

/**
 * Menu flottant de l'Espace entreprise (réunion du 22/12, n° 5) : une barre en bas de l'écran, toujours visible, où
 * le nom de chaque page est écrit. Elle remplace le rail de gauche (personne n'y voyait un menu) et l'ancien bouton
 * flottant « Déposer une offre », qui y est mis en avant. sur téléphone et tablette, « Menu » ouvre les autres pages.
 */
export default function EeDock({ hasAccess, menuOpen, onOpenMenu }: {
    hasAccess: boolean;
    menuOpen: boolean;
    onOpenMenu: () => void;
}) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const items: DockItem[] = [
        { to: '/entreprise', label: t('company.nav.home', 'Accueil'), icon: Home },
        { to: '/entreprise/candidats', label: t('company.dock.candidates', 'Candidats'), icon: Users },
        { to: '/entreprise/deposer-une-offre', label: t('company.nav.deposit', 'Déposer une offre'), icon: Plus, strong: true },
        { to: '/entreprise/forum-alternance', label: t('company.dock.forum', 'Forum'), icon: CalendarDays },
        ...(hasAccess ? [{ to: '/entreprise/mes-offres', label: t('company.nav.my_offers', 'Mes offres'), icon: FolderOpen, desktopOnly: true }] : []),
        { to: '/entreprise/pourquoi-itic', label: t('company.dock.why', 'Pourquoi ITIC'), icon: Sparkles, desktopOnly: true },
    ];
    const isCurrent = (to: string) => (to === '/entreprise' ? pathname === to : pathname.startsWith(to));

    return (
        <motion.nav data-testid="ee-dock" aria-label={t('company.nav.main', 'Menu principal')}
            className="ee-dock fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full justify-around gap-0.5 px-1.5 pt-1.5 lg:bottom-5 lg:w-max lg:justify-center lg:gap-1 lg:rounded-full lg:p-1.5"
            initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, ease: EASE, delay: 0.2 }}>
            {items.map((item) => {
                const current = isCurrent(item.to);
                return (
                    <Link key={item.to} to={item.to} viewTransition onClick={tapFeedback}
                        aria-current={current ? 'page' : undefined}
                        className={`ee-dock-item ${item.strong ? 'ee-dock-strong' : ''} ${item.desktopOnly ? 'hidden lg:flex' : 'flex'}`}>
                        <item.icon className="h-5 w-5 shrink-0 lg:h-4 lg:w-4" aria-hidden="true" />
                        <span>{item.label}</span>
                    </Link>
                );
            })}
            <button type="button" onClick={onOpenMenu} data-testid="menu-button" aria-haspopup="dialog" aria-expanded={menuOpen}
                className="ee-dock-item flex lg:hidden">
                <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t('company.nav.menu', 'Menu')}</span>
            </button>
        </motion.nav>
    );
}
