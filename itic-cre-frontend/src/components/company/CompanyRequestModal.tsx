import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'motion/react';
import { Building2, Check, Loader2, Mail, Phone, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../basics/fieldStyles';
import EeModal, { EeModalHeader } from './EeModal';
import { ErrorSummary, FieldError, TrapField } from './formErrors';
import { checkCompany, checkContactName, checkEmail, checkPhone, errorId, serverError, useFieldErrors, type FieldErrors } from './fieldChecks';
import { errorFeedback, successFeedback, tapFeedback } from './feedback';
import { submitCompanyRequest } from '../../api-s/requests/CompanySpaceRequest';
import { useCompanyAccess } from './useCompanyAccess';

/** Profil choisi depuis le profil complet (lot 15.2 : le nom n'est connu qu'avec un accès). */
export interface InterestedCandidate { id: string; name: string; formation: string }

interface Props {
    /** Profil choisi (« Ce profil m'intéresse ») ; absent : « Contactez-nous ». */
    candidate?: InterestedCandidate | null;
    slug?: string | null;
    /** Lot 15.8 : message de départ (« Le Pôle Entreprises cherche pour vous » depuis une recherche sans résultat). */
    initialMessage?: string;
    onClose: () => void;
}

type Key = 'company' | 'contactName' | 'email' | 'phone' | 'message';
const ID: Record<Key, string> = {
    company: 'request-company', contactName: 'request-name', email: 'request-email', phone: 'request-phone', message: 'request-message',
};

/**
 * Demande d'une entreprise (vouvoiement). Lot 15.2 : avec un accès, entreprise, nom, e-mail et téléphone se
 * remplissent tout seuls (modifiables). Corrections du 12/12 : messages d'erreur par champ (A.1), piège à robots
 * insensible au remplissage automatique + durée de saisie (A.2).
 */
export default function CompanyRequestModal({ candidate, slug, initialMessage, onClose }: Props) {
    const { t } = useTranslation();
    const { data: access } = useCompanyAccess();
    const known = access?.active ? access : null;
    const [company, setCompany] = useState(known?.companyName ?? '');
    const [contactName, setContactName] = useState(known?.contactName ?? '');
    const [email, setEmail] = useState(known?.email ?? '');
    const [phone, setPhone] = useState(known?.phone ?? '');
    const [prefilled, setPrefilled] = useState(!!known);
    // L'accès peut arriver après l'ouverture (requête en cours) : préremplissage une seule fois, sans écraser la saisie.
    if (known && !prefilled) {
        setPrefilled(true);
        if (!company) setCompany(known.companyName ?? '');
        if (!contactName) setContactName(known.contactName ?? '');
        if (!email) setEmail(known.email ?? '');
        if (!phone) setPhone(known.phone ?? '');
    }
    const [message, setMessage] = useState(candidate
        ? t('company.request.default_message', 'Bonjour, le profil de {{name}} ({{formation}}) nous intéresse. Pouvez-vous nous mettre en relation ?',
            { name: candidate.name, formation: candidate.formation })
        : initialMessage ?? '');
    const [trap, setTrap] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);
    // Durée de remplissage (A.2) : mesurée depuis l'ouverture de la fenêtre, posée hors rendu.
    const openedAt = useRef(0);
    useEffect(() => {
        if (!openedAt.current) openedAt.current = Date.now();
    }, []);
    const { errors, summaryCount, touch, submitCheck } = useFieldErrors<Key>();

    const allErrors = (): FieldErrors<Key> => ({
        company: checkCompany(company) ?? undefined,
        contactName: checkContactName(contactName) ?? undefined,
        email: checkEmail(email) ?? undefined,
        phone: checkPhone(phone) ?? undefined,
        message: message.trim() ? undefined : t('company.request.err_message', 'Écrivez votre message : il part tel quel au Pôle Entreprises'),
    });

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        if (!submitCheck(allErrors(), ['company', 'contactName', 'email', 'phone', 'message'], (f) => ID[f])) {
            errorFeedback();
            return;
        }
        setSending(true);
        setGeneralError(null);
        try {
            await submitCompanyRequest({
                slug: slug ?? null, candidateId: candidate?.id ?? null, company, contactName, email,
                phone: phone || undefined, message, website: trap, formElapsedMs: Date.now() - openedAt.current,
            });
            successFeedback(t('company.request.sent_title', 'Merci, votre demande est envoyée'));
            setSent(true);
        } catch (err) {
            const mapped = serverError(err, t('company.request.error', 'Votre demande n’a pas pu être envoyée. Merci de réessayer.'));
            setGeneralError(mapped.message);
            errorFeedback(mapped.message);
        } finally {
            setSending(false);
        }
    };

    const title = candidate
        ? t('company.request.title_candidate', 'Ce profil m’intéresse')
        : t('company.request.title_contact', 'Contactez-nous');

    return (
        <EeModal onClose={onClose} label={title}>
            <EeModalHeader title={title} onClose={onClose}
                subtitle={candidate ? `${candidate.name} · ${candidate.formation}` : undefined} />

            {sent ? (
                <div className="flex flex-col items-center gap-3 p-8 text-center">
                    <motion.span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3f74ff] text-white"
                        initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                        <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                    </motion.span>
                    <p className="text-lg font-bold tracking-tight">{t('company.request.sent_title', 'Merci, votre demande est envoyée')}</p>
                    <p className="text-sm text-[#6e6e73]">
                        {t('company.request.sent_text', 'L’équipe du Pôle Entreprises vous recontacte rapidement.')}
                    </p>
                    <button type="button" onClick={onClose} className="ee-btn ee-btn-primary mt-2 !text-[15px]">
                        {t('company.request.close', 'Fermer')}
                    </button>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-4 px-6 py-5 sm:px-7" noValidate>
                    <ErrorSummary count={summaryCount} />
                    {generalError && <p className="text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}
                    <Field id={ID.company} label={t('company.request.company', 'Entreprise')} required error={errors.company}>
                        <IconField icon={<Building2 className="h-4 w-4" />}>
                            <input id={ID.company} className={fieldClass(!!errors.company)} value={company} maxLength={150} autoComplete="organization"
                                aria-invalid={!!errors.company} aria-describedby={errors.company ? errorId(ID.company) : undefined}
                                onChange={(e) => setCompany(e.target.value)} onBlur={() => touch('company', checkCompany(company))} />
                        </IconField>
                    </Field>
                    <Field id={ID.contactName} label={t('company.request.name', 'Nom')} required error={errors.contactName}>
                        <IconField icon={<User className="h-4 w-4" />}>
                            <input id={ID.contactName} className={fieldClass(!!errors.contactName)} value={contactName} maxLength={150} autoComplete="name"
                                aria-invalid={!!errors.contactName} aria-describedby={errors.contactName ? errorId(ID.contactName) : undefined}
                                onChange={(e) => setContactName(e.target.value)} onBlur={() => touch('contactName', checkContactName(contactName))} />
                        </IconField>
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id={ID.email} label={t('company.request.email', 'E-mail')} required error={errors.email}>
                            <IconField icon={<Mail className="h-4 w-4" />}>
                                <input id={ID.email} type="email" className={fieldClass(!!errors.email)} value={email} maxLength={254} autoComplete="email"
                                    aria-invalid={!!errors.email} aria-describedby={errors.email ? errorId(ID.email) : undefined}
                                    onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email', checkEmail(email))} />
                            </IconField>
                        </Field>
                        <Field id={ID.phone} label={t('company.request.phone', 'Téléphone (facultatif)')} error={errors.phone}>
                            <IconField icon={<Phone className="h-4 w-4" />}>
                                <input id={ID.phone} type="tel" className={fieldClass(!!errors.phone)} value={phone} maxLength={30} autoComplete="tel"
                                    aria-invalid={!!errors.phone} aria-describedby={errors.phone ? errorId(ID.phone) : undefined}
                                    onChange={(e) => setPhone(e.target.value)} onBlur={() => touch('phone', checkPhone(phone))} />
                            </IconField>
                        </Field>
                    </div>
                    <Field id={ID.message} label={t('company.request.message', 'Message')} required error={errors.message}>
                        <textarea id={ID.message} className={`${fieldClass(!!errors.message, false)} min-h-28 resize-y`} value={message} maxLength={2000}
                            aria-invalid={!!errors.message} aria-describedby={errors.message ? errorId(ID.message) : undefined}
                            onChange={(e) => setMessage(e.target.value)}
                            onBlur={() => touch('message', message.trim() ? null : t('company.request.err_message', 'Écrivez votre message : il part tel quel au Pôle Entreprises'))} />
                    </Field>
                    <TrapField value={trap} onChange={setTrap} />
                    <p className="text-xs text-[#86868b]">
                        {t('company.request.privacy', 'Vos coordonnées servent uniquement à vous recontacter. Elles sont supprimées un an après votre demande.')}
                    </p>
                    <button type="submit" disabled={sending}
                        className="ee-btn ee-btn-primary w-full !text-[15px] disabled:opacity-60">
                        {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                        {t('company.request.submit', 'Envoyer ma demande')}
                    </button>
                </form>
            )}
        </EeModal>
    );
}

function Field({ id, label, required = false, error, children }: {
    id: string; label: string; required?: boolean; error?: string | null; children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-[#1d1d1f]">
                {label} {required && <span className="text-rose-500">*</span>}
            </label>
            {children}
            <FieldError id={errorId(id)} message={error} />
        </div>
    );
}

function IconField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="group relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#3f74ff]">{icon}</span>
            {children}
        </div>
    );
}
