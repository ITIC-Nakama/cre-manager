import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Briefcase, CalendarDays, Eye, Loader2, Mail, MapPin, Phone, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../basics/fieldStyles';
import CompanyNameField from './CompanyNameField';
import EeModal, { EeConfirm, EeModalHeader } from './EeModal';
import { ErrorSummary, FieldError, TrapField } from './formErrors';
import {
    checkCompany, checkContactName, checkEmail, checkPhone, checkSiret, checkStartDate, checkTerms,
    errorId, focusField, serverError, todayIso, useFieldErrors, type FieldErrors,
} from './fieldChecks';
import { errorFeedback, successFeedback, tapFeedback } from './feedback';
import { EASE } from './motion';
import { submitCompanyAccess, type CompanyAccessForm, type CompanyMatch } from '../../api-s/requests/CompanySpaceRequest';
import { useCompanyDirectory } from '../../pages/public/entreprise/useCompanyDirectory';

type Choice = 'OFFER' | 'PROFILES';
type Key = 'offerTitle' | 'offerProgramSlug' | 'offerStartDate' | 'offerLocation'
    | 'company' | 'siret' | 'contactName' | 'email' | 'phone' | 'terms';

/** Identifiants des champs (focus et `aria-describedby`). */
const ID: Record<Key, string> = {
    offerTitle: 'access-offer-title', offerProgramSlug: 'access-offer-program', offerStartDate: 'access-offer-start',
    offerLocation: 'access-offer-location', company: 'access-company', siret: 'access-siret',
    contactName: 'access-name', email: 'access-email', phone: 'access-phone', terms: 'access-terms',
};

/**
 * Lot 15.2 → 15.5 : « Voir le profil complet » sans accès. Formulaire en trois étapes (besoin → entreprise →
 * coordonnées), barre de progression, récapitulatif à vérifier avant envoi, puis lien d'accès par e-mail (sans
 * compte ni mot de passe). Corrections du 12/12 : messages d'erreur par champ (A.1), piège à robots insensible au
 * remplissage automatique + durée de saisie (A.2), boutons de choix nommés (A.3).
 */
export default function AccessRequestModal({ slug, retentionMonths, onClose }: { slug?: string | null; retentionMonths?: number; onClose: () => void }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { data: directory } = useCompanyDirectory();
    const [step, setStep] = useState(1);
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
    const [trap, setTrap] = useState('');
    const [recapOpen, setRecapOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);
    // Durée de remplissage (A.2) : mesurée depuis l'ouverture de la fenêtre, posée hors rendu.
    const openedAt = useRef(0);
    useEffect(() => {
        if (!openedAt.current) openedAt.current = Date.now();
    }, []);
    const { errors, summaryCount, touch, submitCheck, reset } = useFieldErrors<Key>();

    const programs = useMemo(() => (directory?.levels ?? []).flatMap((l) => l.domains.flatMap((d) => d.programs)), [directory]);

    // ─── Vérifications de chaque étape (A.1 : le bouton reste cliquable, les messages guident) ───
    const step1Errors = (): FieldErrors<Key> => choice !== 'OFFER' ? {} : {
        offerTitle: offerTitle.trim() ? undefined : t('company.access.err_offer_title', 'Indiquez l’intitulé du poste (exemple : Assistant(e) comptable en alternance)'),
        offerProgramSlug: offerProgramSlug ? undefined : t('company.access.err_offer_program', 'Choisissez la formation visée dans la liste'),
        offerStartDate: checkStartDate(offerStartDate) ?? undefined,
        offerLocation: offerLocation.trim() ? undefined : t('company.access.err_offer_location', 'Indiquez la ville ou le code postal du poste'),
    };
    const step2Errors = (): FieldErrors<Key> => ({
        company: checkCompany(company) ?? undefined,
        siret: checkSiret(siret) ?? undefined,
    });
    const step3Errors = (): FieldErrors<Key> => ({
        contactName: checkContactName(contactName) ?? undefined,
        email: checkEmail(email) ?? undefined,
        phone: checkPhone(phone) ?? undefined,
        terms: checkTerms(terms) ?? undefined,
    });

    const goTo = (next: number) => {
        reset();
        setStep(next);
    };
    const continueFrom = (current: number) => {
        tapFeedback();
        const all = current === 1 ? step1Errors() : current === 2 ? step2Errors() : step3Errors();
        const order: Key[] = current === 1
            ? ['offerTitle', 'offerProgramSlug', 'offerStartDate', 'offerLocation']
            : current === 2 ? ['company', 'siret'] : ['contactName', 'email', 'phone', 'terms'];
        if (!submitCheck(all, order, (f) => ID[f])) {
            errorFeedback();
            return;
        }
        if (current < 3) goTo(current + 1);
        else setRecapOpen(true);
    };

    const pick = (m: CompanyMatch) => {
        setFound(m);
        setSiret(m.siret ?? '');
        touch('company', null);
        touch('siret', null);
    };

    const choose = (c: Choice) => {
        tapFeedback();
        setChoice(c);
        reset();
        if (c === 'PROFILES') goTo(2);
    };

    const submit = async () => {
        if (sending || !choice) return;
        setSending(true);
        setGeneralError(null);
        const form: CompanyAccessForm = {
            choice, company: company.trim(), contactName: contactName.trim(), email: email.trim(), phone: phone.trim() || undefined,
            siret: siret.replace(/\s/g, '') || undefined, termsAccepted: terms, website: trap,
            formElapsedMs: Date.now() - openedAt.current,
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
            successFeedback(t('company.access.sent_title', 'Vérifiez votre boîte mail'));
            onClose();
            navigate('/entreprise/merci', { state: { email: email.trim(), offerSent: choice === 'OFFER' } });
        } catch (err) {
            setRecapOpen(false);
            // Erreur reliée au bon champ quand c'est possible (A.1) : retour à l'étape du champ fautif.
            const mapped = serverError(err, t('company.access.error', 'Votre demande n’a pas pu être envoyée. Merci de réessayer.'));
            if (mapped.field === 'siret') {
                setStep(2);
                touch('siret', mapped.message);
                focusField(ID.siret);
            } else if (mapped.field === 'terms') {
                setStep(3);
                touch('terms', mapped.message);
                focusField(ID.terms);
            } else {
                setGeneralError(mapped.message);
            }
            errorFeedback(mapped.message);
        } finally {
            setSending(false);
        }
    };
    const onFormSubmit = (e: FormEvent) => {
        e.preventDefault();
        continueFrom(step);
    };

    const title = t('company.access.title', 'Voir les profils complets');
    const stepLabels = [
        t('company.access.step_need', 'Votre besoin'),
        t('company.access.step_company', 'Votre entreprise'),
        t('company.access.step_contact', 'Vos coordonnées'),
    ];
    const programLabel = programs.find((p) => p.slug === offerProgramSlug)?.displayName ?? '';

    return (
        <EeModal onClose={onClose} label={title} size="lg">
            <EeModalHeader title={title} onClose={onClose}
                subtitle={t('company.access.subtitle', 'Un formulaire court, puis un lien d’accès par e-mail : ni compte ni mot de passe.')} />

            {/* ─── Barre de progression ─────────────────────────────────────────── */}
            <div className="px-6 pt-5 sm:px-7">
                <ol className="flex items-center gap-2" aria-label={t('company.access.progress', 'Progression de la demande')}>
                    {stepLabels.map((label, i) => (
                        <li key={label} className="flex-1" aria-current={step === i + 1 ? 'step' : undefined}>
                            <span className={`block text-[11px] font-bold uppercase tracking-wide ${step >= i + 1 ? 'text-[#3f74ff]' : 'text-[#a1a1a6]'}`}>
                                {i + 1}. {label}
                            </span>
                            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#e8e8ed]">
                                <motion.span className="block h-full bg-[#3f74ff]" initial={false}
                                    animate={{ width: step > i ? '100%' : '0%' }} transition={{ duration: 0.45, ease: EASE }} />
                            </span>
                        </li>
                    ))}
                </ol>
            </div>

            <form onSubmit={onFormSubmit} className="space-y-4 px-6 py-5 sm:px-7" noValidate>
                <ErrorSummary count={summaryCount} />
                {generalError && <p className="text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}

                <AnimatePresence mode="wait" initial={false}>
                    {/* ─── Étape 1 : le besoin ─────────────────────────────────────── */}
                    {step === 1 && (
                        <motion.div key="s1" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}
                            transition={{ duration: 0.25, ease: EASE }} className="space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <ChoiceTile icon={<Briefcase className="h-6 w-6" aria-hidden="true" />} selected={choice === 'OFFER'} onClick={() => choose('OFFER')}
                                    title={t('company.access.choice_offer', 'J’ai un poste à pourvoir')}
                                    text={t('company.access.choice_offer_text', 'Décrivez le poste en quatre champs : l’équipe le relit et le propose aux étudiants de la formation.')} />
                                <ChoiceTile icon={<Eye className="h-6 w-6" aria-hidden="true" />} selected={choice === 'PROFILES'} onClick={() => choose('PROFILES')}
                                    title={t('company.access.choice_profiles', 'Je veux juste voir les profils')}
                                    text={t('company.access.choice_profiles_text', 'Votre entreprise et vos coordonnées suffisent.')} />
                            </div>
                            {choice === 'OFFER' && (
                                <fieldset className="space-y-4 rounded-2xl bg-[#f5f5f7] p-4">
                                    <legend className="sr-only">{t('company.access.offer_legend', 'Le poste')}</legend>
                                    <Field id={ID.offerTitle} label={t('company.access.offer_title', 'Intitulé du poste')} required error={errors.offerTitle}>
                                        <IconField icon={<Briefcase className="h-4 w-4" />}>
                                            <input id={ID.offerTitle} className={fieldClass(!!errors.offerTitle)} value={offerTitle} maxLength={150}
                                                aria-invalid={!!errors.offerTitle} aria-describedby={errors.offerTitle ? errorId(ID.offerTitle) : undefined}
                                                onChange={(e) => setOfferTitle(e.target.value)}
                                                onBlur={() => touch('offerTitle', offerTitle.trim() ? null : t('company.access.err_offer_title', 'Indiquez l’intitulé du poste (exemple : Assistant(e) comptable en alternance)'))} />
                                        </IconField>
                                    </Field>
                                    <Field id={ID.offerProgramSlug} label={t('company.access.offer_program', 'Formation visée')} required error={errors.offerProgramSlug}>
                                        <select id={ID.offerProgramSlug} className={fieldClass(!!errors.offerProgramSlug, false)} value={offerProgramSlug}
                                            aria-invalid={!!errors.offerProgramSlug} aria-describedby={errors.offerProgramSlug ? errorId(ID.offerProgramSlug) : undefined}
                                            onChange={(e) => { setOfferProgramSlug(e.target.value); touch('offerProgramSlug', null); }}>
                                            <option value="">{t('company.access.offer_program_choose', 'Choisir une formation')}</option>
                                            {programs.map((p) => <option key={p.slug} value={p.slug}>{p.displayName}</option>)}
                                        </select>
                                    </Field>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field id={ID.offerStartDate} label={t('company.access.offer_start', 'Date de démarrage')} required error={errors.offerStartDate}>
                                            <IconField icon={<CalendarDays className="h-4 w-4" />}>
                                                <input id={ID.offerStartDate} type="date" className={fieldClass(!!errors.offerStartDate)} min={todayIso()} value={offerStartDate}
                                                    aria-invalid={!!errors.offerStartDate} aria-describedby={errors.offerStartDate ? errorId(ID.offerStartDate) : undefined}
                                                    onChange={(e) => setOfferStartDate(e.target.value)}
                                                    onBlur={() => touch('offerStartDate', checkStartDate(offerStartDate))} />
                                            </IconField>
                                        </Field>
                                        <Field id={ID.offerLocation} label={t('company.access.offer_location', 'Lieu')} required error={errors.offerLocation}>
                                            <IconField icon={<MapPin className="h-4 w-4" />}>
                                                <input id={ID.offerLocation} className={fieldClass(!!errors.offerLocation)} value={offerLocation} maxLength={150}
                                                    placeholder={t('company.access.offer_location_placeholder', 'Ville ou code postal')}
                                                    aria-invalid={!!errors.offerLocation} aria-describedby={errors.offerLocation ? errorId(ID.offerLocation) : undefined}
                                                    onChange={(e) => setOfferLocation(e.target.value)}
                                                    onBlur={() => touch('offerLocation', offerLocation.trim() ? null : t('company.access.err_offer_location', 'Indiquez la ville ou le code postal du poste'))} />
                                            </IconField>
                                        </Field>
                                    </div>
                                    <Field id="access-offer-description" label={t('company.access.offer_description', 'Description (facultatif)')}>
                                        <textarea id="access-offer-description" className={`${fieldClass(false, false)} min-h-[96px]`} value={offerDescription} maxLength={3000}
                                            onChange={(e) => setOfferDescription(e.target.value)} data-testid="offer-description"
                                            placeholder={t('company.access.offer_description_placeholder', 'Missions, profil recherché, rythme…')} />
                                    </Field>
                                </fieldset>
                            )}
                            {choice && (
                                <StepNav nextLabel={t('company.access.next', 'Continuer')} />
                            )}
                        </motion.div>
                    )}

                    {/* ─── Étape 2 : l'entreprise ──────────────────────────────────── */}
                    {step === 2 && (
                        <motion.div key="s2" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}
                            transition={{ duration: 0.25, ease: EASE }} className="space-y-4">
                            <Field id={ID.company} label={t('company.request.company', 'Entreprise')} required error={errors.company}>
                                <CompanyNameField id={ID.company} value={company}
                                    invalid={!!errors.company} describedBy={errors.company ? errorId(ID.company) : undefined}
                                    onChange={(v) => {
                                        setCompany(v);
                                        if (found && v !== found.name) setFound(null);
                                        // Erreur déjà affichée : elle se met à jour (et disparaît) au fil de la frappe.
                                        if (errors.company) touch('company', checkCompany(v));
                                    }} onPick={pick} />
                            </Field>
                            {found && found.name === company.trim() && (found.headcount || found.nafCode) && (
                                <p className="-mt-2 text-xs text-[#6e6e73]" data-testid="company-found">
                                    {[found.city, found.headcount, found.nafCode ? `NAF ${found.nafCode}` : null, found.idcc ? `IDCC ${found.idcc}` : null].filter(Boolean).join(' · ')}
                                </p>
                            )}
                            <Field id={ID.siret} label={t('company.access.siret', 'SIRET (facultatif)')} error={errors.siret}>
                                <input id={ID.siret} className={fieldClass(!!errors.siret, false)} value={siret} maxLength={20} inputMode="numeric"
                                    placeholder={t('company.access.siret_placeholder', '14 chiffres')}
                                    aria-invalid={!!errors.siret} aria-describedby={errors.siret ? errorId(ID.siret) : undefined}
                                    onChange={(e) => setSiret(e.target.value)} onBlur={() => touch('siret', checkSiret(siret))} />
                            </Field>
                            <StepNav onBack={() => goTo(1)} backLabel={t('company.access.back', 'Retour')} nextLabel={t('company.access.next', 'Continuer')} />
                        </motion.div>
                    )}

                    {/* ─── Étape 3 : les coordonnées ───────────────────────────────── */}
                    {step === 3 && (
                        <motion.div key="s3" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}
                            transition={{ duration: 0.25, ease: EASE }} className="space-y-4">
                            <Field id={ID.contactName} label={t('company.request.name', 'Nom')} required error={errors.contactName}>
                                <IconField icon={<User className="h-4 w-4" />}>
                                    <input id={ID.contactName} className={fieldClass(!!errors.contactName)} value={contactName} maxLength={150} autoComplete="name"
                                        aria-invalid={!!errors.contactName} aria-describedby={errors.contactName ? errorId(ID.contactName) : undefined}
                                        onChange={(e) => setContactName(e.target.value)} onBlur={() => touch('contactName', checkContactName(contactName))} />
                                </IconField>
                            </Field>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field id={ID.email} label={t('company.access.email', 'E-mail professionnel')} required error={errors.email}>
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
                            <div>
                                <label className="flex cursor-pointer items-start gap-3 text-sm text-[#1d1d1f]">
                                    <input id={ID.terms} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#3f74ff]" checked={terms}
                                        aria-invalid={!!errors.terms} aria-describedby={errors.terms ? errorId(ID.terms) : undefined}
                                        onChange={(e) => { setTerms(e.target.checked); touch('terms', checkTerms(e.target.checked)); }}
                                        data-testid="terms" />
                                    <span>
                                        {t('company.access.terms', 'J’utilise les CV uniquement pour recruter des étudiants d’ITIC Paris. Le contrat se fait avec l’école, exclusivement pour les candidats qu’elle me présente.')}
                                        <span className="text-rose-500"> *</span>
                                    </span>
                                </label>
                                <FieldError id={errorId(ID.terms)} message={errors.terms} />
                            </div>
                            <p className="text-xs text-[#6e6e73]">
                                {t('company.access.privacy', 'ITIC Paris utilise ces informations pour vous donner accès aux profils et suivre vos demandes. Les profils et CV que vous ouvrez sont enregistrés. Vos informations sont effacées après {{months}} mois sans visite, ou plus tôt sur simple demande.', { months: retentionMonths ?? 12 })}{' '}
                                <Link to="/privacy" target="_blank" className="font-semibold text-[#3f74ff] hover:underline">
                                    {t('company.access.privacy_link', 'Politique de confidentialité')}
                                </Link>
                            </p>
                            <StepNav onBack={() => goTo(2)} backLabel={t('company.access.back', 'Retour')}
                                nextLabel={t('company.access.review', 'Vérifier ma demande')} />
                        </motion.div>
                    )}
                </AnimatePresence>

                <TrapField value={trap} onChange={setTrap} />
            </form>

            {/* ─── Récapitulatif avant envoi ────────────────────────────────────── */}
            {recapOpen && (
                <EeConfirm testId="access-recap" busy={sending}
                    title={t('company.access.recap_title', 'Tout est bon ?')}
                    text={t('company.access.recap_text', 'Vérifiez votre demande : le lien d’accès partira à cette adresse.')}
                    confirmLabel={sending ? t('company.access.sending', 'Envoi…') : t('company.access.submit', 'Recevoir mon lien d’accès')}
                    cancelLabel={t('company.access.recap_edit', 'Modifier')}
                    onConfirm={submit} onCancel={() => setRecapOpen(false)}>
                    <dl className="mt-4 space-y-2.5 rounded-2xl bg-[#f5f5f7] p-4 text-sm">
                        <RecapRow label={t('company.access.step_need', 'Votre besoin')}
                            value={choice === 'OFFER'
                                ? `${t('company.access.choice_offer', 'J’ai un poste à pourvoir')} — ${offerTitle}${programLabel ? ` (${programLabel})` : ''}`
                                : t('company.access.choice_profiles', 'Je veux juste voir les profils')} />
                        <RecapRow label={t('company.request.company', 'Entreprise')}
                            value={siret.trim() ? `${company} · SIRET ${siret.replace(/\s/g, '')}` : company} />
                        <RecapRow label={t('company.access.step_contact', 'Vos coordonnées')}
                            value={`${contactName} · ${email}${phone.trim() ? ` · ${phone}` : ''}`} />
                    </dl>
                    {sending && <p className="mt-3 flex items-center gap-2 text-sm text-[#6e6e73]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('company.access.sending', 'Envoi…')}</p>}
                </EeConfirm>
            )}
        </EeModal>
    );
}

/** Boutons Retour / Continuer d'une étape (le bouton principal envoie le formulaire : Entrée fonctionne). */
function StepNav({ onBack, backLabel, nextLabel }: { onBack?: () => void; backLabel?: string; nextLabel: string }) {
    return (
        <div className="flex items-center justify-between gap-3 pt-1">
            {onBack ? (
                <button type="button" onClick={onBack} className="ee-btn ee-btn-quiet !px-4 !text-[14px]">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
                </button>
            ) : <span />}
            <button type="submit" className="ee-btn ee-btn-primary !text-[15px]">
                {nextLabel} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
        </div>
    );
}

function RecapRow({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-[11px] font-bold uppercase tracking-wide text-[#86868b]">{label}</dt>
            <dd className="mt-0.5 font-semibold text-[#1d1d1f]">{value}</dd>
        </div>
    );
}

/** Tuile de choix (A.3 : le nom accessible est le titre visible). */
function ChoiceTile({ icon, title, text, selected, onClick }: {
    icon: React.ReactNode; title: string; text: string; selected: boolean; onClick: () => void;
}) {
    return (
        <button type="button" onClick={onClick} aria-pressed={selected}
            className={`flex cursor-pointer flex-col items-start gap-2 rounded-2xl p-5 text-left transition-[box-shadow,transform] duration-200 active:scale-[0.99] ${selected
                ? 'bg-[#3f74ff]/8 shadow-[inset_0_0_0_2px_#3f74ff]'
                : 'bg-[#f5f5f7] hover:shadow-[inset_0_0_0_2px_#c7c7cc]'}`}>
            <span className="text-[#3f74ff]">{icon}</span>
            <span className="font-bold text-[#1d1d1f]">{title}</span>
            <span className="text-sm text-[#6e6e73]">{text}</span>
        </button>
    );
}

function Field({ id, label, required = false, error, children }: {
    id?: string; label: string; required?: boolean; error?: string | null; children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-[#1d1d1f]">
                {label} {required && <span className="text-rose-500">*</span>}
            </label>
            {children}
            {id && <FieldError id={errorId(id)} message={error} />}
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
