import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { BadgeCheck, CircleHelp, Globe, Home, MapPin, Phone, Send, Sparkles, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import logoDark from '../../../assets/itic-paris-logo-dark.svg';
import logoWhite from '../../../assets/itic-paris-logo-white.svg';
import CompanyRequestModal from '../../../components/company/CompanyRequestModal';
import { EeConfirm } from '../../../components/company/EeModal';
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
 * Lot 15.5 : l'Espace entreprise quitte le thème sombre forcé du CRE le temps de la visite (vitrine claire,
 * esprit page produit). La classe est rendue au départ : le reste du site ne change pas.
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
 * Espace entreprise (public, sans connexion, vouvoiement). Lot 15.5 « design cinématique » : barre flottante
 * translucide (en haut sur ordinateur, en bas sur téléphone) avec l'état d'accès, pages pleine largeur, pied de
 * page contact. Le contrôle d'accès reste côté serveur : cette coquille n'affiche jamais plus que l'API ne rend.
 */
export default function CompanyLayout() {
    const { t, i18n } = useTranslation();
    const [params] = useSearchParams();
    const { pathname } = useLocation();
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

    // Page du lien d'accès : jamais de pastille « Accès ouvert » au-dessus d'un éventuel message d'erreur
    // (corrections du 12/12), la page explique elle-même quoi faire.
    const showAccess = !!access?.active && pathname !== '/entreprise/acces';

    const navItems = [
        { to: '/entreprise', end: true, icon: Home, label: t('company.nav.home', 'Accueil') },
        { to: '/entreprise/candidats', end: false, icon: Users, label: t('company.nav.candidates', 'Nos candidats') },
        { to: '/entreprise/comment-ca-marche', end: false, icon: Sparkles, label: t('company.nav.how', 'Comment ça marche') },
    ];

    const desktopNavClass = ({ isActive }: { isActive: boolean }) =>
        `rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${isActive
            ? 'bg-[#1d1d1f] text-white'
            : 'text-[#1d1d1f]/80 hover:bg-black/5'}`;

    return (
        <MotionConfig reducedMotion="user">
            <div className="ee min-h-dvh bg-white pb-20 sm:pb-0">
                {/* ─── Barre flottante (ordinateur) ─────────────────────────────────── */}
                <header className="fixed inset-x-0 top-4 z-50 hidden justify-center px-4 sm:flex">
                    <div className="ee-glass flex items-center gap-1 rounded-full py-1.5 pl-4 pr-1.5">
                        <Link to="/entreprise" viewTransition className="mr-2 flex shrink-0 items-center" aria-label="ITIC Paris — accueil de l’Espace entreprise">
                            <img src={logoDark} alt="" className="h-6 w-auto" />
                        </Link>
                        <nav className="flex items-center gap-0.5" aria-label={t('company.nav.label', 'Espace entreprise')}>
                            {navItems.map((item) => (
                                <NavLink key={item.to} to={item.to} end={item.end} viewTransition className={desktopNavClass}>
                                    {item.label}
                                </NavLink>
                            ))}
                            <a href="#contact" className="rounded-full px-3.5 py-2 text-sm font-semibold text-[#1d1d1f]/80 hover:bg-black/5">
                                {t('company.nav.contact', 'Contact')}
                            </a>
                        </nav>
                        {showAccess && (
                            <button type="button" onClick={() => setAccessOpen((o) => !o)} data-testid="access-banner"
                                aria-expanded={accessOpen}
                                className="ml-1 flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-3 py-2 text-[13px] font-bold text-emerald-700 hover:bg-emerald-600/15">
                                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                                {access?.expiresAt
                                    ? t('company.access_open_until', 'Accès ouvert jusqu’au {{date}}', { date: FR_DATE(access.expiresAt) })
                                    : t('company.access_open', 'Accès ouvert')}
                            </button>
                        )}
                        <button type="button" onClick={toggleLang}
                            className="ml-0.5 flex items-center gap-1 rounded-full px-2.5 py-2 text-xs font-bold text-[#6e6e73] hover:bg-black/5"
                            aria-label={t('company.lang', 'Changer de langue')}>
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />{lang}
                        </button>
                    </div>
                </header>

                {/* ─── Téléphone : logo discret en haut, barre flottante en bas ─────── */}
                <header className="fixed inset-x-0 top-0 z-50 flex items-center justify-between px-4 py-3 sm:hidden">
                    <Link to="/entreprise" viewTransition className="ee-glass flex items-center rounded-full px-3.5 py-2"
                        aria-label="ITIC Paris — accueil de l’Espace entreprise">
                        <img src={logoDark} alt="" className="h-5 w-auto" />
                    </Link>
                    <div className="flex items-center gap-2">
                        {showAccess && (
                            <button type="button" onClick={() => setAccessOpen((o) => !o)} data-testid="access-banner-mobile"
                                className="ee-glass flex items-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-bold text-emerald-700">
                                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                                {t('company.access_open', 'Accès ouvert')}
                            </button>
                        )}
                        <button type="button" onClick={toggleLang} className="ee-glass rounded-full px-3 py-2 text-xs font-bold text-[#6e6e73]"
                            aria-label={t('company.lang', 'Changer de langue')}>
                            {lang}
                        </button>
                    </div>
                </header>
                <nav className="ee-glass fixed inset-x-3 bottom-3 z-50 flex items-stretch justify-around rounded-[1.4rem] px-1 py-1 sm:hidden"
                    aria-label={t('company.nav.label', 'Espace entreprise')}>
                    {navItems.map((item) => (
                        <NavLink key={item.to} to={item.to} end={item.end} viewTransition
                            className={({ isActive }) =>
                                `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-2 text-[10.5px] font-semibold ${isActive ? 'bg-[#1d1d1f] text-white' : 'text-[#1d1d1f]/75'}`}>
                            <item.icon className="h-5 w-5" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                        </NavLink>
                    ))}
                    <a href="#contact" className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-2 text-[10.5px] font-semibold text-[#1d1d1f]/75">
                        <Phone className="h-5 w-5" aria-hidden="true" />
                        <span className="truncate">{t('company.nav.contact', 'Contact')}</span>
                    </a>
                </nav>

                {/* ─── Détail de l'accès (clic sur la pastille) ─────────────────────── */}
                <AnimatePresence>
                    {accessOpen && access?.active && (
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                            className="ee-glass fixed left-1/2 top-20 z-50 w-[min(92vw,22rem)] -translate-x-1/2 rounded-3xl p-5 sm:top-[4.6rem]"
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
                <main className="pt-16 sm:pt-0">
                    {ready && isError ? (
                        <div className="mx-auto max-w-lg px-6 pb-24 pt-28 text-center sm:pt-40">
                            <p className="ee-title">{t('company.unavailable_title', 'Page indisponible')}</p>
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
                    <footer id="contact" className="ee-night ee-slash-top mt-0 scroll-mt-24">
                        <div className="mx-auto grid max-w-6xl gap-10 px-6 pb-28 pt-24 sm:pb-20 md:grid-cols-[1.4fr_1fr] md:items-center">
                            <div>
                                <p className="ee-kicker">{t('company.nav.contact', 'Contact')}</p>
                                <h2 className="ee-title mt-3 text-white">{texts.contactTitle}</h2>
                                {texts.contactText && <p className="ee-body mt-4 max-w-xl text-[#a1a1a6]">{texts.contactText}</p>}
                                <div className="mt-6 flex flex-col gap-3 text-[15px] text-[#a1a1a6]">
                                    {texts.address && (
                                        <span className="flex items-start gap-2.5 whitespace-pre-line">
                                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#3f74ff]" aria-hidden="true" />{texts.address}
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
                                <Link to="/entreprise/questions-frequentes" viewTransition
                                    className="ee-btn ee-btn-quiet">
                                    <CircleHelp className="h-4 w-4" aria-hidden="true" /> {t('company.nav.faq', 'Questions fréquentes')}
                                </Link>
                                <Link to="/entreprise/pourquoi-itic" viewTransition
                                    className="ee-btn ee-btn-quiet">
                                    <Sparkles className="h-4 w-4" aria-hidden="true" /> {t('company.nav.why', 'Pourquoi recruter à ITIC')}
                                </Link>
                            </div>
                        </div>
                        <div className="border-t border-white/10">
                            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-[13px] text-[#86868b]">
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
                {contactOpen && <CompanyRequestModal onClose={() => setContactOpen(false)} />}
            </div>
        </MotionConfig>
    );
}
