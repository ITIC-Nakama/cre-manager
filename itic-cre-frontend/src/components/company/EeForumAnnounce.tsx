import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, MapPin, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { fetchCompanyForum } from '../../api-s/requests/CompanySpaceRequest';
import { tapFeedback } from './feedback';
import { Photo } from './Photo';
import { photo } from './photos';
import { forumDateParts } from './forumDate';

export const FORUM_QUERY_KEY = ['company-space', 'forum'] as const;
/** Une seule annonce par visite (session de navigation), même après navigation ou rechargement. */
export const FORUM_SEEN_KEY = 'cre-forum-annonce-vue';

const seen = () => {
    try {
        return sessionStorage.getItem(FORUM_SEEN_KEY) === '1';
    } catch {
        // Stockage indisponible : on n'affiche pas, plutôt qu'une annonce à chaque page.
        return true;
    }
};

const markSeen = () => {
    try {
        sessionStorage.setItem(FORUM_SEEN_KEY, '1');
    } catch {
        // tant pis, le repère reste en mémoire pour cette page
    }
};

const FORUM_PATH = '/entreprise/forum-alternance';

/** « mercredi 21 avril 2027 » avec la majuscule initiale seule (pas la classe capitalize : elle majusculerait chaque mot). */
const FR_LONG_DATE = (iso: string) => {
    const texte = new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return texte.charAt(0).toUpperCase() + texte.slice(1);
};

/**
 * Lot 15.7 : annonce du Forum alternance, une seule fois par visite (sessionStorage), seulement si le forum
 * est activé et sa date à venir (le serveur répond 404 sinon), jamais sur la page du forum elle-même.
 * Accessible : focus pris puis rendu, piégé dans la fenêtre, Échap ferme ; les animations respectent
 * prefers-reduced-motion (MotionConfig du layout).
 */
export default function EeForumAnnounce({ suspended = false }: {
    /** Vrai pendant l'intro ou le menu plein écran : l'annonce attend son tour. */
    suspended?: boolean;
}) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const onForumPage = pathname.startsWith(FORUM_PATH);
    const [dismissed, setDismissed] = useState(seen);
    // La page du forum vaut annonce : qui l'a vue n'a pas besoin du rappel plus tard — y compris en
    // continuant la visite (le layout, et donc ce composant, ne sont jamais re-montés à la navigation).
    useEffect(() => {
        if (onForumPage) {
            markSeen();
            setDismissed(true);
        }
    }, [onForumPage]);
    const { data } = useQuery({
        queryKey: FORUM_QUERY_KEY,
        queryFn: fetchCompanyForum,
        staleTime: 60_000,
        retry: false,
        // Forum coupé (404) ou annonce déjà vue : pas de requête inutile.
        enabled: !dismissed && !onForumPage,
    });

    const close = useCallback(() => {
        markSeen();
        setDismissed(true);
    }, []);

    const open = !dismissed && !suspended && !onForumPage && !!data?.registrationOpen;

    // Échap ferme ; Tab reste dans la fenêtre (focus piégé) ; le focus revient ensuite où il était.
    const panelRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        panelRef.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                close();
                return;
            }
            if (e.key !== 'Tab' || !panelRef.current) return;
            // Le bouton-fond (tabIndex -1) ne fait pas partie du cycle de Tab.
            const focusables = panelRef.current.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]):not([tabindex="-1"])');
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || active === panelRef.current)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            before?.focus({ preventScroll: true });
        };
    }, [open, close]);

    return (
        <AnimatePresence>
            {open && data && (
                <div className="ee fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
                    role="dialog" aria-modal="true" data-testid="forum-announce"
                    aria-label={data.title}>
                    <motion.button type="button" aria-label={t('company.request.close', 'Fermer')} tabIndex={-1} onClick={close}
                        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[2px]"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
                    <motion.div
                        ref={panelRef} tabIndex={-1}
                        initial={{ opacity: 0, y: 26, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 16, scale: 0.98 }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="relative w-full max-w-full overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-white
                            text-[#1d1d1f] shadow-2xl outline-none sm:max-w-lg sm:rounded-[1.75rem]">
                        <button type="button" onClick={close} aria-label={t('company.request.close', 'Fermer')}
                            className="ee-btn absolute right-3 top-3 z-10 h-9 w-9 !bg-black/45 !p-0 !text-white backdrop-blur">
                            <X className="h-4.5 w-4.5" />
                        </button>
                        {/* Photo du forum et date en très grand : l'information qu'on doit retenir d'un coup d'œil. */}
                        <div className="relative h-56 overflow-hidden sm:h-60">
                            <Photo photo={photo('forum-stands')} sizes="(min-width: 640px) 32rem, 100vw" />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0b1f5c]/95 via-[#0b1f5c]/55 to-black/10" />
                            <AnnounceDate iso={data.date} />
                        </div>
                        <div className="px-6 pb-6 pt-5 sm:px-7">
                            <p className="ee-kicker">{t('company.forum.kicker', 'Événement')}</p>
                            <h2 className="mt-2 text-2xl font-bold tracking-tight">{data.title}</h2>
                            <p className="mt-2 flex items-start gap-2 text-sm text-[#6e6e73]">
                                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{data.place}
                            </p>
                            <p className="ee-body mt-3 text-[#6e6e73]">
                                {t('company.forum.announce_text', 'Rencontrez nos candidats à l’alternance en personne. L’entrée est gratuite pour les entreprises, sur inscription.')}
                            </p>
                            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                <button type="button" onClick={close} className="ee-btn ee-btn-quiet !text-[15px]">
                                    {t('company.request.close', 'Fermer')}
                                </button>
                                <Link to={FORUM_PATH} viewTransition onClick={() => { tapFeedback(); close(); }}
                                    className="ee-btn ee-btn-primary !text-[15px]" data-testid="forum-announce-cta">
                                    {t('company.forum.register_cta', 'S’inscrire')}
                                </Link>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}

/** Date de l'annonce, posée en bas de la photo : « 21 » géant, puis le mois, le jour et l'année. */
function AnnounceDate({ iso }: { iso: string }) {
    const p = forumDateParts(iso);
    return (
        <p className="absolute inset-x-6 bottom-4 m-0 flex items-end gap-3 text-white sm:inset-x-7" data-testid="forum-announce-date"
            aria-label={FR_LONG_DATE(iso)}>
            <span className="ee-display text-[5.5rem] leading-[0.8] tracking-tight" aria-hidden="true">{p.day}</span>
            <span className="pb-1" aria-hidden="true">
                <span className="ee-display block text-[2rem] uppercase leading-none">{p.month}</span>
                <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#c9d8ff]">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />{p.weekday} · {p.year}
                </span>
            </span>
        </p>
    );
}
