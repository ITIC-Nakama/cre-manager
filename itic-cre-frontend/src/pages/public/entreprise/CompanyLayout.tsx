import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { useScrollTopOnNavigate } from '../../../components/company/useScrollTopOnNavigate';
import { useWindowScroll } from '../../../components/company/useWindowScroll';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { BadgeCheck, CalendarDays, MapPin, Menu, Phone, Send, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import logoWhite from '../../../assets/itic-paris-logo-white.svg';
import CompanyRequestModal from '../../../components/company/CompanyRequestModal';
import { EeConfirm } from '../../../components/company/EeModal';
import EeIntro from '../../../components/company/EeIntro';
import { introWanted } from '../../../components/company/introGate';
import EeMenu from '../../../components/company/EeMenu';
import EeFloatingDeposit from '../../../components/company/EeFloatingDeposit';
import EeForumAnnounce from '../../../components/company/EeForumAnnounce';
import { useParisClock } from '../../../components/company/useParisClock';
import { infoFeedback } from '../../../components/company/feedback';
import { leaveCompanyAccess, rememberCompanySpaceKey } from '../../../api-s/requests/CompanySpaceRequest';
import { COMPANY_ACCESS_KEY, useCompanyAccess } from '../../../components/company/useCompanyAccess';
import { useCompanyDirectory } from './useCompanyDirectory';
import '../../../styles/entreprise.css';

/** Numéro du Pôle Entreprises affiché sur le Google Sites (repris tel quel). */
const CONTACT_PHONE = '01 43 73 20 40';

/** Jamais dans les moteurs de recherche : balise robots « noindex » le temps de la visite. */
function useNoIndex() {
    useEffect(() => {
        const meta = document.createElement('meta');
        meta.name = 'robots';
        meta.content = 'noindex, nofollow, noarchive';
        document.head.appendChild(meta);
        const previousTitle = document.title;
        document.title = 'Espace Entreprise · ITIC Paris';
        return () => {
            document.head.removeChild(meta);
            document.title = previousTitle;
        };
    }, []);
}

/**
 * Lot 15.5 : l'Espace entreprise quitte le thème sombre forcé du CRE le temps de la visite. La classe est
 * rendue au départ : le reste du site ne change pas.
 */
function useEeTheme() {
    useEffect(() => {
        const root = document.documentElement;
        const hadDark = root.classList.contains('dark');
        root.classList.remove('dark');
        root.classList.add('ee-root');
        return () => {
            if (hadDark) root.classList.add('dark');
            root.classList.remove('ee-root');
        };
    }, []);
}

const FR_DATE = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');

/**
 * Espace entreprise (public, sans connexion, vouvoiement). Lot 15.6 « Monument » : rail vertical fixe à
 * gauche sur ordinateur (logo, menu, « Défiler »), heure de Paris en haut à droite, barre fixe en haut sur
 * téléphone, menu plein écran. Le contrôle d'accès reste côté serveur : cette coquille n'affiche jamais plus
 * que l'API ne rend.
 */
export default function CompanyLayout() {
    const { t, i18n } = useTranslation();
    const [params] = useSearchParams();
    const { pathname } = useLocation();
    // Ordre voulu : la fenêtre redevient le conteneur de défilement avant le retour en haut.
    useWindowScroll();
    useScrollTopOnNavigate();
    // Lien privé : la clé de l'adresse est gardée pour la visite (avant toute requête).
    const [ready] = useState(() => {
        rememberCompanySpaceKey(params.get('cle'));
        return true;
    });
    useNoIndex();
    useEeTheme();
    const { data, isError } = useCompanyDirectory();
    const [contactOpen, setContactOpen] = useState(false);
    const [accessOpen, setAccessOpen] = useState(false);
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [intro, setIntro] = useState(introWanted);
    // Relecture du 14/12 : callbacks stables, sinon les effets de EeIntro et EeMenu (deps [onDone]/[onClose])
    // repartent de zero a chaque re-rendu du layout (requetes, horloge) : intro qui se relance, focus qui saute.
    const introDone = useCallback(() => setIntro(false), []);
    const closeMenu = useCallback(() => setMenuOpen(false), []);
    const clock = useParisClock();
    const texts = data?.texts;
    const queryClient = useQueryClient();
    const { data: access } = useCompanyAccess(ready && !isError);
    const leave = () => leaveCompanyAccess().finally(() => {
        queryClient.invalidateQueries({ queryKey: COMPANY_ACCESS_KEY });
        setConfirmLeave(false);
        setAccessOpen(false);
        infoFeedback(t('company.access_left', 'Accès oublié sur cet appareil'));
    });
    const toggleLang = () => i18n.changeLanguage((i18n.language || 'fr').startsWith('fr') ? 'en' : 'fr');
    const lang = (i18n.language || 'fr').split('-')[0].toUpperCase();
    // Lot 15.6 : l'attribut lang du document suit la langue affichée (lecteurs d'écran, correcteurs).
    // En quittant l'Espace entreprise, on rend sa valeur d'origine au reste du site (français seul).
    useEffect(() => {
        const avant = document.documentElement.lang;
        document.documentElement.lang = (i18n.language || 'fr').split('-')[0];
        return () => {
            document.documentElement.lang = avant || 'fr';
        };
    }, [i18n.language]);

    // Page du lien d'accès : jamais de pastille « Accès ouvert » au-dessus d'un éventuel message d'erreur
    // (corrections du 12/12), la page explique elle-même quoi faire.
    const showAccess = !!access?.active && pathname !== '/entreprise/acces';

    // Lot 15.7 : « Comment ça marche » et « Questions fréquentes » quittent le menu (pages supprimées).
    const menuItems = [
        { to: '/entreprise', label: t('company.nav.home', 'Accueil') },
        { to: '/entreprise/candidats', label: t('company.nav.candidates', 'Nos candidats') },
        ...(access?.active ? [{ to: '/entreprise/mes-offres', label: t('company.nav.my_offers', 'Mes offres') }] : []),
        { to: '/entreprise/pourquoi-itic', label: t('company.nav.why', 'Pourquoi recruter à ITIC') },
        { to: '/entreprise/deposer-une-offre', label: t('company.nav.deposit', 'Déposer une offre'), strong: true },
        { to: '/entreprise/forum-alternance', label: t('company.nav.forum', 'Forum alternance') },
    ];

    const accessPill = showAccess && (
        <button type="button" onClick={() => setAccessOpen((o) => !o)} data-testid="access-banner"
            aria-expanded={accessOpen}
            className="flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-3 py-2 text-[13px] font-bold text-emerald-300 hover:bg-emerald-600/25 lg:bg-emerald-700 lg:text-white lg:hover:bg-emerald-600">
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[40vw] truncate">
                {access?.expiresAt
                    ? t('company.access_open_until', 'Accès ouvert jusqu’au {{date}}', { date: FR_DATE(access.expiresAt) })
                    : t('company.access_open', 'Accès ouvert')}
            </span>
        </button>
    );

    return (
        <MotionConfig reducedMotion="user">
            <div className="ee min-h-dvh bg-white">
                <AnimatePresence>{intro && <EeIntro onDone={introDone} />}</AnimatePresence>

                {/* ─── Rail vertical fixe (ordinateur) ───────────────────────────────── */}
                <div className="ee-rail fixed inset-y-0 left-0 z-50 hidden w-16 flex-col items-center justify-between py-4 lg:flex"
                    data-testid="ee-rail">
                    <Link to="/entreprise" viewTransition aria-label="ITIC Paris — accueil de l’Espace entreprise">
                        <img src={logoWhite} alt="" className="h-9 w-auto" />
                    </Link>
                    <button type="button" onClick={() => setMenuOpen(true)} data-testid="menu-button"
                        aria-haspopup="dialog" aria-expanded={menuOpen} aria-label={t('company.nav.menu', 'Menu')}
                        className="flex h-12 w-12 flex-col items-center justify-center gap-[7px] rounded-full hover:bg-white/15">
                        <span className="h-[2px] w-6 bg-white" aria-hidden="true" />
                        <span className="h-[2px] w-6 bg-white" aria-hidden="true" />
                    </button>
                    <span className="ee-vertical rotate-180 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/80">
                        {t('company.rail.scroll', 'Défiler')}
                    </span>
                </div>

                {/* ─── Heure de Paris, accès et langue (ordinateur, en haut à droite) ── */}
                <div className="fixed right-4 top-4 z-50 hidden items-center gap-2 lg:flex">
                    {accessPill}
                    <button type="button" onClick={toggleLang}
                        className="rounded-full bg-black/55 px-3 py-2 text-xs font-bold text-white backdrop-blur hover:bg-black/70"
                        aria-label={t('company.lang', 'Changer de langue')}>
                        {lang}
                    </button>
                    <span className="ee-clock rounded-full bg-black/55 px-3.5 py-2 text-sm text-white backdrop-blur"
                        data-testid="paris-clock" aria-label={t('company.rail.time', 'Heure à Paris')}>
                        {clock} <span className="opacity-70">Paris</span>
                    </span>
                </div>

                {/* ─── Téléphone : barre fixe en haut ───────────────────────────────── */}
                <header className="ee-rail fixed inset-x-0 top-0 z-50 flex items-center justify-between gap-2 px-4 py-2.5 lg:hidden">
                    <Link to="/entreprise" viewTransition className="flex items-center"
                        aria-label="ITIC Paris — accueil de l’Espace entreprise">
                        <img src={logoWhite} alt="" className="h-6 w-auto" />
                    </Link>
                    <div className="flex items-center gap-1.5">
                        {showAccess && (
                            <button type="button" onClick={() => setAccessOpen((o) => !o)} data-testid="access-banner-mobile"
                                className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[12px] font-bold text-white">
                                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                                {t('company.access_open', 'Accès ouvert')}
                            </button>
                        )}
                        <button type="button" onClick={toggleLang}
                            className="rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white"
                            aria-label={t('company.lang', 'Changer de langue')}>
                            {lang}
                        </button>
                        <button type="button" onClick={() => setMenuOpen(true)} data-testid="menu-button-mobile"
                            aria-haspopup="dialog" aria-expanded={menuOpen} aria-label={t('company.nav.menu', 'Menu')}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white">
                            <Menu className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                </header>

                <AnimatePresence>
                    {menuOpen && (
                        <EeMenu items={menuItems} onClose={closeMenu}
                            footer={
                                <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
                                    <button type="button" onClick={toggleLang} className="ee-underline font-bold uppercase tracking-wide">
                                        {lang === 'FR' ? 'English' : 'Français'}
                                    </button>
                                    <span aria-hidden="true">·</span>
                                    <a href="#contact" onClick={() => setMenuOpen(false)} className="ee-underline">
                                        {t('company.nav.contact', 'Contact')}
                                    </a>
                                    {showAccess && access?.companyName && (
                                        <>
                                            <span aria-hidden="true">·</span>
                                            <span className="flex items-center gap-1.5 text-emerald-300">
                                                <BadgeCheck className="h-4 w-4" aria-hidden="true" />{access.companyName}
                                            </span>
                                        </>
                                    )}
                                </div>
                            } />
                    )}
                </AnimatePresence>

                {/* ─── Détail de l'accès (clic sur la pastille) ─────────────────────── */}
                <AnimatePresence>
                    {accessOpen && access?.active && (
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                            className="ee-glass fixed right-4 top-16 z-50 w-[min(92vw,22rem)] rounded-3xl p-5"
                            role="region" aria-label={t('company.access_detail', 'Votre accès')}>
                            <p className="text-sm font-bold">{access.companyName}</p>
                            <p className="mt-0.5 text-sm text-[#6e6e73]">
                                {t('company.access_banner', 'Accès aux profils complets : {{company}}', { company: access.companyName ?? '' })}
                                {access.expiresAt && ` · ${t('company.access_until', 'jusqu’au {{date}}', { date: FR_DATE(access.expiresAt) })}`}
                            </p>
                            <div className="mt-3 flex justify-end gap-2">
                                <button type="button" onClick={() => setAccessOpen(false)} className="ee-btn ee-btn-quiet !px-4 !py-2 !text-[13px]">
                                    {t('company.request.close', 'Fermer')}
                                </button>
                                <button type="button" onClick={() => setConfirmLeave(true)} className="ee-btn ee-btn-quiet !px-4 !py-2 !text-[13px] !text-rose-600">
                                    {t('company.access_leave', 'Oublier sur cet appareil')}
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
                {confirmLeave && (
                    <EeConfirm danger testId="confirm-leave"
                        title={t('company.access_leave', 'Oublier sur cet appareil')}
                        text={t('company.access_leave_text', 'Ce navigateur ne verra plus les profils complets ni les CV. Le lien reçu par e-mail restera utilisable jusqu’à sa date de fin.')}
                        confirmLabel={t('company.access_leave_ok', 'Oublier l’accès')}
                        cancelLabel={t('company.request.cancel', 'Annuler')}
                        onConfirm={leave} onCancel={() => setConfirmLeave(false)} />
                )}

                {/* ─── Contenu ──────────────────────────────────────────────────────── */}
                <main className="pt-14 lg:pl-16 lg:pt-0">
                    {ready && isError ? (
                        <div className="mx-auto max-w-lg px-6 pb-24 pt-28 text-center sm:pt-40">
                            <p className="ee-display ee-display-md">{t('company.unavailable_title', 'Page indisponible')}</p>
                            <p className="ee-body mt-4 text-[#6e6e73]">
                                {t('company.unavailable_text', 'Ce lien n’est pas valide ou a été remplacé. Contactez le Pôle Entreprises d’ITIC Paris.')}
                            </p>
                            <a href={`tel:${CONTACT_PHONE.replace(/\s+/g, '')}`} className="ee-btn ee-btn-primary mt-8">
                                <Phone className="h-4 w-4" aria-hidden="true" /> {CONTACT_PHONE}
                            </a>
                        </div>
                    ) : <Outlet />}
                </main>

                {/* ─── Contact (pied de page) ───────────────────────────────────────── */}
                {texts && !isError && (
                    <footer id="contact" className="ee-night ee-zigzag mt-0 scroll-mt-24 lg:pl-16">
                        <div className="mx-auto grid max-w-6xl gap-10 px-6 pb-20 pt-24 md:grid-cols-[1.4fr_1fr] md:items-center">
                            <div>
                                <p className="ee-kicker !text-[var(--ee-accent-soft)]">{t('company.nav.contact', 'Contact')}</p>
                                <h2 className="ee-display ee-display-lg mt-3 text-white">{texts.contactTitle}</h2>
                                {texts.contactText && <p className="ee-body mt-4 max-w-xl text-[#a9b4c7]">{texts.contactText}</p>}
                                <div className="mt-6 flex flex-col gap-3 text-[15px] text-[#a9b4c7]">
                                    {texts.address && (
                                        <span className="flex items-start gap-2.5 whitespace-pre-line">
                                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ee-accent-soft)]" aria-hidden="true" />{texts.address}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {/* « Contactez-nous » = le numéro affiché (lot 8) ; le formulaire reste proposé juste en dessous. */}
                            <div className="flex flex-col items-stretch gap-3">
                                <a href={`tel:${(texts.phone || CONTACT_PHONE).replace(/\s+/g, '')}`} className="ee-btn ee-btn-primary">
                                    <Phone className="h-4 w-4" aria-hidden="true" /> {t('company.contact_us', 'Contactez-nous')} · {texts.phone || CONTACT_PHONE}
                                </a>
                                <button type="button" onClick={() => setContactOpen(true)} className="ee-btn ee-btn-quiet">
                                    <Send className="h-4 w-4" aria-hidden="true" /> {t('company.contact_form', 'Ou écrivez-nous')}
                                </button>
                                <Link to="/entreprise/forum-alternance" viewTransition className="ee-btn ee-btn-quiet">
                                    <CalendarDays className="h-4 w-4" aria-hidden="true" /> {t('company.nav.forum', 'Forum alternance')}
                                </Link>
                                <Link to="/entreprise/pourquoi-itic" viewTransition className="ee-btn ee-btn-quiet">
                                    <Sparkles className="h-4 w-4" aria-hidden="true" /> {t('company.nav.why', 'Pourquoi recruter à ITIC')}
                                </Link>
                            </div>
                        </div>
                        <div className="border-t border-white/10">
                            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-[13px] text-[#8b96ab]">
                                <span className="flex items-center gap-2">
                                    <img src={logoWhite} alt="ITIC Paris" className="h-5 w-auto" />
                                    <span>· {t('company.title', 'Espace Entreprise')}</span>
                                </span>
                                <Link to="/privacy" target="_blank" className="hover:text-white">
                                    {t('company.access.privacy_link', 'Politique de confidentialité')}
                                </Link>
                            </div>
                        </div>
                    </footer>
                )}
                {/* Lot 15.6 : « Déposer une offre » toujours à portée de main, en bas à droite. */}
                {ready && !isError && <EeFloatingDeposit hidden={menuOpen} />}
                {/* Lot 15.7 : annonce du forum, une fois par visite, jamais sur la page du forum. */}
                {ready && !isError && <EeForumAnnounce suspended={menuOpen || intro} />}
                {contactOpen && <CompanyRequestModal onClose={() => setContactOpen(false)} />}
            </div>
        </MotionConfig>
    );
}
