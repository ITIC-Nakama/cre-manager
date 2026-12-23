import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, GraduationCap, Loader2, Mail, MapPin, Phone, Send, UserRound, X, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { fieldClass } from '../../../components/basics/fieldStyles';
import { useModalLayer } from '../../../hooks/useModalLayer';
import {
    approveCompanyOffer, fetchAdminPrograms, fetchCompanyOffers, refuseCompanyOffer, updateCompanyOffer,
} from '../../../api-s/requests/CompanySpaceRequest';
import type { AdminCompanyOffer, CompanyOfferEdit, CompanyOfferStatus } from '../../../api-s/requests/CompanySpaceRequest';
import { CONTRACT_TYPES_BASE_PATH, fetchAllReferenceData } from '../../../api-s/requests/ReferenceDataRequest';
import type { ContractTypeDetail } from '../../../types/models/JobOffer';
import { guessContractTypeId } from './offerContractGuess';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { NEW_REQUESTS_KEY } from './useNewCompanyRequestCount';

const OFFERS_KEY = ['company-space', 'offers'] as const;

/**
 * Lot 15.3 : « Offres à valider ». Les offres déposées par les entreprises (formulaire d'accès, adresse prouvée, ou
 * « Proposer une offre à ce candidat ») attendent ici. Relire, corriger, valider (publiée dans « Offres d'emploi »,
 * candidat visé prévenu dans sa messagerie) ou refuser (motif facultatif). Seuls les valideurs décident.
 */
export default function OffersTab() {
    const { t, i18n } = useTranslation();
    const [status, setStatus] = useState<CompanyOfferStatus>('PENDING');
    const [reviewing, setReviewing] = useState<AdminCompanyOffer | null>(null);
    const [refusing, setRefusing] = useState<AdminCompanyOffer | null>(null);
    const { data, isLoading, isError } = useQuery({ queryKey: [...OFFERS_KEY, status], queryFn: () => fetchCompanyOffers(status) });
    const date = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
    const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

    const filters: { key: CompanyOfferStatus; label: string }[] = [
        { key: 'PENDING', label: t('company_offers.filter_pending', 'À valider') },
        { key: 'APPROVED', label: t('company_offers.filter_approved', 'Validées') },
        { key: 'REFUSED', label: t('company_offers.filter_refused', 'Refusées') },
    ];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
                {filters.map((f) => (
                    <button key={f.key} type="button" onClick={() => setStatus(f.key)}
                        className={`px-3 py-1.5 rounded-full text-sm font-semibold border cursor-pointer ${status === f.key
                            ? 'bg-[#3f74ff] border-[#3f74ff] text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
                        {f.label}{f.key === 'PENDING' && data ? ` · ${data.pendingCount}` : ''}
                    </button>
                ))}
            </div>
            {data && !data.canDecide && (
                <p role="note" className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5">
                    {t('company_offers.read_only', 'Vous pouvez consulter ces offres. La décision revient aux valideurs choisis dans les Réglages.')}
                </p>
            )}
            {isError ? (
                <p className="text-sm text-red-500 py-10 text-center" role="alert">{t('company_offers.load_error', 'Les offres n’ont pas pu être chargées.')}</p>
            ) : isLoading || !data ? (
                <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
            ) : data.content.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">
                    {status === 'PENDING' ? t('company_offers.empty_pending', 'Aucune offre à valider.') : t('company_offers.empty', 'Aucune offre.')}
                </p>
            ) : (
                <ul className="space-y-3">
                    {data.content.map((o) => (
                        <li key={o.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-3" data-testid="company-offer">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900 dark:text-white">{o.title}</p>
                                    <p className="text-sm text-slate-600 dark:text-slate-300">
                                        <span className="font-semibold">{o.companyName}</span>
                                        <span className="text-slate-400"> · {t('company_offers.received', 'reçue le {{date}}', { date: date(o.createdAt) })}</span>
                                    </p>
                                </div>
                                {o.status === 'PENDING' && data.canDecide && (
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" onClick={() => setReviewing(o)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer">
                                            <CheckCircle2 className="h-4 w-4" /> {t('company_offers.review', 'Relire et valider')}
                                        </button>
                                        <button type="button" onClick={() => setRefusing(o)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                                            <XCircle className="h-4 w-4" /> {t('company_offers.refuse', 'Refuser')}
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                                {(o.programNames.length > 0 || o.programsUnknown) && (
                                    <span className="inline-flex items-center gap-1.5"><GraduationCap className="h-4 w-4 text-slate-400" />
                                        {o.programsUnknown
                                            ? t('company_offers.programs_unknown', 'Formation au choix de l’équipe')
                                            : o.programNames.join(', ')}
                                    </span>
                                )}
                                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-slate-400" />{day(o.startDate)}</span>
                                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-slate-400" />{o.location}</span>
                            </div>
                            {(o.contractTypeLabel || o.rhythm || o.remoteWork || o.salary) && (
                                <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="offer-details-156">
                                    {[o.contractTypeLabel, o.rhythm,
                                        o.remoteWork === 'ONSITE' ? t('company_offers.remote_onsite', 'Présentiel')
                                            : o.remoteWork === 'HYBRID' ? t('company_offers.remote_hybrid', 'Télétravail possible')
                                                : o.remoteWork === 'REMOTE' ? t('company_offers.remote_remote', 'Télétravail complet') : null,
                                        o.salary].filter(Boolean).join(' · ')}
                                </p>
                            )}
                            {o.candidateRouting && (
                                <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="offer-routing">
                                    <span className="font-semibold">{t('company_offers.routing', 'Candidatures :')}</span>{' '}
                                    {o.candidateRouting === 'SCHOOL'
                                        ? t('company_offers.routing_school', 'ITIC Paris présélectionne, puis envoie les profils à')
                                        : t('company_offers.routing_direct', 'les étudiants écrivent directement à')} {o.applyEmail ?? o.email}
                                </p>
                            )}
                            {o.missions && <p className="text-sm text-slate-600 dark:text-[#9aa0a6] whitespace-pre-wrap">{o.missions}</p>}
                            {o.candidateProfile && (
                                <p className="text-sm text-slate-600 dark:text-[#9aa0a6] whitespace-pre-wrap">
                                    <span className="font-semibold">{t('company_offers.profile', 'Profil recherché :')}</span> {o.candidateProfile}
                                </p>
                            )}
                            {o.studentName && (
                                <p className="inline-flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-200">
                                    <UserRound className="h-4 w-4 text-[#3f74ff]" />
                                    {t('company_offers.for_student', 'Proposée à :')}{' '}
                                    {o.studentId
                                        ? <Link to={`/supervisor/etudiants/${o.studentId}`} className="font-semibold text-[#3f74ff] hover:underline">{o.studentName}</Link>
                                        : <span className="font-semibold">{o.studentName}</span>}
                                    {o.studentPromotion && <span className="text-slate-400">({o.studentPromotion})</span>}
                                </p>
                            )}
                            {o.description && <p className="text-sm text-slate-600 dark:text-[#9aa0a6] whitespace-pre-wrap">{o.description}</p>}
                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{o.contactName}</span>
                                <a href={`mailto:${encodeURIComponent(o.email)}`} className="inline-flex items-center gap-1.5 text-[#3f74ff] hover:underline"><Mail className="h-4 w-4" />{o.email}</a>
                                {o.phone && <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><Phone className="h-4 w-4" />{o.phone}</a>}
                            </div>
                            {o.status !== 'PENDING' && o.decidedAt && (
                                <p className="text-xs text-slate-400">
                                    {o.status === 'APPROVED'
                                        ? t('company_offers.approved_by', 'Validée et publiée par {{name}} le {{date}}', { name: o.decidedBy ?? '—', date: date(o.decidedAt) })
                                        : t('company_offers.refused_by', 'Refusée par {{name}} le {{date}}', { name: o.decidedBy ?? '—', date: date(o.decidedAt) })}
                                    {o.refusalReason && <span className="block mt-1 text-slate-500 dark:text-slate-400 whitespace-pre-wrap">{t('company_offers.reason', 'Motif :')} {o.refusalReason}</span>}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {reviewing && <ReviewModal offer={reviewing} schoolEmail={data?.schoolEmail} onClose={() => setReviewing(null)} />}
            {refusing && <RefuseModal offer={refusing} onClose={() => setRefusing(null)} />}
        </div>
    );
}

function useOfferDecided() {
    const queryClient = useQueryClient();
    return () => {
        queryClient.invalidateQueries({ queryKey: OFFERS_KEY });
        queryClient.invalidateQueries({ queryKey: NEW_REQUESTS_KEY });
        queryClient.invalidateQueries({ queryKey: ['company-space', 'companies'] });
    };
}

/** Relecture : corriger l'offre, choisir le type de contrat et l'adresse de candidature, puis valider (ou enregistrer). */
function ReviewModal({ offer, schoolEmail, onClose }: { offer: AdminCompanyOffer; schoolEmail?: string | null; onClose: () => void }) {
    const { t } = useTranslation();
    useModalLayer();
    const decided = useOfferDecided();
    const [title, setTitle] = useState(offer.title);
    const [location, setLocation] = useState(offer.location);
    const [startDate, setStartDate] = useState(offer.startDate);
    const [description, setDescription] = useState(offer.description ?? '');
    // Réunion du 22/12 (n° 19) : si l'école présélectionne, les étudiants écrivent à l'école, pas à l'entreprise.
    const schoolRouted = offer.candidateRouting === 'SCHOOL';
    const [applyEmail, setApplyEmail] = useState(schoolRouted ? schoolEmail ?? '' : offer.applyEmail ?? offer.email);
    const [contractTypeId, setContractTypeId] = useState<string | null>(null);
    // Lot 15.6 : formations (ajout/retrait) et nouveaux champs du poste, tous éditables avant la décision.
    const [programIds, setProgramIds] = useState<string[]>(offer.programIds);
    const [rhythm, setRhythm] = useState(offer.rhythm ?? '');
    const [remoteWork, setRemoteWork] = useState(offer.remoteWork ?? '');
    const [missions, setMissions] = useState(offer.missions ?? '');
    const [candidateProfile, setCandidateProfile] = useState(offer.candidateProfile ?? '');
    const [salary, setSalary] = useState(offer.salary ?? '');
    const { data: contractTypes } = useQuery({
        queryKey: ['contract-types', 'active'],
        queryFn: () => fetchAllReferenceData<ContractTypeDetail>(`${CONTRACT_TYPES_BASE_PATH}/active/list`),
    });
    const { data: adminPrograms } = useQuery({ queryKey: ['company-space', 'programs'], queryFn: fetchAdminPrograms });
    const programName = (id: string) => adminPrograms?.find((p) => p.id === id)?.displayName
        ?? offer.programNames[offer.programIds.indexOf(id)] ?? id;
    // Corrections du 12/12 : le type de contrat est proposé d'après l'intitulé ; lot 15.6 : celui choisi par
    // l'entreprise passe en premier. Sinon aucun choix par défaut (le type reste obligatoire pour publier).
    const contract = contractTypeId ?? offer.contractTypeId ?? guessContractTypeId(offer.title, contractTypes);
    // Seuls les champs modifiés partent au serveur : une offre restée en file peut avoir une date de démarrage
    // déjà passée, que le serveur refuserait si on la renvoyait telle quelle en corrigeant seulement l'intitulé.
    const edits: CompanyOfferEdit = {};
    if (title.trim() !== offer.title) edits.title = title.trim();
    if (location.trim() !== offer.location) edits.location = location.trim();
    if (startDate !== offer.startDate) edits.startDate = startDate;
    if (description.trim() !== (offer.description ?? '').trim()) edits.description = description.trim();
    if (programIds.join(',') !== offer.programIds.join(',')) edits.programIds = programIds;
    if (rhythm.trim() !== (offer.rhythm ?? '').trim()) edits.rhythm = rhythm.trim();
    if (remoteWork !== (offer.remoteWork ?? '')) edits.remoteWork = remoteWork;
    if (missions.trim() !== (offer.missions ?? '').trim()) edits.missions = missions.trim();
    if (candidateProfile.trim() !== (offer.candidateProfile ?? '').trim()) edits.candidateProfile = candidateProfile.trim();
    if (salary.trim() !== (offer.salary ?? '').trim()) edits.salary = salary.trim();
    const today = new Date().toLocaleDateString('en-CA');
    const valid = title.trim().length >= 5 && location.trim() && startDate;
    // « Je ne sais pas, l'équipe choisira » : au moins une formation avant la publication (le serveur répond 400 sinon).
    const canPublish = valid && contract && programIds.length > 0 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(applyEmail.trim());

    const save = useMutation({
        mutationFn: () => updateCompanyOffer(offer.id, edits),
        onSuccess: () => { decided(); toast.success(t('company_admin.saved', 'Enregistré.')); },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    const approve = useMutation({
        mutationFn: () => approveCompanyOffer(offer.id, { ...edits, contractTypeId: contract, applyEmail: applyEmail.trim() }),
        onSuccess: () => {
            decided();
            toast.success(offer.studentId
                ? t('company_offers.approved_student', 'Offre publiée et transmise au candidat.')
                : t('company_offers.approved', 'Offre publiée dans « Offres d’emploi ».'));
            onClose();
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_offers.approve_error', 'L’offre n’a pas pu être validée.'))),
    });
    const busy = save.isPending || approve.isPending;
    const heading = t('company_offers.review_title', 'Relire l’offre de {{company}}', { company: offer.companyName });

    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 animate-fadeIn" role="dialog" aria-modal="true" aria-label={heading}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{heading}</h2>
                        <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-0.5">
                            {offer.studentName
                                ? t('company_offers.review_student', 'Une fois validée, elle est publiée et arrive dans la messagerie de {{name}}.', { name: offer.studentName })
                                : t('company_offers.review_public', 'Une fois validée, elle est publiée dans « Offres d’emploi » pour la formation visée.')}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('common.close', 'Fermer')}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <div className="p-5 space-y-4">
                    <Field label={t('company_offers.field_title', 'Intitulé du poste')}>
                        <input className={fieldClass(title.trim().length > 0 && title.trim().length < 5, false)} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
                    </Field>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label={t('company_offers.field_start', 'Date de démarrage')}>
                            <input type="date" className={fieldClass(false, false)} value={startDate} min={startDate < today ? undefined : today} onChange={(e) => setStartDate(e.target.value)} />
                        </Field>
                        <Field label={t('company_offers.field_location', 'Lieu')}>
                            <input className={fieldClass(false, false)} value={location} maxLength={150} onChange={(e) => setLocation(e.target.value)} />
                        </Field>
                    </div>
                    <Field label={t('company_offers.field_description', 'Description')}>
                        <textarea className={`${fieldClass(false, false)} min-h-[120px]`} value={description} maxLength={3000} onChange={(e) => setDescription(e.target.value)} />
                    </Field>

                    {/* Lot 15.6 : formations visées (ajout/retrait), reportées dans l'offre publiée. */}
                    <div className="space-y-1.5" data-testid="offer-programs">
                        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                            {t('company_offers.field_programs', 'Formations visées')}
                        </span>
                        {offer.programsUnknown && programIds.length === 0 && (
                            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400" data-testid="programs-unknown-note">
                                {t('company_offers.unknown_note', 'L’entreprise a laissé le choix à l’équipe : choisissez au moins une formation avant de publier.')}
                            </p>
                        )}
                        {programIds.length > 0 && (
                            <ul className="flex flex-wrap gap-2">
                                {programIds.map((id) => (
                                    <li key={id} className="flex items-center gap-1.5 rounded-full bg-[#3f74ff]/10 px-3 py-1.5 text-[13px] font-semibold text-[#3f74ff]">
                                        {programName(id)}
                                        <button type="button" aria-label={t('company_offers.remove_program', 'Retirer {{name}}', { name: programName(id) })}
                                            className="cursor-pointer" onClick={() => setProgramIds(programIds.filter((p) => p !== id))}>
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <select className={fieldClass(false, false)} value="" disabled={programIds.length >= 5}
                            onChange={(e) => { if (e.target.value) setProgramIds([...programIds, e.target.value]); }}
                            data-testid="offer-add-program">
                            <option value="">{programIds.length >= 5
                                ? t('company_offers.max_programs', '5 formations au plus')
                                : t('company_offers.add_program', 'Ajouter une formation…')}</option>
                            {(adminPrograms ?? []).filter((p) => !programIds.includes(p.id))
                                .map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
                        </select>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label={t('company_offers.field_rhythm', 'Rythme')}>
                            <input className={fieldClass(false, false)} value={rhythm} maxLength={300} onChange={(e) => setRhythm(e.target.value)} />
                        </Field>
                        <Field label={t('company_offers.field_remote', 'Télétravail')}>
                            <select className={fieldClass(false, false)} value={remoteWork} onChange={(e) => setRemoteWork(e.target.value)} data-testid="offer-remote">
                                <option value="">{t('company_offers.remote_none', 'Non précisé')}</option>
                                <option value="ONSITE">{t('company_offers.remote_onsite', 'Présentiel')}</option>
                                <option value="HYBRID">{t('company_offers.remote_hybrid', 'Télétravail possible')}</option>
                                <option value="REMOTE">{t('company_offers.remote_remote', 'Télétravail complet')}</option>
                            </select>
                        </Field>
                    </div>
                    <Field label={t('company_offers.field_missions', 'Missions confiées')}>
                        <textarea className={`${fieldClass(false, false)} min-h-[96px]`} value={missions} maxLength={3000} onChange={(e) => setMissions(e.target.value)} />
                    </Field>
                    <Field label={t('company_offers.field_profile', 'Profil recherché')}>
                        <textarea className={`${fieldClass(false, false)} min-h-[80px]`} value={candidateProfile} maxLength={3000} onChange={(e) => setCandidateProfile(e.target.value)} />
                    </Field>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label={t('company_offers.field_salary', 'Rémunération')}>
                            <input className={fieldClass(false, false)} value={salary} maxLength={150} onChange={(e) => setSalary(e.target.value)} />
                        </Field>
                        <Field label={t('company_offers.field_contract', 'Type de contrat')}>
                            <select className={fieldClass(false, false)} value={contract} onChange={(e) => setContractTypeId(e.target.value)} data-testid="offer-contract">
                                <option value="">{t('company_offers.field_contract_choose', 'Choisir')}</option>
                                {(contractTypes ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                            </select>
                        </Field>
                    </div>
                    <Field label={t('company_offers.field_apply_email', 'Adresse de candidature')}>
                        <input type="email" className={fieldClass(false, false)} value={applyEmail} maxLength={320} onChange={(e) => setApplyEmail(e.target.value)} data-testid="offer-apply-email" />
                        {schoolRouted && (
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                                {t('company_offers.routing_hint', 'L’entreprise a demandé une présélection par ITIC Paris : les étudiants écrivent à cette adresse de l’école, puis vous envoyez les profils à {{email}}.', { email: offer.applyEmail ?? offer.email })}
                            </span>
                        )}
                    </Field>
                </div>
                <div className="flex flex-wrap justify-end gap-2 p-5 border-t border-slate-100 dark:border-slate-800">
                    <button type="button" disabled={!valid || busy} onClick={() => save.mutate()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                        {t('company_offers.save', 'Enregistrer les corrections')}
                    </button>
                    <button type="button" disabled={!canPublish || busy} onClick={() => approve.mutate()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                        {approve.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        {t('company_offers.approve', 'Valider et publier')}
                    </button>
                </div>
            </div>
        </div>
    );
}

/** Refus : jamais publiée ; l'entreprise reçoit un e-mail avec le motif s'il y en a un. */
function RefuseModal({ offer, onClose }: { offer: AdminCompanyOffer; onClose: () => void }) {
    const { t } = useTranslation();
    useModalLayer();
    const decided = useOfferDecided();
    const [reason, setReason] = useState('');
    const refuse = useMutation({
        mutationFn: () => refuseCompanyOffer(offer.id, reason.trim()),
        onSuccess: () => { decided(); toast.success(t('company_offers.refused', 'Offre refusée : l’entreprise est prévenue.')); onClose(); },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_offers.refuse_error', 'Le refus n’a pas pu être enregistré.'))),
    });
    const heading = t('company_offers.refuse_title', 'Refuser l’offre « {{title}} »', { title: offer.title });
    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 animate-fadeIn" role="dialog" aria-modal="true" aria-label={heading}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{heading}</h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                    {t('company_offers.refuse_text', '{{company}} reçoit un e-mail. L’offre n’est jamais publiée.', { company: offer.companyName })}
                </p>
                <Field label={t('company_offers.reason_label', 'Motif (facultatif, envoyé à l’entreprise)')}>
                    <textarea className={`${fieldClass(false, false)} min-h-[96px]`} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
                </Field>
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        {t('common.cancel', 'Annuler')}
                    </button>
                    <button type="button" disabled={refuse.isPending} onClick={() => refuse.mutate()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer">
                        {refuse.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        {t('company_offers.refuse_confirm', 'Refuser l’offre')}
                    </button>
                </div>
            </div>
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
            {children}
        </label>
    );
}
