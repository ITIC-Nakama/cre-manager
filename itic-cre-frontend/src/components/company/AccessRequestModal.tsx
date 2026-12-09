import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Briefcase, CalendarDays, CheckCircle2, Eye, Loader2, Mail, MapPin, Phone, User, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModalLayer } from '../../hooks/useModalLayer';
import { fieldClass } from '../basics/fieldStyles';
import CompanyNameField from './CompanyNameField';
import { submitCompanyAccess, type CompanyAccessForm, type CompanyMatch } from '../../api-s/requests/CompanySpaceRequest';
import { useCompanyDirectory } from '../../pages/public/entreprise/useCompanyDirectory';
import { getApiErrorMessage } from '../../utils/errorHelper';

type Choice = 'OFFER' | 'PROFILES';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Date du jour au format AAAA-MM-JJ, en heure locale (minimum du champ « date de démarrage »). */
function today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Lot 15.2 : « Voir le profil complet » sans accès. Formulaire court à deux choix, puis lien d'accès par e-mail
 * (sans compte ni mot de passe). Case d'usage des CV obligatoire, mentions d'information, champ piège invisible.
 * Choix A : l'offre part en attente de validation (rien n'est publié avant la relecture de l'équipe).
 */
export default function AccessRequestModal({ slug, retentionMonths, onClose }: { slug?: string | null; retentionMonths?: number; onClose: () => void }) {
    const { t } = useTranslation();
    useModalLayer();
    const { data: directory } = useCompanyDirectory();
    const [choice, setChoice] = useState<Choice | null>(null);
    const [company, setCompany] = useState('');
    const [siret, setSiret] = useState('');
    const [found, setFound] = useState<CompanyMatch | null>(null);
    const [contactName, setContactName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [offerTitle, setOfferTitle] = useState('');
    const [offerProgramSlug, setOfferProgramSlug] = useState(slug ?? '');
    const [offerStartDate, setOfferStartDate] = useState('');
    const [offerLocation, setOfferLocation] = useState('');
    const [offerDescription, setOfferDescription] = useState('');
    const [terms, setTerms] = useState(false);
    const [website, setWebsite] = useState('');
    const [sending, setSending] = useState(false);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const programs = useMemo(() => (directory?.levels ?? []).flatMap((l) => l.domains.flatMap((d) => d.programs)), [directory]);
    const siretOk = siret.replace(/\s/g, '') === '' || /^\d{14}$/.test(siret.replace(/\s/g, ''));
    const offerOk = choice !== 'OFFER' || (offerTitle.trim() && offerProgramSlug && offerStartDate && offerStartDate >= today()
        && offerLocation.trim());
    const valid = !!choice && company.trim() && contactName.trim() && EMAIL.test(email.trim()) && siretOk && offerOk && terms;

    const pick = (m: CompanyMatch) => {
        setFound(m);
        setSiret(m.siret ?? '');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!valid || sending || !choice) return;
        setSending(true);
        setError(null);
        const form: CompanyAccessForm = {
            choice, company: company.trim(), contactName: contactName.trim(), email: email.trim(), phone: phone.trim() || undefined,
            siret: siret.replace(/\s/g, '') || undefined, termsAccepted: terms, website,
            // Effectif, NAF et IDCC : seulement s'ils viennent de la suggestion choisie (même nom).
            ...(found && found.name === company.trim() ? {
                headcount: found.headcount ?? undefined, nafCode: found.nafCode ?? undefined, idcc: found.idcc ?? undefined,
            } : {}),
            ...(choice === 'OFFER' ? {
                offerTitle: offerTitle.trim(), offerProgramSlug, offerStartDate, offerLocation: offerLocation.trim(),
                offerDescription: offerDescription.trim() || undefined,
            } : {}),
        };
        try {
            await submitCompanyAccess(form);
            setSentTo(email.trim());
        } catch (err) {
            setError(getApiErrorMessage(err, t('company.access.error', 'Votre demande n’a pas pu être envoyée. Merci de réessayer.')));
        } finally {
            setSending(false);
        }
    };

    const title = t('company.access.title', 'Voir les profils complets');
    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 animate-fadeIn"
            role="dialog" aria-modal="true" aria-label={title}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto animate-scale-up">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
                        <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-0.5">
                            {t('company.access.subtitle', 'Un formulaire court, puis un lien d’accès par e-mail : ni compte ni mot de passe.')}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {sentTo ? (
                    <div className="flex flex-col items-center text-center gap-3 p-8" data-testid="access-sent">
                        <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                        <p className="text-base font-bold text-slate-900 dark:text-white">{t('company.access.sent_title', 'Vérifiez votre boîte mail')}</p>
                        <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                            {t('company.access.sent_text', 'Nous avons envoyé un lien d’accès à {{email}}. Il ouvre les profils complets et les CV, sans compte ni mot de passe.', { email: sentTo })}
                        </p>
                        {choice === 'OFFER' && (
                            <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                                {t('company.access.sent_offer', 'Votre offre est bien reçue : l’équipe du Pôle Entreprises la relit avant toute publication.')}
                            </p>
                        )}
                        <button type="button" onClick={onClose}
                            className="mt-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] cursor-pointer">
                            {t('company.request.close', 'Fermer')}
                        </button>
                    </div>
                ) : !choice ? (
                    <div className="p-5 grid gap-3 sm:grid-cols-2">
                        <ChoiceButton icon={<Briefcase className="h-6 w-6" />} onClick={() => setChoice('OFFER')}
                            title={t('company.access.choice_offer', 'J’ai un poste à pourvoir')}
                            text={t('company.access.choice_offer_text', 'Décrivez le poste en quatre champs : l’équipe le relit et le propose aux étudiants de la formation.')} />
                        <ChoiceButton icon={<Eye className="h-6 w-6" />} onClick={() => setChoice('PROFILES')}
                            title={t('company.access.choice_profiles', 'Je veux juste voir les profils')}
                            text={t('company.access.choice_profiles_text', 'Votre entreprise et vos coordonnées suffisent.')} />
                    </div>
                ) : (
                    <form onSubmit={submit} className="p-5 space-y-4" noValidate>
                        <button type="button" onClick={() => setChoice(null)}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-[#3f74ff] cursor-pointer">
                            <ArrowLeft className="h-4 w-4" />
                            {choice === 'OFFER' ? t('company.access.choice_offer', 'J’ai un poste à pourvoir') : t('company.access.choice_profiles', 'Je veux juste voir les profils')}
                        </button>

                        {choice === 'OFFER' && (
                            <fieldset className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                                <legend className="px-1 text-sm font-bold text-slate-800 dark:text-slate-100">{t('company.access.offer_legend', 'Le poste')}</legend>
                                <Field label={t('company.access.offer_title', 'Intitulé du poste')} required>
                                    <IconField icon={<Briefcase className="h-4 w-4" />}>
                                        <input className={fieldClass(false)} value={offerTitle} onChange={(e) => setOfferTitle(e.target.value)} maxLength={150} required />
                                    </IconField>
                                </Field>
                                <Field label={t('company.access.offer_program', 'Formation visée')} required>
                                    <select className={fieldClass(false, false)} value={offerProgramSlug} onChange={(e) => setOfferProgramSlug(e.target.value)} required>
                                        <option value="">{t('company.access.offer_program_choose', 'Choisir une formation')}</option>
                                        {programs.map((p) => <option key={p.slug} value={p.slug}>{p.displayName}</option>)}
                                    </select>
                                </Field>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <Field label={t('company.access.offer_start', 'Date de démarrage')} required>
                                        <IconField icon={<CalendarDays className="h-4 w-4" />}>
                                            <input type="date" className={fieldClass(!!offerStartDate && offerStartDate < today())} min={today()} value={offerStartDate}
                                                onChange={(e) => setOfferStartDate(e.target.value)} required />
                                        </IconField>
                                    </Field>
                                    <Field label={t('company.access.offer_location', 'Lieu')} required>
                                        <IconField icon={<MapPin className="h-4 w-4" />}>
                                            <input className={fieldClass(false)} value={offerLocation} onChange={(e) => setOfferLocation(e.target.value)} maxLength={150}
                                                placeholder={t('company.access.offer_location_placeholder', 'Ville ou code postal')} required />
                                        </IconField>
                                    </Field>
                                </div>
                                <Field label={t('company.access.offer_description', 'Description (facultatif)')}>
                                    <textarea className={`${fieldClass(false, false)} min-h-[96px]`} value={offerDescription} maxLength={3000}
                                        onChange={(e) => setOfferDescription(e.target.value)} data-testid="offer-description"
                                        placeholder={t('company.access.offer_description_placeholder', 'Missions, profil recherché, rythme…')} />
                                </Field>
                            </fieldset>
                        )}

                        <Field label={t('company.request.company', 'Entreprise')} required>
                            <CompanyNameField id="access-company" value={company} onChange={(v) => { setCompany(v); if (found && v !== found.name) setFound(null); }} onPick={pick} />
                        </Field>
                        {found && found.name === company.trim() && (found.headcount || found.nafCode) && (
                            <p className="text-xs text-slate-500 dark:text-[#9aa0a6] -mt-2" data-testid="company-found">
                                {[found.city, found.headcount, found.nafCode ? `NAF ${found.nafCode}` : null, found.idcc ? `IDCC ${found.idcc}` : null].filter(Boolean).join(' · ')}
                            </p>
                        )}
                        <Field label={t('company.access.siret', 'SIRET (facultatif)')}>
                            <input className={fieldClass(!siretOk, false)} value={siret} onChange={(e) => setSiret(e.target.value)} maxLength={20} inputMode="numeric"
                                placeholder={t('company.access.siret_placeholder', '14 chiffres')} />
                        </Field>
                        <Field label={t('company.request.name', 'Nom')} required>
                            <IconField icon={<User className="h-4 w-4" />}>
                                <input className={fieldClass(false)} value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={150} autoComplete="name" required />
                            </IconField>
                        </Field>
                        <div className="grid sm:grid-cols-2 gap-4">
                            <Field label={t('company.access.email', 'E-mail professionnel')} required>
                                <IconField icon={<Mail className="h-4 w-4" />}>
                                    <input type="email" className={fieldClass(false)} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" required />
                                </IconField>
                            </Field>
                            <Field label={t('company.request.phone', 'Téléphone (facultatif)')}>
                                <IconField icon={<Phone className="h-4 w-4" />}>
                                    <input type="tel" className={fieldClass(false)} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} autoComplete="tel" />
                                </IconField>
                            </Field>
                        </div>
                        {/* Piège à robots : invisible et hors du parcours clavier. */}
                        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
                            <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
                        </div>
                        <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#3f74ff] shrink-0" checked={terms} onChange={(e) => setTerms(e.target.checked)}
                                data-testid="terms" />
                            <span>
                                {t('company.access.terms', 'J’utilise les CV uniquement pour recruter des étudiants d’ITIC Paris. Le contrat se fait avec l’école, exclusivement pour les candidats qu’elle me présente.')}
                                <span className="text-rose-500"> *</span>
                            </span>
                        </label>
                        <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
                            {t('company.access.privacy', 'ITIC Paris utilise ces informations pour vous donner accès aux profils et suivre vos demandes. Les profils et CV que vous ouvrez sont enregistrés. Vos informations sont effacées après {{months}} mois sans visite, ou plus tôt sur simple demande.', { months: retentionMonths ?? 12 })}{' '}
                            <Link to="/privacy" target="_blank" className="font-semibold text-[#3f74ff] hover:underline">
                                {t('company.access.privacy_link', 'Politique de confidentialité')}
                            </Link>
                        </p>
                        {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
                        <button type="submit" disabled={!valid || sending}
                            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                            {t('company.access.submit', 'Recevoir mon lien d’accès')}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

function ChoiceButton({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick}
            className="flex flex-col items-start gap-2 text-left p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-[#3f74ff] hover:bg-[#3f74ff]/5 cursor-pointer">
            <span className="text-[#3f74ff]">{icon}</span>
            <span className="font-bold text-slate-900 dark:text-white">{title}</span>
            <span className="text-sm text-slate-500 dark:text-[#9aa0a6]">{text}</span>
        </button>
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
