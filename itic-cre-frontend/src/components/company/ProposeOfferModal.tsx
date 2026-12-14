import { useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'motion/react';
import { Briefcase, CalendarDays, Check, Loader2, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../basics/fieldStyles';
import EeModal, { EeModalHeader } from './EeModal';
import { ErrorSummary, FieldError } from './formErrors';
import { checkStartDate, errorId, serverError, todayIso, useFieldErrors, type FieldErrors } from './fieldChecks';
import { errorFeedback, successFeedback, tapFeedback } from './feedback';
import { proposeCompanyOffer } from '../../api-s/requests/CompanySpaceRequest';

export interface OfferCandidate { id: string; label: string; formation: string }

type Key = 'title' | 'startDate' | 'location';
const ID: Record<Key, string> = { title: 'offer-title', startDate: 'offer-start', location: 'offer-location' };

/**
 * Lot 15.3 : « Proposer une offre à ce candidat » (entreprise avec un accès valable). L'offre est relue par l'équipe :
 * rien n'arrive au candidat avant la validation. Accès expiré ou retiré entre-temps (403) : onAccessLost rouvre le
 * formulaire d'accès. Corrections du 12/12 : messages d'erreur par champ (A.1).
 */
export default function ProposeOfferModal({ slug, candidate, onClose, onAccessLost }: {
    slug: string; candidate: OfferCandidate; onClose: () => void; onAccessLost: () => void;
}) {
    const { t } = useTranslation();
    const [title, setTitle] = useState('');
    const [startDate, setStartDate] = useState('');
    const [location, setLocation] = useState('');
    const [description, setDescription] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);
    const { errors, summaryCount, touch, submitCheck } = useFieldErrors<Key>();

    const allErrors = (): FieldErrors<Key> => ({
        title: title.trim() ? undefined : t('company.offer.err_title', 'Indiquez l’intitulé du poste (exemple : Assistant(e) comptable en alternance)'),
        startDate: checkStartDate(startDate) ?? undefined,
        location: location.trim() ? undefined : t('company.offer.err_location', 'Indiquez la ville ou le code postal du poste'),
    });

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        if (!submitCheck(allErrors(), ['title', 'startDate', 'location'], (f) => ID[f])) {
            errorFeedback();
            return;
        }
        setSending(true);
        setGeneralError(null);
        try {
            await proposeCompanyOffer({
                slug, studentId: candidate.id, title: title.trim(), startDate, location: location.trim(),
                description: description.trim() || undefined,
            });
            successFeedback(t('company.offer.sent_title', 'Offre bien reçue'));
            setSent(true);
        } catch (err) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status === 403) {
                onAccessLost();
                return;
            }
            // 429 sur cette route : plafond d'offres du jour (message spécifique, plus parlant que l'anti-abus générique).
            const message = status === 404
                ? t('company.offer.unavailable', 'Ce profil n’est plus disponible.')
                : status === 429
                    ? t('company.offer.too_many', 'Vous avez déjà proposé plusieurs offres aujourd’hui : réessayez demain, ou contactez le Pôle Entreprises.')
                    : serverError(err, t('company.offer.error', 'Votre offre n’a pas pu être envoyée. Merci de réessayer.')).message;
            setGeneralError(message);
            errorFeedback(message);
        } finally {
            setSending(false);
        }
    };

    const heading = t('company.offer.title', 'Proposer une offre à ce candidat');
    return (
        <EeModal onClose={onClose} label={heading}>
            <EeModalHeader title={heading} onClose={onClose} subtitle={`${candidate.label} · ${candidate.formation}`} />
            {sent ? (
                <div className="flex flex-col items-center gap-3 p-8 text-center" data-testid="offer-sent">
                    <motion.span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3f74ff] text-white"
                        initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                        <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                    </motion.span>
                    <p className="text-lg font-bold tracking-tight">{t('company.offer.sent_title', 'Offre bien reçue')}</p>
                    <p className="text-sm text-[#6e6e73]">
                        {t('company.offer.sent_text', 'L’équipe du Pôle Entreprises la relit. Une fois validée, elle est transmise au candidat et vous recevez un e-mail de confirmation.')}
                    </p>
                    <button type="button" onClick={onClose} className="ee-btn ee-btn-primary mt-2 !text-[15px]">
                        {t('company.request.close', 'Fermer')}
                    </button>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-4 px-6 py-5 sm:px-7" noValidate>
                    <ErrorSummary count={summaryCount} />
                    {generalError && <p className="text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}
                    <p className="rounded-2xl bg-[#f5f5f7] px-4 py-3 text-sm text-[#1d1d1f]">
                        {t('company.offer.intro', 'L’équipe relit votre offre avant de la transmettre : rien n’est envoyé au candidat sans sa validation.')}
                    </p>
                    <Field id={ID.title} label={t('company.access.offer_title', 'Intitulé du poste')} required error={errors.title}>
                        <IconField icon={<Briefcase className="h-4 w-4" />}>
                            <input id={ID.title} className={fieldClass(!!errors.title)} value={title} maxLength={150}
                                aria-invalid={!!errors.title} aria-describedby={errors.title ? errorId(ID.title) : undefined}
                                onChange={(e) => setTitle(e.target.value)}
                                onBlur={() => touch('title', title.trim() ? null : t('company.offer.err_title', 'Indiquez l’intitulé du poste (exemple : Assistant(e) comptable en alternance)'))} />
                        </IconField>
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id={ID.startDate} label={t('company.access.offer_start', 'Date de démarrage')} required error={errors.startDate}>
                            <IconField icon={<CalendarDays className="h-4 w-4" />}>
                                <input id={ID.startDate} type="date" className={fieldClass(!!errors.startDate)} min={todayIso()} value={startDate}
                                    aria-invalid={!!errors.startDate} aria-describedby={errors.startDate ? errorId(ID.startDate) : undefined}
                                    onChange={(e) => setStartDate(e.target.value)} onBlur={() => touch('startDate', checkStartDate(startDate))} />
                            </IconField>
                        </Field>
                        <Field id={ID.location} label={t('company.access.offer_location', 'Lieu')} required error={errors.location}>
                            <IconField icon={<MapPin className="h-4 w-4" />}>
                                <input id={ID.location} className={fieldClass(!!errors.location)} value={location} maxLength={150}
                                    placeholder={t('company.access.offer_location_placeholder', 'Ville ou code postal')}
                                    aria-invalid={!!errors.location} aria-describedby={errors.location ? errorId(ID.location) : undefined}
                                    onChange={(e) => setLocation(e.target.value)}
                                    onBlur={() => touch('location', location.trim() ? null : t('company.offer.err_location', 'Indiquez la ville ou le code postal du poste'))} />
                            </IconField>
                        </Field>
                    </div>
                    <Field id="offer-description" label={t('company.access.offer_description', 'Description (facultatif)')}>
                        <textarea id="offer-description" className={`${fieldClass(false, false)} min-h-[110px]`} value={description} maxLength={3000}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={t('company.access.offer_description_placeholder', 'Missions, profil recherché, rythme…')} />
                    </Field>
                    <button type="submit" disabled={sending}
                        className="ee-btn ee-btn-primary w-full !text-[15px] disabled:opacity-60">
                        {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                        {t('company.offer.submit', 'Envoyer l’offre à l’équipe')}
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
