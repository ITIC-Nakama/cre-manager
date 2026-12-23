import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
    ArrowLeft, ArrowRight, Briefcase, Building2, CalendarDays, Loader2, Mail, MapPin, Phone, Sparkles, User, X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../../../components/basics/fieldStyles';
import CompanyNameField from '../../../components/company/CompanyNameField';
import { EeConfirm } from '../../../components/company/EeModal';
import { ErrorSummary, FieldError, TrapField } from '../../../components/company/formErrors';
import {
    checkCompany, checkContactName, checkEmail, checkPhone, checkSiret, checkStartDate, checkTerms,
    errorId, serverError, todayIso, useFieldErrors, type FieldErrors,
} from '../../../components/company/fieldChecks';
import { rhythmChoices } from '../../../components/company/offerChoices';
import { errorFeedback, successFeedback, tapFeedback } from '../../../components/company/feedback';
import { EASE } from '../../../components/company/motion';
import { useCompanyAccess, COMPANY_ACCESS_KEY } from '../../../components/company/useCompanyAccess';
import { useCompanyDirectory } from './useCompanyDirectory';
import ProgramOptions from '../../../components/company/ProgramOptions';
import DraftRestoreBanner from '../../../components/shared/DraftRestoreBanner';
import { useFormDraft } from '../../../hooks/useFormDraft';
import {
    depositCompanyOffer, fetchContractTypes, leaveCompanyAccess, submitCompanyAccess, suggestOfferPrograms,
    updateMyOffer, type CompanyAccessForm, type CompanyMatch, type MyCompanyOffer, type ProgramSuggestion,
    type CandidateRouting, type RemoteWork,
} from '../../../api-s/requests/CompanySpaceRequest';

type Key = 'title' | 'programs' | 'contractTypeId' | 'rhythm' | 'startDate' | 'location' | 'remoteWork'
    | 'missions' | 'candidateProfile' | 'candidateRouting' | 'applyEmail'
    | 'company' | 'siret' | 'contactName' | 'email' | 'phone' | 'terms';

const ID: Record<Key, string> = {
    title: 'depot-titre', programs: 'depot-formations', contractTypeId: 'depot-contrat', rhythm: 'depot-rythme',
    startDate: 'depot-debut', location: 'depot-lieu', remoteWork: 'depot-teletravail', missions: 'depot-missions',
    candidateProfile: 'depot-profil', candidateRouting: 'depot-envoi', applyEmail: 'depot-candidatures', company: 'depot-entreprise',
    siret: 'depot-siret', contactName: 'depot-nom', email: 'depot-email', phone: 'depot-telephone', terms: 'depot-conditions',
};

/** Champs du poste gardés quand on change d'entreprise, et enregistrés en brouillon (§16, jamais envoyés au serveur). */
interface PostDraft {
    title: string; programSlugs: string[]; programsUnknown: boolean; contractTypeId: string; rhythm: string;
    startDate: string; location: string; remoteWork: RemoteWork | ''; missions: string; candidateProfile: string;
    salary: string; candidateRouting: CandidateRouting | '';
    /** null : jamais touchée, l'adresse de l'accès est proposée. */
    applyEmail: string | null;
}
const EMPTY_POST: PostDraft = {
    title: '', programSlugs: [], programsUnknown: false, contractTypeId: '', rhythm: '', startDate: '', location: '',
    remoteWork: '', missions: '', candidateProfile: '', salary: '', candidateRouting: '', applyEmail: null,
};

/** Lot 15.6 (étape 3) : préremplissage depuis « Mes offres » (Modifier garde la date, Dupliquer la vide). */
function fromOffer(o: MyCompanyOffer, keepStartDate: boolean): PostDraft {
    return {
        title: o.title,
        programSlugs: o.programSlugs,
        programsUnknown: o.programsUnknown,
        contractTypeId: o.contractTypeId ?? '',
        rhythm: o.rhythm ?? '',
        startDate: keepStartDate ? o.startDate : '',
        location: o.location,
        remoteWork: o.remoteWork ?? '',
        missions: o.missions ?? '',
        candidateProfile: o.candidateProfile ?? '',
        salary: o.salary ?? '',
        candidateRouting: o.candidateRouting ?? '',
        applyEmail: o.applyEmail,
    };
}

/**
 * Lot 15.6 (étape 2, demande de Jules) : « Déposer une offre » directement. Avec un accès valable : panneau direct,
 * aucune info entreprise redemandée (« Offre déposée au nom de … »). Sans accès : les étapes entreprise et
 * coordonnées s'ajoutent et la demande part par le circuit du lien d'accès (§28, jamais contourné). Brouillon
 * navigateur (§16), formations suggérées par mots-clés (§19), aperçu rendu comme côté étudiant, délai de relecture
 * annoncé.
 */
export default function CompanyDepositPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const queryClient = useQueryClient();
    // Lot 15.6 (étape 3) : arrivée depuis « Mes offres » — Modifier (PUT tant que l'offre est en relecture) ou Dupliquer.
    // Lot 15.8 (point 5) : arrivée depuis un profil (« J'ai un poste à pourvoir », « Proposer une offre ») — la
    // formation du profil est cochée d'avance et l'offre garde le lien vers ce profil.
    const { editOffer, duplicateOffer, fromProfile } = (location.state ?? {}) as {
        editOffer?: MyCompanyOffer; duplicateOffer?: MyCompanyOffer;
        fromProfile?: { slug: string; studentId: string; name: string; formation: string };
    };
    const { data: access, isLoading: accessLoading } = useCompanyAccess();
    const { data: directory } = useCompanyDirectory();
    const { data: contractTypes } = useQuery({
        queryKey: ['company-space', 'contract-types'], queryFn: fetchContractTypes, staleTime: 300_000, retry: false,
    });
    const hasAccess = !!access?.active;

    // ─── Le poste ──────────────────────────────────────────────────────────────────
    const [post, setPost] = useState<PostDraft>(() => (editOffer ? fromOffer(editOffer, true)
        : duplicateOffer ? fromOffer(duplicateOffer, false)
            : fromProfile ? { ...EMPTY_POST, programSlugs: [fromProfile.slug] } : EMPTY_POST));
    const patch = (p: Partial<PostDraft>) => setPost((v) => ({ ...v, ...p }));
    // ─── L'entreprise et le contact (parcours sans accès seulement) ────────────────
    const [company, setCompany] = useState('');
    const [siret, setSiret] = useState('');
    const [found, setFound] = useState<CompanyMatch | null>(null);
    const [contactName, setContactName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [terms, setTerms] = useState(false);
    const [trap, setTrap] = useState('');
    const [step, setStep] = useState(1);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [switchAsk, setSwitchAsk] = useState(false);
    const [sending, setSending] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);
    const openedAt = useRef(0);
    useEffect(() => {
        if (!openedAt.current) openedAt.current = Date.now();
    }, []);
    const { errors, summaryCount, touch, submitCheck, reset } = useFieldErrors<Key>();

    // Une erreur affichée s'efface dès la saisie, pas à la sortie du champ : sinon la page bouge au moment où l'on
    // appuie sur le choix d'en dessous, et l'appui est perdu.
    const typed = (key: Key, p: Partial<PostDraft>) => {
        patch(p);
        if (errors[key]) touch(key, null);
    };

    // ─── Brouillon navigateur (§16) : poste + entreprise, effacé à l'envoi ─────────
    const draftValue = useMemo(() => ({ post, company, siret, contactName, email, phone }), [post, company, siret, contactName, email, phone]);
    const draftInitial = useMemo(() => ({ post: EMPTY_POST, company: '', siret: '', contactName: '', email: '', phone: '' }), []);
    // Modification d'une offre existante : pas de brouillon (il appartient au dépôt d'une nouvelle offre).
    const draft = useFormDraft('entreprise:depot-offre', draftValue, draftInitial, !editOffer);
    const restoreDraft = () => {
        const v = draft.restore();
        if (!v) return;
        setPost({ ...EMPTY_POST, ...v.post });
        setCompany(v.company ?? '');
        setSiret(v.siret ?? '');
        setContactName(v.contactName ?? '');
        setEmail(v.email ?? '');
        setPhone(v.phone ?? '');
    };

    // ─── Formations : liste de l'annuaire + suggestions par mots-clés (§19) ────────
    const programs = useMemo(() => (directory?.levels ?? []).flatMap((l) => l.domains.flatMap((d) => d.programs)), [directory]);
    const programName = (slug: string) => programs.find((p) => p.slug === slug)?.displayName ?? slug;
    const [suggestions, setSuggestions] = useState<ProgramSuggestion[]>([]);
    useEffect(() => {
        const title = post.title.trim();
        const handle = setTimeout(() => {
            if (title.length < 5) {
                setSuggestions([]);
                return;
            }
            suggestOfferPrograms(title, `${post.missions} ${post.candidateProfile}`.trim())
                .then(setSuggestions)
                .catch(() => setSuggestions([]));
        }, 600);
        return () => clearTimeout(handle);
    }, [post.title, post.missions, post.candidateProfile]);
    const addProgram = (slug: string) => {
        if (!slug || post.programSlugs.includes(slug) || post.programSlugs.length >= 5) return;
        patch({ programSlugs: [...post.programSlugs, slug], programsUnknown: false });
        touch('programs', null);
    };

    // ─── Contrat et rythme (n° 13 à 15) : deux choix en alternance, deux en stage, texte libre ailleurs ─────
    const contractLabel = contractTypes?.find((c) => c.id === post.contractTypeId)?.label ?? '';
    const reference = editOffer ?? duplicateOffer;
    const rhythmsFor = (contractId: string, label: string): readonly string[] | null => {
        const choices = rhythmChoices(label);
        // Offre déposée avant ces choix : son rythme reste proposé, pour ne pas forcer l'entreprise à le changer.
        const former = reference?.contractTypeId === contractId ? reference.rhythm?.trim() : undefined;
        return choices && former && !choices.includes(former) ? [...choices, former] : choices;
    };
    const rhythms = rhythmsFor(post.contractTypeId, contractLabel);
    const chooseContract = (id: string) => {
        const next = rhythmsFor(id, contractTypes?.find((c) => c.id === id)?.label ?? '');
        // Passer d'une liste à une autre (ou d'une liste au texte libre) efface un rythme qui n'y a pas de sens.
        const keep = next ? next.includes(post.rhythm) : !rhythms;
        patch({ contractTypeId: id, ...(keep ? {} : { rhythm: '' }) });
        touch('contractTypeId', null);
        touch('rhythm', null);
    };
    const applyEmail = (post.applyEmail ?? access?.email ?? '').trim();
    const applyEmailError = !applyEmail ? t('company.deposit.err_apply_required', 'Indiquez l’adresse e-mail où recevoir les candidatures')
        : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(applyEmail) ? null
            : t('company.deposit.err_apply', 'L’adresse de candidature n’est pas une adresse e-mail valable');

    // ─── Vérifications ─────────────────────────────────────────────────────────────
    const postErrors = (): FieldErrors<Key> => ({
        title: post.title.trim().length >= 5 ? undefined : t('company.deposit.err_title', 'Indiquez l’intitulé du poste (5 caractères au moins)'),
        programs: post.programSlugs.length > 0 || post.programsUnknown ? undefined
            : t('company.deposit.err_programs', 'Choisissez au moins une formation, ou cochez « Je ne sais pas, l’équipe choisira »'),
        contractTypeId: post.contractTypeId ? undefined : t('company.deposit.err_contract', 'Choisissez le type de contrat'),
        rhythm: (rhythms ? rhythms.includes(post.rhythm) : post.rhythm.trim()) ? undefined : t('company.deposit.err_rhythm_v2', 'Indiquez le rythme'),
        startDate: checkStartDate(post.startDate) ?? undefined,
        location: post.location.trim() ? undefined : t('company.deposit.err_location', 'Indiquez la ville ou le code postal du poste'),
        remoteWork: post.remoteWork ? undefined : t('company.deposit.err_remote_v2', 'Choisissez : présentiel ou télétravail possible'),
        missions: post.missions.trim() ? undefined : t('company.deposit.err_missions', 'Décrivez les missions confiées'),
        candidateProfile: post.candidateProfile.trim() ? undefined : t('company.deposit.err_profile', 'Décrivez le profil recherché'),
        candidateRouting: post.candidateRouting ? undefined
            : t('company.deposit.err_routing', 'Choisissez comment recevoir les candidatures'),
        applyEmail: applyEmailError ?? undefined,
    });
    const companyErrors = (): FieldErrors<Key> => ({
        company: checkCompany(company) ?? undefined,
        siret: checkSiret(siret) ?? undefined,
    });
    const contactErrors = (): FieldErrors<Key> => ({
        contactName: checkContactName(contactName) ?? undefined,
        email: checkEmail(email) ?? undefined,
        phone: checkPhone(phone) ?? undefined,
        terms: checkTerms(terms) ?? undefined,
    });

    const steps = hasAccess || editOffer ? 1 : 3;
    const continueFrom = (current: number) => {
        tapFeedback();
        const all = current === 1 ? postErrors() : current === 2 ? companyErrors() : contactErrors();
        const order: Key[] = current === 1
            ? ['title', 'programs', 'contractTypeId', 'rhythm', 'startDate', 'location', 'remoteWork', 'missions', 'candidateProfile', 'candidateRouting', 'applyEmail']
            : current === 2 ? ['company', 'siret'] : ['contactName', 'email', 'phone', 'terms'];
        if (!submitCheck(all, order, (f) => ID[f])) {
            errorFeedback();
            return;
        }
        if (current < steps) {
            reset();
            // Sans accès : l'adresse de candidature est proposée comme e-mail du contact, à corriger au besoin.
            if (current === 1 && !email.trim()) setEmail(applyEmail);
            setStep(current + 1);
        } else {
            setPreviewOpen(true);
        }
    };
    const onFormSubmit = (e: FormEvent) => {
        e.preventDefault();
        continueFrom(step);
    };

    // ─── Changement d'entreprise (ordinateur partagé) : cookie et cache effacés, champs du poste gardés ───
    const switchCompany = async () => {
        try {
            await leaveCompanyAccess();
        } catch {
            // l'oubli du cookie a pu échouer côté réseau : le cache est tout de même vidé
        }
        await queryClient.invalidateQueries({ queryKey: COMPANY_ACCESS_KEY, refetchType: 'all' });
        setSwitchAsk(false);
        setStep(1);
        successFeedback(t('company.deposit.switched', 'Ce navigateur ne garde plus l’accès précédent.'));
    };

    const reviewDelay = directory?.texts.offerReviewDelay
        ?? t('company.deposit.delay_default', '2 jours ouvrés');
    const remoteLabels: Record<RemoteWork, string> = {
        ONSITE: t('company.deposit.remote_onsite', 'Présentiel'),
        HYBRID: t('company.deposit.remote_hybrid', 'Télétravail possible'),
        REMOTE: t('company.deposit.remote_remote', 'Télétravail complet'),
    };
    // Deux choix (n° 17) ; « Télétravail complet » ne reste que sur une ancienne offre qui le portait.
    const remoteChoices: RemoteWork[] = reference?.remoteWork === 'REMOTE' ? ['ONSITE', 'HYBRID', 'REMOTE'] : ['ONSITE', 'HYBRID'];
    const routingLabels: Record<CandidateRouting, string> = {
        SCHOOL: t('company.deposit.routing_school', 'ITIC Paris présélectionne les candidats et m’envoie les profils'),
        DIRECT: t('company.deposit.routing_direct', 'Les étudiants m’écrivent directement'),
    };

    // ─── Envoi ─────────────────────────────────────────────────────────────────────
    const submit = async () => {
        if (sending) return;
        setSending(true);
        setGeneralError(null);
        const base = {
            title: post.title.trim(),
            programSlugs: post.programSlugs,
            programsUnknown: post.programsUnknown,
            contractTypeId: post.contractTypeId,
            rhythm: post.rhythm.trim(),
            startDate: post.startDate,
            location: post.location.trim(),
            remoteWork: post.remoteWork as RemoteWork,
            missions: post.missions.trim(),
            candidateProfile: post.candidateProfile.trim(),
            salary: post.salary.trim() || undefined,
            applyEmail,
            candidateRouting: post.candidateRouting as CandidateRouting,
        };
        try {
            if (editOffer) {
                await updateMyOffer(editOffer.id, base);
                successFeedback(t('company.deposit.edited', 'Offre modifiée'));
                navigate('/entreprise/mes-offres');
            } else if (hasAccess) {
                await depositCompanyOffer(base);
                draft.clear();
                successFeedback(t('company.deposit.sent', 'Offre déposée'));
                navigate('/entreprise/merci', {
                    state: {
                        email: access?.email ?? '', offerDeposited: true, reviewDelay,
                        companyName: access?.companyName ?? '',
                    },
                });
            } else {
                const form: CompanyAccessForm = {
                    choice: 'OFFER', company: company.trim(), contactName: contactName.trim(), email: email.trim(),
                    phone: phone.trim() || undefined, siret: siret.replace(/\s/g, '') || undefined, termsAccepted: terms,
                    website: trap, formElapsedMs: Date.now() - openedAt.current,
                    ...(found && found.name === company.trim() ? {
                        headcount: found.headcount ?? undefined, nafCode: found.nafCode ?? undefined, idcc: found.idcc ?? undefined,
                    } : {}),
                    offerTitle: base.title, offerStartDate: base.startDate, offerLocation: base.location,
                    offerProgramSlugs: base.programSlugs, offerProgramsUnknown: base.programsUnknown,
                    offerContractTypeId: base.contractTypeId, offerRhythm: base.rhythm, offerRemote: base.remoteWork,
                    offerMissions: base.missions, offerProfile: base.candidateProfile, offerSalary: base.salary,
                    offerApplyEmail: base.applyEmail,
                    offerCandidateRouting: base.candidateRouting,
                    offerStudentId: fromProfile?.studentId,
                };
                await submitCompanyAccess(form);
                draft.clear();
                successFeedback(t('company.access.sent_title', 'Vérifiez votre boîte mail'));
                navigate('/entreprise/merci', { state: { email: email.trim(), offerSent: true, reviewDelay } });
            }
        } catch (err) {
            setPreviewOpen(false);
            const mapped = serverError(err, t('company.deposit.error', 'Votre offre n’a pas pu être envoyée. Merci de réessayer.'));
            setGeneralError(mapped.message);
            errorFeedback(mapped.message);
        } finally {
            setSending(false);
        }
    };

    const previewCompany = hasAccess ? (access?.companyName ?? '') : company.trim();
    const stepLabels = hasAccess ? [] : [
        t('company.deposit.step_post', 'Le poste'),
        t('company.access.step_company', 'Votre entreprise'),
        t('company.access.step_contact', 'Vos coordonnées'),
    ];

    return (
        <section className="ee-navy min-h-svh px-5 pb-24 pt-14 sm:px-10 sm:pt-28" data-testid="deposit-page">
            <div className="mx-auto w-full max-w-3xl">
                <p className="ee-serif ee-star text-lg" style={{ color: 'var(--ee-accent-soft)' }}>
                    {t('company.deposit.kicker', 'Relu par l’équipe sous {{delay}}', { delay: reviewDelay })}
                </p>
                <h1 className="ee-display ee-display-lg mt-2" style={{ color: 'var(--ee-sand)' }}>
                    {editOffer ? t('company.deposit.title_edit', 'Modifier mon offre') : t('company.deposit.title', 'Déposer une offre')}
                </h1>
                {fromProfile && !editOffer && (
                    <p className="mt-3 text-sm" style={{ color: 'var(--ee-night-soft)' }} data-testid="deposit-from-profile">
                        {t('company.deposit.from_profile', 'Offre proposée au profil de {{name}} ({{formation}}). Vous pouvez viser d’autres formations : l’équipe la relit avant de la transmettre.',
                            { name: fromProfile.name, formation: fromProfile.formation })}
                    </p>
                )}
                {editOffer && (
                    <p className="mt-3 text-sm" style={{ color: 'var(--ee-night-soft)' }} data-testid="deposit-editing">
                        {t('company.deposit.editing', 'Votre offre est encore en relecture : vous pouvez la corriger avant la décision de l’équipe.')}{' '}
                        <Link to="/entreprise/mes-offres" className="font-semibold underline underline-offset-4" style={{ color: 'var(--ee-accent-soft)' }}>
                            {t('company.deposit.back_to_offers', 'Retour à mes offres')}
                        </Link>
                    </p>
                )}

                {/* ─── Qui dépose : accès valable, ou nouvelle entreprise ─────────── */}
                {accessLoading ? (
                    <p className="mt-6 flex items-center gap-2 text-sm" style={{ color: 'var(--ee-night-soft)' }}>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        {t('company.deposit.checking', 'Vérification de votre accès…')}
                    </p>
                ) : hasAccess ? (
                    <div className="mt-6 flex flex-wrap items-center gap-3 border border-white/15 p-4" data-testid="deposit-identity">
                        <Building2 className="h-5 w-5 shrink-0" style={{ color: 'var(--ee-accent-soft)' }} aria-hidden="true" />
                        <p className="min-w-[12rem] flex-1 text-sm" style={{ color: 'var(--ee-sand)' }}>
                            {t('company.deposit.on_behalf', 'Offre déposée au nom de')}{' '}
                            <strong>{access?.companyName}</strong> · {access?.contactName}
                        </p>
                        {!editOffer && (
                            <>
                                <button type="button" className="ee-btn ee-btn-primary !px-4 !py-2 !text-[13px]"
                                    onClick={() => {
                                        tapFeedback();
                                        const champ = document.getElementById(ID.title);
                                        champ?.scrollIntoView({ block: 'center' });
                                        champ?.focus({ preventScroll: true });
                                    }}
                                    data-testid="continue-company">
                                    {t('company.deposit.continue_with', 'Continuer avec {{name}}', { name: access?.companyName })}
                                </button>
                                <button type="button" className="text-[13px] font-semibold underline underline-offset-4"
                                    style={{ color: 'var(--ee-accent-soft)' }} onClick={() => setSwitchAsk(true)} data-testid="switch-company">
                                    {t('company.deposit.switch', 'Une autre entreprise ?')}
                                </button>
                            </>
                        )}
                    </div>
                ) : (
                    <p className="mt-6 text-sm" style={{ color: 'var(--ee-night-soft)' }} data-testid="deposit-no-access">
                        {t('company.deposit.no_access', 'Décrivez le poste, puis votre entreprise : votre offre part avec votre demande d’accès et l’équipe la relit avant toute publication.')}{' '}
                        <Link to="/entreprise/acces" className="font-semibold underline underline-offset-4" style={{ color: 'var(--ee-accent-soft)' }}>
                            {t('company.deposit.have_access', 'J’ai déjà un accès')}
                        </Link>
                    </p>
                )}

                {/* ─── Formulaire ─────────────────────────────────────────────────── */}
                <div className="ee-panel mt-8 bg-white p-6 sm:p-8 lg:p-10" style={{ color: '#1d1d1f' }}>
                    {draft.pending && (
                        <div className="mb-5">
                            <DraftRestoreBanner savedAt={draft.pending.savedAt} audience="staff"
                                onRestore={restoreDraft} onDiscard={draft.discard} />
                        </div>
                    )}
                    {stepLabels.length > 0 && (
                        <ol className="mb-6 flex items-center gap-2" aria-label={t('company.access.progress', 'Progression de la demande')}>
                            {stepLabels.map((label, i) => (
                                <li key={label} className="flex-1" aria-current={step === i + 1 ? 'step' : undefined}>
                                    <span className={`block text-[11px] font-bold uppercase tracking-wide ${step >= i + 1 ? 'text-[#2f63ee]' : 'text-[#a1a1a6]'}`}>
                                        {i + 1}. {label}
                                    </span>
                                    <span className="mt-1.5 block h-1 overflow-hidden bg-[#e8e8ed]">
                                        <motion.span className="block h-full bg-[#2f63ee]" initial={false}
                                            animate={{ width: step > i ? '100%' : '0%' }} transition={{ duration: 0.45, ease: EASE }} />
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}

                    <form onSubmit={onFormSubmit} className="space-y-4" noValidate>
                        <ErrorSummary count={summaryCount} />
                        {generalError && <p className="text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}

                        <AnimatePresence mode="wait" initial={false}>
                            {step === 1 && (
                                <motion.div key="s1" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}
                                    transition={{ duration: 0.25, ease: EASE }} className="space-y-4">
                                    <Field id={ID.title} label={t('company.deposit.f_title', 'Intitulé du poste')} required error={errors.title}>
                                        <IconField icon={<Briefcase className="h-4 w-4" />}>
                                            <input id={ID.title} className={fieldClass(!!errors.title)} value={post.title} maxLength={150}
                                                aria-invalid={!!errors.title} aria-describedby={errors.title ? errorId(ID.title) : undefined}
                                                onChange={(e) => typed('title', { title: e.target.value })}
                                                onBlur={() => touch('title', post.title.trim().length >= 5 ? null : t('company.deposit.err_title', 'Indiquez l’intitulé du poste (5 caractères au moins)'))} />
                                        </IconField>
                                    </Field>

                                    {/* Formations visées : choix multiple + suggestions par mots-clés. */}
                                    <Field id={ID.programs} label={t('company.deposit.f_programs', 'Formation(s) visée(s)')} required error={errors.programs}>
                                        {post.programSlugs.length > 0 && (
                                            <ul className="mb-2 flex flex-wrap gap-2" data-testid="picked-programs">
                                                {post.programSlugs.map((slug) => (
                                                    <li key={slug} className="flex items-center gap-1.5 bg-[#2f63ee]/10 px-3 py-1.5 text-[13px] font-semibold text-[#2f63ee]">
                                                        {programName(slug)}
                                                        <button type="button" aria-label={t('company.deposit.remove_program', 'Retirer {{name}}', { name: programName(slug) })}
                                                            onClick={() => patch({ programSlugs: post.programSlugs.filter((s) => s !== slug) })}>
                                                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                        <select id={ID.programs} className={fieldClass(!!errors.programs, false)} value=""
                                            disabled={post.programsUnknown || post.programSlugs.length >= 5}
                                            aria-invalid={!!errors.programs} aria-describedby={errors.programs ? errorId(ID.programs) : undefined}
                                            onChange={(e) => addProgram(e.target.value)}>
                                            <option value="">{post.programSlugs.length >= 5
                                                ? t('company.deposit.max_programs', '5 formations au plus')
                                                : t('company.deposit.add_program', 'Ajouter une formation…')}</option>
                                            <ProgramOptions directory={directory} exclude={post.programSlugs} />
                                        </select>
                                        {suggestions.filter((s) => !post.programSlugs.includes(s.slug)).length > 0 && !post.programsUnknown && (
                                            <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="program-suggestions">
                                                <span className="flex items-center gap-1 text-[12px] font-semibold text-[#6e6e73]">
                                                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                                    {t('company.deposit.suggested', 'Suggestions :')}
                                                </span>
                                                {suggestions.filter((s) => !post.programSlugs.includes(s.slug)).map((s) => (
                                                    <button key={s.slug} type="button" onClick={() => addProgram(s.slug)}
                                                        className="bg-[#f5f5f7] px-3 py-1.5 text-[13px] font-semibold text-[#1d1d1f] hover:bg-[#e8e8ed]">
                                                        + {s.name}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-[#1d1d1f]">
                                            <input type="checkbox" className="h-4.5 w-4.5 accent-[#2f63ee]" checked={post.programsUnknown}
                                                data-testid="programs-unknown"
                                                onChange={(e) => {
                                                    patch({ programsUnknown: e.target.checked, ...(e.target.checked ? { programSlugs: [] } : {}) });
                                                    if (e.target.checked) touch('programs', null);
                                                }} />
                                            {t('company.deposit.unknown', 'Je ne sais pas, l’équipe choisira')}
                                        </label>
                                    </Field>

                                    <Field id={ID.contractTypeId} label={t('company.deposit.f_contract', 'Type de contrat')} required error={errors.contractTypeId}>
                                        <select id={ID.contractTypeId} className={fieldClass(!!errors.contractTypeId, false)} value={post.contractTypeId}
                                            aria-invalid={!!errors.contractTypeId} aria-describedby={errors.contractTypeId ? errorId(ID.contractTypeId) : undefined}
                                            onChange={(e) => chooseContract(e.target.value)}>
                                            <option value="">{t('company.deposit.choose', 'Choisir…')}</option>
                                            {(contractTypes ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                                        </select>
                                    </Field>
                                    <Field id={ID.rhythm} label={t('company.deposit.f_rhythm', 'Rythme')} required error={errors.rhythm}>
                                        {rhythms ? (
                                            <ChoiceCards id={ID.rhythm} name="depot-rythme" label={t('company.deposit.f_rhythm', 'Rythme')} value={post.rhythm}
                                                options={rhythms.map((r) => ({ value: r, label: r }))}
                                                onPick={(rhythm) => { patch({ rhythm }); touch('rhythm', null); }} />
                                        ) : (
                                            <input id={ID.rhythm} className={fieldClass(!!errors.rhythm, false)} value={post.rhythm} maxLength={300}
                                                disabled={!post.contractTypeId}
                                                placeholder={post.contractTypeId ? t('company.deposit.rhythm_free', 'Temps plein, temps partiel…')
                                                    : t('company.deposit.rhythm_first', 'Choisissez d’abord le type de contrat')}
                                                aria-invalid={!!errors.rhythm} aria-describedby={errors.rhythm ? errorId(ID.rhythm) : undefined}
                                                onChange={(e) => typed('rhythm', { rhythm: e.target.value })}
                                                onBlur={() => touch('rhythm', post.rhythm.trim() ? null : t('company.deposit.err_rhythm_v2', 'Indiquez le rythme'))} />
                                        )}
                                    </Field>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field id={ID.startDate} label={t('company.access.offer_start', 'Date de démarrage')} required error={errors.startDate}>
                                            <IconField icon={<CalendarDays className="h-4 w-4" />}>
                                                <input id={ID.startDate} type="date" className={fieldClass(!!errors.startDate)} min={todayIso()} value={post.startDate}
                                                    aria-invalid={!!errors.startDate} aria-describedby={errors.startDate ? errorId(ID.startDate) : undefined}
                                                    onChange={(e) => typed('startDate', { startDate: e.target.value })}
                                                    onBlur={() => touch('startDate', checkStartDate(post.startDate))} />
                                            </IconField>
                                            <button type="button" data-testid="start-today" onMouseDown={(e) => e.preventDefault()}
                                                onClick={() => { patch({ startDate: todayIso() }); touch('startDate', null); }}
                                                aria-pressed={post.startDate === todayIso()}
                                                className={`mt-2 px-3 py-2 text-[13px] font-semibold ${post.startDate === todayIso() ? 'bg-[#2f63ee]/10 text-[#2f63ee] shadow-[inset_0_0_0_2px_#2f63ee]' : 'bg-[#f5f5f7] text-[#1d1d1f] hover:bg-[#e8e8ed]'}`}>
                                                {t('company.deposit.start_today', 'Dès aujourd’hui')}
                                            </button>
                                        </Field>
                                        <Field id={ID.location} label={t('company.access.offer_location', 'Lieu')} required error={errors.location}>
                                            <IconField icon={<MapPin className="h-4 w-4" />}>
                                                <input id={ID.location} className={fieldClass(!!errors.location)} value={post.location} maxLength={150}
                                                    placeholder={t('company.access.offer_location_placeholder', 'Ville ou code postal')}
                                                    aria-invalid={!!errors.location} aria-describedby={errors.location ? errorId(ID.location) : undefined}
                                                    onChange={(e) => typed('location', { location: e.target.value })}
                                                    onBlur={() => touch('location', post.location.trim() ? null : t('company.deposit.err_location', 'Indiquez la ville ou le code postal du poste'))} />
                                            </IconField>
                                        </Field>
                                    </div>

                                    <Field id={ID.remoteWork} label={t('company.deposit.f_remote_v2', 'Présentiel ou télétravail')} required error={errors.remoteWork}>
                                        <ChoiceCards id={ID.remoteWork} name="depot-remote" label={t('company.deposit.f_remote_v2', 'Présentiel ou télétravail')}
                                            value={post.remoteWork} options={remoteChoices.map((value) => ({ value, label: remoteLabels[value] }))}
                                            onPick={(remoteWork) => { patch({ remoteWork }); touch('remoteWork', null); }} />
                                    </Field>

                                    <Field id={ID.missions} label={t('company.deposit.f_missions', 'Missions confiées')} required error={errors.missions}>
                                        <textarea id={ID.missions} className={`${fieldClass(!!errors.missions, false)} min-h-[110px]`} value={post.missions} maxLength={3000}
                                            aria-invalid={!!errors.missions} aria-describedby={errors.missions ? errorId(ID.missions) : undefined}
                                            onChange={(e) => typed('missions', { missions: e.target.value })}
                                            onBlur={() => touch('missions', post.missions.trim() ? null : t('company.deposit.err_missions', 'Décrivez les missions confiées'))} />
                                    </Field>
                                    <Field id={ID.candidateProfile} label={t('company.deposit.f_profile', 'Profil recherché')} required error={errors.candidateProfile}>
                                        <textarea id={ID.candidateProfile} className={`${fieldClass(!!errors.candidateProfile, false)} min-h-[90px]`} value={post.candidateProfile} maxLength={3000}
                                            aria-invalid={!!errors.candidateProfile} aria-describedby={errors.candidateProfile ? errorId(ID.candidateProfile) : undefined}
                                            onChange={(e) => typed('candidateProfile', { candidateProfile: e.target.value })}
                                            onBlur={() => touch('candidateProfile', post.candidateProfile.trim() ? null : t('company.deposit.err_profile', 'Décrivez le profil recherché'))} />
                                    </Field>

                                    <Field id="depot-salaire" label={t('company.deposit.f_salary', 'Rémunération (facultatif)')}>
                                        <input id="depot-salaire" className={fieldClass(false, false)} value={post.salary} maxLength={150}
                                            placeholder={t('company.deposit.salary_placeholder', 'Grille alternance, prime…')}
                                            onChange={(e) => patch({ salary: e.target.value })} />
                                    </Field>

                                    {/* n° 18 et 19 : l'école présélectionne, ou les étudiants écrivent ; l'adresse est obligatoire dans les deux cas. */}
                                    <Field id={ID.candidateRouting} label={t('company.deposit.f_routing', 'Comment voulez-vous recevoir les candidatures ?')} required error={errors.candidateRouting}>
                                        <ChoiceCards id={ID.candidateRouting} name="depot-envoi" value={post.candidateRouting}
                                            label={t('company.deposit.f_routing', 'Comment voulez-vous recevoir les candidatures ?')}
                                            options={(['SCHOOL', 'DIRECT'] as const).map((value) => ({ value, label: routingLabels[value] }))}
                                            onPick={(candidateRouting) => { patch({ candidateRouting }); touch('candidateRouting', null); }} />
                                    </Field>
                                    <Field id={ID.applyEmail} required error={errors.applyEmail}
                                        label={post.candidateRouting === 'SCHOOL' ? t('company.deposit.f_apply_school', 'Adresse e-mail où recevoir les profils')
                                            : t('company.deposit.f_apply_v2', 'Adresse e-mail où recevoir les candidatures')}>
                                        <IconField icon={<Mail className="h-4 w-4" />}>
                                            <input id={ID.applyEmail} type="email" className={fieldClass(!!errors.applyEmail)} value={post.applyEmail ?? access?.email ?? ''} maxLength={320}
                                                placeholder={t('company.deposit.apply_placeholder_v2', 'recrutement@votre-entreprise.fr')} autoComplete="email"
                                                aria-invalid={!!errors.applyEmail} aria-describedby={errors.applyEmail ? errorId(ID.applyEmail) : undefined}
                                                onChange={(e) => typed('applyEmail', { applyEmail: e.target.value })}
                                                onBlur={() => touch('applyEmail', applyEmailError)} />
                                        </IconField>
                                    </Field>

                                    <StepNav nextLabel={hasAccess ? t('company.deposit.review', 'Vérifier l’aperçu') : t('company.access.next', 'Continuer')} />
                                </motion.div>
                            )}

                            {step === 2 && !hasAccess && (
                                <motion.div key="s2" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}
                                    transition={{ duration: 0.25, ease: EASE }} className="space-y-4">
                                    <Field id={ID.company} label={t('company.request.company', 'Entreprise')} required error={errors.company}>
                                        <CompanyNameField id={ID.company} value={company}
                                            invalid={!!errors.company} describedBy={errors.company ? errorId(ID.company) : undefined}
                                            onChange={(v) => {
                                                setCompany(v);
                                                if (found && v !== found.name) setFound(null);
                                                if (errors.company) touch('company', checkCompany(v));
                                            }} onPick={(m) => { setFound(m); setSiret(m.siret ?? ''); touch('company', null); touch('siret', null); }} />
                                    </Field>
                                    <Field id={ID.siret} label={t('company.access.siret', 'SIRET (facultatif)')} error={errors.siret}>
                                        <input id={ID.siret} className={fieldClass(!!errors.siret, false)} value={siret} maxLength={20} inputMode="numeric"
                                            placeholder={t('company.access.siret_placeholder', '14 chiffres')}
                                            aria-invalid={!!errors.siret} aria-describedby={errors.siret ? errorId(ID.siret) : undefined}
                                            onChange={(e) => setSiret(e.target.value)} onBlur={() => touch('siret', checkSiret(siret))} />
                                    </Field>
                                    <StepNav onBack={() => { reset(); setStep(1); }} backLabel={t('company.access.back', 'Retour')}
                                        nextLabel={t('company.access.next', 'Continuer')} />
                                </motion.div>
                            )}

                            {step === 3 && !hasAccess && (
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
                                            <input id={ID.terms} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#2f63ee]" checked={terms}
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
                                    <StepNav onBack={() => { reset(); setStep(2); }} backLabel={t('company.access.back', 'Retour')}
                                        nextLabel={t('company.deposit.review', 'Vérifier l’aperçu')} />
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {!hasAccess && <TrapField value={trap} onChange={setTrap} />}
                    </form>
                </div>
            </div>

            {/* ─── Changer d'entreprise (ordinateur partagé) ─────────────────────── */}
            {switchAsk && (
                <EeConfirm testId="switch-confirm"
                    title={t('company.deposit.switch_title', 'Déposer pour une autre entreprise ?')}
                    text={t('company.deposit.switch_text', 'Ce navigateur oubliera l’accès de {{name}}. Les champs du poste déjà remplis sont gardés.', { name: access?.companyName ?? '' })}
                    confirmLabel={t('company.deposit.switch_confirm', 'Une autre entreprise')}
                    cancelLabel={t('company.deposit.switch_cancel', 'Rester avec {{name}}', { name: access?.companyName ?? '' })}
                    onConfirm={switchCompany} onCancel={() => setSwitchAsk(false)} />
            )}

            {/* ─── Aperçu : l'offre telle que les étudiants la verront ───────────── */}
            {previewOpen && (
                <EeConfirm testId="deposit-preview" busy={sending}
                    title={t('company.deposit.preview_title', 'Aperçu de votre offre')}
                    text={t('company.deposit.preview_text', 'Voici l’offre telle que les étudiants la verront après la relecture de l’équipe (délai annoncé : {{delay}}).', { delay: reviewDelay })}
                    confirmLabel={sending ? t('company.access.sending', 'Envoi…')
                        : editOffer ? t('company.deposit.submit_edit', 'Enregistrer les modifications') : t('company.deposit.submit', 'Déposer l’offre')}
                    cancelLabel={t('company.access.recap_edit', 'Modifier')}
                    onConfirm={submit} onCancel={() => setPreviewOpen(false)}>
                    <div className="mt-4 space-y-3 bg-[#f5f5f7] p-4 text-left text-sm text-[#1d1d1f]">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-[#86868b]">
                            {t('company.deposit.on_behalf', 'Offre déposée au nom de')} {previewCompany}
                            {hasAccess ? ` · ${access?.contactName ?? ''}` : contactName ? ` · ${contactName}` : ''}
                        </p>
                        <p className="text-lg font-bold">{post.title}</p>
                        <p className="text-[13px] text-[#6e6e73]">
                            {[previewCompany, post.location, contractLabel, post.remoteWork ? remoteLabels[post.remoteWork as RemoteWork] : null]
                                .filter(Boolean).join(' · ')}
                        </p>
                        <p className="whitespace-pre-wrap">{post.missions.trim()}</p>
                        {post.candidateProfile.trim() && (
                            <p className="whitespace-pre-wrap">
                                <strong>{t('company.deposit.p_profile', 'Profil recherché :')}</strong>{'\n'}{post.candidateProfile.trim()}
                            </p>
                        )}
                        <p className="text-[13px] text-[#6e6e73]">
                            {t('company.deposit.p_rhythm', 'Rythme :')} {post.rhythm.trim()}
                            {post.salary.trim() ? ` · ${t('company.deposit.p_salary', 'Rémunération :')} ${post.salary.trim()}` : ''}
                            {` · ${t('company.deposit.p_start', 'Démarrage :')} ${post.startDate.split('-').reverse().join('/')}`}
                        </p>
                        <p className="text-[13px] text-[#6e6e73]">
                            {post.programsUnknown
                                ? t('company.deposit.p_unknown', 'Formation(s) : au choix de l’équipe du Pôle Entreprises')
                                : `${t('company.deposit.p_programs', 'Formation(s) visée(s) :')} ${post.programSlugs.map(programName).join(', ')}`}
                        </p>
                        <p className="text-[13px] text-[#6e6e73]" data-testid="preview-routing">
                            {t('company.deposit.p_routing', 'Candidatures :')} {post.candidateRouting ? routingLabels[post.candidateRouting] : ''} ({applyEmail})
                        </p>
                    </div>
                    {sending && <p className="mt-3 flex items-center gap-2 text-sm text-[#6e6e73]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('company.access.sending', 'Envoi…')}</p>}
                </EeConfirm>
            )}
        </section>
    );
}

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

/**
 * Choix unique en cartes : un appui, tout est lisible d'un coup d'œil (téléphone compris). onMouseDown : le champ
 * précédent ne se vérifie qu'après l'appui, la page ne bouge donc pas sous le doigt.
 */
function ChoiceCards<T extends string>({ id, name, label, value, options, onPick }: {
    id: string; name: string; label: string; value: T | ''; options: { value: T; label: string }[]; onPick: (value: T) => void;
}) {
    return (
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" id={id} aria-label={label} tabIndex={-1}>
            {options.map((o) => (
                <label key={o.value} onMouseDown={(e) => e.preventDefault()} className={`flex cursor-pointer items-center gap-2.5 px-3 py-3 text-sm font-semibold ${value === o.value ? 'bg-[#2f63ee]/10 text-[#2f63ee] shadow-[inset_0_0_0_2px_#2f63ee]' : 'bg-[#f5f5f7] text-[#1d1d1f]'}`}>
                    <input type="radio" name={name} className="shrink-0 accent-[#2f63ee]" value={o.value} checked={value === o.value}
                        onChange={(e) => { e.currentTarget.focus({ preventScroll: true }); onPick(o.value); }} />
                    {o.label}
                </label>
            ))}
        </div>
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
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#2f63ee]">{icon}</span>
            {children}
        </div>
    );
}
