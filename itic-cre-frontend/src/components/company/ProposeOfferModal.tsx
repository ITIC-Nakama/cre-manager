import { useState } from 'react';
import type { FormEvent } from 'react';
import { Briefcase, CalendarDays, CheckCircle2, Loader2, MapPin, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModalLayer } from '../../hooks/useModalLayer';
import { fieldClass } from '../basics/fieldStyles';
import { proposeCompanyOffer } from '../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../utils/errorHelper';

/** Date du jour au format AAAA-MM-JJ, en heure locale (minimum du champ « date de démarrage »). */
function today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface OfferCandidate { id: string; label: string; formation: string }

/**
 * Lot 15.3 : « Proposer une offre à ce candidat » (entreprise avec un accès valable). L'offre est relue par l'équipe :
 * rien n'arrive au candidat avant la validation. Accès expiré ou retiré entre-temps (403) : onAccessLost rouvre le
 * formulaire d'accès.
 */
export default function ProposeOfferModal({ slug, candidate, onClose, onAccessLost }: {
    slug: string; candidate: OfferCandidate; onClose: () => void; onAccessLost: () => void;
}) {
    const { t } = useTranslation();
    useModalLayer();
    const [title, setTitle] = useState('');
    const [startDate, setStartDate] = useState('');
    const [location, setLocation] = useState('');
    const [description, setDescription] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const valid = title.trim() && startDate && startDate >= today() && location.trim();

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!valid || sending) return;
        setSending(true);
        setError(null);
        try {
            await proposeCompanyOffer({
                slug, studentId: candidate.id, title: title.trim(), startDate, location: location.trim(),
                description: description.trim() || undefined,
            });
            setSent(true);
        } catch (err) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status === 403) {
                onAccessLost();
                return;
            }
            setError(status === 429
                ? t('company.offer.too_many', 'Vous avez déjà proposé plusieurs offres aujourd’hui : réessayez demain, ou contactez le Pôle Entreprises.')
                : status === 404
                    ? t('company.offer.unavailable', 'Ce profil n’est plus disponible.')
                    : getApiErrorMessage(err, t('company.offer.error', 'Votre offre n’a pas pu être envoyée. Merci de réessayer.')));
        } finally {
            setSending(false);
        }
    };

    const heading = t('company.offer.title', 'Proposer une offre à ce candidat');
    return (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 animate-fadeIn"
            role="dialog" aria-modal="true" aria-label={heading}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto animate-scale-up">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{heading}</h2>
                        <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-0.5">{candidate.label} · {candidate.formation}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                {sent ? (
                    <div className="flex flex-col items-center text-center gap-3 p-8" data-testid="offer-sent">
                        <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                        <p className="text-base font-bold text-slate-900 dark:text-white">{t('company.offer.sent_title', 'Offre bien reçue')}</p>
                        <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                            {t('company.offer.sent_text', 'L’équipe du Pôle Entreprises la relit. Une fois validée, elle est transmise au candidat et vous recevez un e-mail de confirmation.')}
                        </p>
                        <button type="button" onClick={onClose}
                            className="mt-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] cursor-pointer">
                            {t('company.request.close', 'Fermer')}
                        </button>
                    </div>
                ) : (
                    <form onSubmit={submit} className="p-5 space-y-4" noValidate>
                        <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
                            {t('company.offer.intro', 'L’équipe relit votre offre avant de la transmettre : rien n’est envoyé au candidat sans sa validation.')}
                        </p>
                        <Field label={t('company.access.offer_title', 'Intitulé du poste')} required>
                            <IconField icon={<Briefcase className="h-4 w-4" />}>
                                <input className={fieldClass(false)} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} required />
                            </IconField>
                        </Field>
                        <div className="grid sm:grid-cols-2 gap-4">
                            <Field label={t('company.access.offer_start', 'Date de démarrage')} required>
                                <IconField icon={<CalendarDays className="h-4 w-4" />}>
                                    <input type="date" className={fieldClass(!!startDate && startDate < today())} min={today()} value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)} required />
                                </IconField>
                            </Field>
                            <Field label={t('company.access.offer_location', 'Lieu')} required>
                                <IconField icon={<MapPin className="h-4 w-4" />}>
                                    <input className={fieldClass(false)} value={location} onChange={(e) => setLocation(e.target.value)} maxLength={150}
                                        placeholder={t('company.access.offer_location_placeholder', 'Ville ou code postal')} required />
                                </IconField>
                            </Field>
                        </div>
                        <Field label={t('company.access.offer_description', 'Description (facultatif)')}>
                            <textarea className={`${fieldClass(false, false)} min-h-[110px]`} value={description} maxLength={3000}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder={t('company.access.offer_description_placeholder', 'Missions, profil recherché, rythme…')} />
                        </Field>
                        {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
                        <button type="submit" disabled={!valid || sending}
                            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                            {t('company.offer.submit', 'Envoyer l’offre à l’équipe')}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

function Field({ label, required = false, children }: { label: string; required?: boolean; children: React.ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {label} {required && <span className="text-rose-500">*</span>}
            </span>
            {children}
        </label>
    );
}

function IconField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="relative group">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#3f74ff] pointer-events-none">{icon}</span>
            {children}
        </div>
    );
}
