import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowRight, BadgeCheck, Check, Loader2, Mail, MailCheck, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { openCompanyAccess, resendCompanyAccess } from '../../../api-s/requests/CompanySpaceRequest';
import { COMPANY_ACCESS_KEY, useCompanyAccess } from '../../../components/company/useCompanyAccess';
import { StarStrip } from '../../../components/company/EeStars';
import { STAR_WORDS } from '../../../components/company/starWords';
import { EASE } from '../../../components/company/motion';
import { errorFeedback, successFeedback, tapFeedback } from '../../../components/company/feedback';
import { fieldClass } from '../../../components/basics/fieldStyles';
import { checkEmail, errorId, serverError } from '../../../components/company/fieldChecks';
import { FieldError, TrapField } from '../../../components/company/formErrors';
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
    // Sans jeton dans l'adresse : formulaire « J'ai déjà un accès » (lot 15.6), aucun appel.
    const [token] = useState(() => tokenFromUrl(params));
    const [state, setState] = useState<'opening' | 'ok' | 'error' | 'resend'>(() => (token ? 'opening' : 'resend'));
    const [message, setMessage] = useState<string | null>(null);
    const [company, setCompany] = useState<string | null>(null);
    const started = useRef(false);
    const redirect = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // A.6 : en cas de lien mort, un accès encore valable sur ce navigateur reste une porte d'entrée.
    const { data: existing } = useCompanyAccess(state === 'error' || state === 'resend');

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
        <>
        <div className="flex min-h-[80svh] items-center bg-[#f5f5f7] px-6 pb-20 pt-16 sm:pt-28">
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
                {state === 'resend' && (
                    <div className="text-left" data-testid="access-resend">
                        <h1 className="ee-title text-center">{t('company.resend.title', 'J’ai déjà un accès')}</h1>
                        <p className="ee-body mt-4 text-center text-[#6e6e73]">
                            {t('company.resend.text', 'Votre lien est perdu ou expiré ? Laissez l’adresse e-mail utilisée pour votre accès : un nouveau lien part aussitôt.')}
                        </p>
                        {existing?.active && (
                            <div className="mt-6 border border-[#e2e4ea] bg-white p-6" data-testid="existing-access">
                                <p className="flex items-center gap-2 font-bold text-emerald-700">
                                    <BadgeCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                                    {t('company.access_page.existing_title', 'Bonne nouvelle : un accès est déjà ouvert sur ce navigateur.')}
                                </p>
                                <Link to="/entreprise/candidats" replace className="ee-btn ee-btn-primary mt-4">
                                    {t('company.access_page.existing_go', 'Continuer avec cet accès')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            </div>
                        )}
                        <ResendForm />
                        <p className="ee-body mt-6 text-center text-[#6e6e73]">
                            {t('company.resend.first_time', 'Pas encore d’accès ?')}{' '}
                            <Link to="/entreprise/candidats" className="font-semibold text-[#2f63ee] underline underline-offset-4">
                                {t('company.access_page.go', 'Voir nos candidats')}
                            </Link>
                        </p>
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
                            <div className="mt-6 border border-[#e2e4ea] bg-white p-6 text-left" data-testid="existing-access">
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
                            <ResendForm />
                        )}
                    </div>
                )}
            </div>
        </div>
        <StarStrip words={STAR_WORDS} />
        </>
    );
}

/**
 * Lot 15.6 (étape 3) : « J'ai déjà un accès » — e-mail seul. La réponse est toujours la même, que l'adresse soit
 * connue ou non (le formulaire ne dit jamais si une adresse a un accès) : d'où un message neutre après l'envoi.
 */
function ResendForm() {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [trap, setTrap] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const openedAt = useRef(0);
    useEffect(() => {
        if (!openedAt.current) openedAt.current = Date.now();
    }, []);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        const check = checkEmail(email);
        setError(check);
        if (check) {
            errorFeedback();
            return;
        }
        setSending(true);
        try {
            await resendCompanyAccess({ email: email.trim(), website: trap, formElapsedMs: Date.now() - openedAt.current });
            setSent(true);
            successFeedback(t('company.resend.sent_title', 'C’est noté'));
        } catch (err) {
            const mapped = serverError(err, t('company.resend.error', 'L’envoi n’a pas abouti. Merci de réessayer.'));
            setError(mapped.message);
            errorFeedback(mapped.message);
        } finally {
            setSending(false);
        }
    };

    if (sent) {
        return (
            <div className="ee-panel mt-6 bg-white p-6 text-left sm:p-8" data-testid="resend-sent" aria-live="polite">
                <p className="flex items-center gap-2 font-bold text-[#1d1d1f]">
                    <MailCheck className="h-5 w-5 shrink-0 text-[#2f63ee]" aria-hidden="true" />
                    {t('company.resend.sent_title', 'C’est noté')}
                </p>
                <p className="ee-body mt-2 text-[#6e6e73]">
                    {t('company.resend.sent_text', 'Si cette adresse correspond à un accès, un nouveau lien vient de partir. Pensez à vérifier vos courriers indésirables.')}
                </p>
            </div>
        );
    }
    return (
        <form onSubmit={submit} className="ee-panel mt-6 bg-white p-6 text-left sm:p-8" noValidate data-testid="resend-form">
            <label htmlFor="renvoi-email" className="block text-sm font-medium text-[#1d1d1f]">
                {t('company.resend.email', 'E-mail de votre accès')} <span className="text-rose-500">*</span>
            </label>
            <div className="group relative mt-1.5">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#2f63ee]">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <input id="renvoi-email" type="email" className={fieldClass(!!error)} value={email} maxLength={254} autoComplete="email"
                    aria-invalid={!!error} aria-describedby={error ? errorId('renvoi-email') : undefined}
                    onChange={(e) => setEmail(e.target.value)} onBlur={() => setError(checkEmail(email))} />
            </div>
            <FieldError id={errorId('renvoi-email')} message={error} />
            <TrapField value={trap} onChange={setTrap} />
            <button type="submit" className="ee-btn ee-btn-primary mt-4" disabled={sending} data-testid="resend-submit">
                {sending ? t('company.access.sending', 'Envoi…') : t('company.resend.submit', 'Recevoir un nouveau lien')}
                {!sending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
        </form>
    );
}
