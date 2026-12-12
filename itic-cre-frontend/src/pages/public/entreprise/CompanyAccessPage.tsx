import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowRight, BadgeCheck, Check, Loader2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { openCompanyAccess } from '../../../api-s/requests/CompanySpaceRequest';
import { COMPANY_ACCESS_KEY, useCompanyAccess } from '../../../components/company/useCompanyAccess';
import { EASE } from '../../../components/company/motion';
import { successFeedback } from '../../../components/company/feedback';
import { getApiErrorMessage } from '../../../utils/errorHelper';

/** Jeton du lien : dans le fragment (#jeton=…, jamais envoyé au serveur du site), ou dans l'adresse (?jeton=…). */
function tokenFromUrl(params: URLSearchParams): string | null {
    const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('jeton');
    return fromHash || params.get('jeton');
}

/**
 * Lot 15.2 : /entreprise/acces#jeton=… (lien reçu par e-mail). Le jeton part au serveur, qui pose le cookie d'accès,
 * puis il est retiré de l'adresse (historique, partage d'écran) et l'entreprise arrive sur « Nos candidats ».
 * Corrections du 12/12 (A.6) : la page d'erreur explique quoi faire — redemander un lien, ou continuer avec
 * l'accès déjà ouvert sur ce navigateur s'il existe (et jamais de pastille verte au-dessus de l'erreur).
 */
export default function CompanyAccessPage() {
    const { t } = useTranslation();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    // Sans jeton dans l'adresse : erreur d'emblée, aucun appel.
    const [token] = useState(() => tokenFromUrl(params));
    const [state, setState] = useState<'opening' | 'ok' | 'error'>(() => (token ? 'opening' : 'error'));
    const [message, setMessage] = useState<string | null>(null);
    const [company, setCompany] = useState<string | null>(null);
    const started = useRef(false);
    const redirect = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // A.6 : en cas de lien mort, un accès encore valable sur ce navigateur reste une porte d'entrée.
    const { data: existing } = useCompanyAccess(state === 'error');

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        // Le jeton ne reste jamais dans la barre d'adresse.
        window.history.replaceState(window.history.state, '', window.location.pathname);
        if (!token) return;
        openCompanyAccess(token)
            .then(async (access) => {
                // La question « ai-je un accès ? » posée avant le cookie ne doit pas écraser la réponse.
                await queryClient.cancelQueries({ queryKey: COMPANY_ACCESS_KEY });
                queryClient.setQueryData(COMPANY_ACCESS_KEY, access);
                setCompany(access.companyName);
                setState('ok');
                successFeedback(t('company.access_page.ok_title', 'Accès ouvert'));
                redirect.current = setTimeout(() => navigate('/entreprise/candidats', { replace: true }), 1500);
            })
            .catch((err) => {
                setMessage(getApiErrorMessage(err, ''));
                setState('error');
            });
    }, [token, navigate, queryClient, t]);
    useEffect(() => () => clearTimeout(redirect.current), []);

    return (
        <div className="flex min-h-[88svh] items-center bg-[#f5f5f7] px-6 py-32">
            <div className="mx-auto w-full max-w-xl text-center">
                {state === 'opening' && (
                    <div className="space-y-4">
                        <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#3f74ff]" aria-hidden="true" />
                        <p className="text-lg font-bold tracking-tight">{t('company.access_page.opening', 'Ouverture de votre accès…')}</p>
                    </div>
                )}
                {state === 'ok' && (
                    <div>
                        <motion.span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#3f74ff] text-white shadow-lg shadow-[#3f74ff]/30"
                            initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
                            transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                            <Check className="h-9 w-9" strokeWidth={3} aria-hidden="true" />
                        </motion.span>
                        <motion.h1 className="ee-title mt-8" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}>
                            {t('company.access_page.ok_title', 'Accès ouvert')}
                        </motion.h1>
                        <motion.p className="ee-body mt-4 text-[#6e6e73]" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, ease: EASE, delay: 0.3 }}>
                            {t('company.access_page.ok_text', 'Bienvenue {{company}} : les profils complets et les CV sont maintenant visibles sur ce navigateur.', { company: company ?? '' })}
                        </motion.p>
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-8">
                            <Link to="/entreprise/candidats" replace className="ee-btn ee-btn-primary">
                                {t('company.access_page.go', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        </motion.div>
                    </div>
                )}
                {state === 'error' && (
                    <div data-testid="access-link-error">
                        <XCircle className="mx-auto h-12 w-12 text-rose-500" aria-hidden="true" />
                        <h1 className="ee-title mt-6">{t('company.access_page.error_title', 'Ce lien n’est plus valable')}</h1>
                        <p className="ee-body mt-4 text-[#6e6e73]">
                            {message || t('company.access_page.error_text', 'Il a expiré ou a été retiré.')}
                        </p>
                        {existing?.active ? (
                            <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-left shadow-sm" data-testid="existing-access">
                                <p className="flex items-center gap-2 font-bold text-emerald-700">
                                    <BadgeCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                                    {t('company.access_page.existing_title', 'Bonne nouvelle : un accès est déjà ouvert sur ce navigateur.')}
                                </p>
                                <p className="ee-body mt-2 text-[#6e6e73]">
                                    {existing.expiresAt
                                        ? t('company.access_page.existing_text', 'L’accès de {{company}} reste valable jusqu’au {{date}} : vous pouvez continuer sans rien refaire.',
                                            { company: existing.companyName ?? '', date: new Date(existing.expiresAt).toLocaleDateString('fr-FR') })
                                        : t('company.access_page.existing_text_nodate', 'L’accès de {{company}} est toujours actif : vous pouvez continuer sans rien refaire.',
                                            { company: existing.companyName ?? '' })}
                                </p>
                                <Link to="/entreprise/candidats" replace className="ee-btn ee-btn-primary mt-4">
                                    {t('company.access_page.existing_go', 'Continuer avec cet accès')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            </div>
                        ) : (
                            <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-left shadow-sm">
                                <p className="font-bold">{t('company.access_page.renew_title', 'Pour recevoir un nouveau lien')}</p>
                                <p className="ee-body mt-2 text-[#6e6e73]">
                                    {t('company.access_page.renew_text', 'Ouvrez « Nos candidats », choisissez un profil puis « Voir le profil complet » : laissez votre adresse e-mail, un nouveau lien part aussitôt. Votre entreprise est déjà connue : c’est l’affaire d’une minute.')}
                                </p>
                                <Link to="/entreprise/candidats" replace className="ee-btn ee-btn-primary mt-4">
                                    {t('company.access_page.go', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
