import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    BadgeCheck, Briefcase, CalendarDays, CheckCircle2, Copy, Loader2, MailQuestion, MapPin, PenLine, Send, XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EeConfirm } from '../../../components/company/EeModal';
import { errorFeedback, successFeedback, tapFeedback } from '../../../components/company/feedback';
import { serverError } from '../../../components/company/fieldChecks';
import { useCompanyAccess } from '../../../components/company/useCompanyAccess';
import { useCompanyDirectory } from './useCompanyDirectory';
import { fetchMyOffers, markOfferFilled, type MyCompanyOffer } from '../../../api-s/requests/CompanySpaceRequest';

const MY_OFFERS_KEY = ['company-space', 'my-offers'] as const;

/**
 * Lot 15.6 (étape 3) : « Mes offres » — les offres de CETTE entreprise seulement (celle du cookie d'accès), avec leur
 * statut, le motif de refus, les formations visées ; Modifier (en relecture seulement), « Poste pourvu » (retire
 * l'offre publiée), Dupliquer (préremplit le dépôt) ; et les demandes envoyées (« Ce profil m'intéresse »).
 */
export default function CompanyOffersPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: access, isLoading: accessLoading } = useCompanyAccess();
    const { data: directory } = useCompanyDirectory();
    const hasAccess = !!access?.active;
    const { data, isLoading } = useQuery({
        queryKey: MY_OFFERS_KEY, queryFn: fetchMyOffers, enabled: hasAccess, retry: false, staleTime: 30_000,
    });
    const [fillAsk, setFillAsk] = useState<MyCompanyOffer | null>(null);
    const [filling, setFilling] = useState(false);

    const reviewDelay = directory?.texts.offerReviewDelay ?? t('company.deposit.delay_default', '2 jours ouvrés');

    const markFilled = async () => {
        if (!fillAsk || filling) return;
        setFilling(true);
        try {
            await markOfferFilled(fillAsk.id);
            successFeedback(t('company.offers.filled_done', 'Offre retirée : le poste est pourvu. Bonne route !'));
            setFillAsk(null);
            await queryClient.invalidateQueries({ queryKey: MY_OFFERS_KEY });
        } catch (err) {
            const mapped = serverError(err, t('company.offers.filled_error', 'Impossible de retirer cette offre pour le moment.'));
            errorFeedback(mapped.message);
            setFillAsk(null);
        } finally {
            setFilling(false);
        }
    };

    return (
        <section className="bg-white px-5 pb-24 pt-24 sm:px-10 lg:pt-32" data-testid="my-offers-page">
            <div className="mx-auto w-full max-w-4xl">
                <p className="ee-serif text-lg text-[#2f63ee]">
                    {t('company.offers.kicker', 'Votre espace de suivi')}
                </p>
                <h1 className="ee-title mt-2 text-4xl sm:text-5xl">{t('company.offers.title', 'Mes offres')}</h1>

                {accessLoading || (hasAccess && isLoading) ? (
                    <div className="flex justify-center py-20" aria-busy="true">
                        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                    </div>
                ) : !hasAccess ? (
                    <div className="mt-8 space-y-4 rounded-2xl border border-slate-200 bg-[#f5f5f7] p-8" data-testid="offers-no-access">
                        <p className="font-semibold text-[#1d1d1f]">
                            {t('company.offers.no_access', 'Cette page suit vos offres : il faut un accès valable sur ce navigateur.')}
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <Link to="/entreprise/acces" className="ee-btn ee-btn-primary !text-[14px]" onClick={tapFeedback}>
                                {t('company.deposit.have_access', 'J’ai déjà un accès')}
                            </Link>
                            <Link to="/entreprise/deposer-une-offre" className="ee-btn ee-btn-quiet !text-[14px]" onClick={tapFeedback}>
                                {t('company.offers.first_deposit', 'Déposer une première offre')}
                            </Link>
                        </div>
                    </div>
                ) : (
                    <>
                        {(data?.offers.length ?? 0) === 0 ? (
                            <div className="mt-8 space-y-4 rounded-2xl border border-slate-200 bg-[#f5f5f7] p-8" data-testid="offers-empty">
                                <p className="font-semibold text-[#1d1d1f]">
                                    {t('company.offers.empty', 'Aucune offre déposée pour le moment.')}
                                </p>
                                <Link to="/entreprise/deposer-une-offre" className="ee-btn ee-btn-primary !text-[14px]" onClick={tapFeedback}>
                                    {t('company.offers.deposit', 'Déposer une offre')}
                                </Link>
                            </div>
                        ) : (
                            <ul className="mt-8 space-y-5" data-testid="offers-list">
                                {data?.offers.map((offer) => (
                                    <li key={offer.id}>
                                        <OfferCard offer={offer} reviewDelay={reviewDelay}
                                            onEdit={() => { tapFeedback(); navigate('/entreprise/deposer-une-offre', { state: { editOffer: offer } }); }}
                                            onDuplicate={() => { tapFeedback(); navigate('/entreprise/deposer-une-offre', { state: { duplicateOffer: offer } }); }}
                                            onFill={() => { tapFeedback(); setFillAsk(offer); }} />
                                    </li>
                                ))}
                            </ul>
                        )}

                        {/* Demandes envoyées (« Ce profil m'intéresse » / « Contactez-nous »). */}
                        {(data?.requests.length ?? 0) > 0 && (
                            <div className="mt-14">
                                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#1d1d1f]">
                                    <MailQuestion className="h-6 w-6 text-[#2f63ee]" aria-hidden="true" />
                                    {t('company.offers.requests', 'Vos demandes envoyées')}
                                </h2>
                                <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200" data-testid="requests-list">
                                    {data?.requests.map((r) => (
                                        <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
                                            <Send className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                            <span className="min-w-0 flex-1 font-medium text-[#1d1d1f]">
                                                {r.studentInitials
                                                    ? t('company.offers.request_profile', 'Profil {{initials}} — {{program}}',
                                                        { initials: r.studentInitials, program: r.programName ?? t('company.offers.request_general', 'demande générale') })
                                                    : (r.programName ?? t('company.offers.request_general', 'demande générale'))}
                                            </span>
                                            <span className="text-[13px] text-[#6e6e73]">{new Date(r.createdAt).toLocaleDateString('fr-FR')}</span>
                                            <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${r.handled ? 'bg-emerald-50 text-emerald-700' : 'bg-[#f5f5f7] text-[#6e6e73]'}`}>
                                                {r.handled ? t('company.offers.request_handled', 'Traitée') : t('company.offers.request_new', 'Reçue')}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </>
                )}
            </div>

            {fillAsk && (
                <EeConfirm testId="fill-confirm" busy={filling}
                    title={t('company.offers.fill_title', 'Poste pourvu ?')}
                    text={t('company.offers.fill_text', '« {{title}} » sera retirée des offres visibles des étudiants. Ce geste ne se défait pas ici : contactez le Pôle Entreprises pour la republier.', { title: fillAsk.title })}
                    confirmLabel={filling ? t('company.access.sending', 'Envoi…') : t('company.offers.fill_confirm', 'Oui, le poste est pourvu')}
                    cancelLabel={t('company.offers.fill_cancel', 'Garder l’offre en ligne')}
                    onConfirm={markFilled} onCancel={() => setFillAsk(null)} />
            )}
        </section>
    );
}

const STATUS: Record<MyCompanyOffer['status'], { labelKey: string; fallback: string; cls: string }> = {
    PENDING: { labelKey: 'company.offers.status_pending', fallback: 'En relecture', cls: 'bg-amber-50 text-amber-800' },
    APPROVED: { labelKey: 'company.offers.status_approved', fallback: 'Publiée', cls: 'bg-emerald-50 text-emerald-700' },
    REFUSED: { labelKey: 'company.offers.status_refused', fallback: 'Non retenue', cls: 'bg-rose-50 text-rose-700' },
};

function OfferCard({ offer, reviewDelay, onEdit, onDuplicate, onFill }: {
    offer: MyCompanyOffer; reviewDelay: string; onEdit: () => void; onDuplicate: () => void; onFill: () => void;
}) {
    const { t } = useTranslation();
    const status = STATUS[offer.status];
    const filled = !!offer.filledAt;
    return (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_2px_14px_rgba(0,0,0,0.05)]" data-testid="my-offer">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-lg font-bold text-[#1d1d1f]">{offer.title}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#6e6e73]">
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{offer.location}</span>
                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{new Date(offer.startDate).toLocaleDateString('fr-FR')}</span>
                        {offer.contractTypeLabel && <span className="inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" aria-hidden="true" />{offer.contractTypeLabel}</span>}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[12px] font-bold ${filled ? 'bg-slate-100 text-slate-600' : status.cls}`} data-testid="offer-status">
                    {filled ? t('company.offers.status_filled', 'Poste pourvu') : t(status.labelKey, status.fallback)}
                </span>
            </div>

            <p className="mt-3 text-sm text-[#1d1d1f]">
                {offer.programsUnknown
                    ? t('company.offers.programs_unknown', 'Formation(s) : au choix de l’équipe du Pôle Entreprises')
                    : `${t('company.offers.programs', 'Formation(s) visée(s) :')} ${offer.programNames.join(', ')}`}
            </p>

            {offer.status === 'PENDING' && (
                <p className="mt-2 flex items-center gap-1.5 text-[13px] text-[#6e6e73]">
                    <BadgeCheck className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                    {t('company.offers.pending_hint', 'L’équipe du Pôle Entreprises la relit (délai annoncé : {{delay}}).', { delay: reviewDelay })}
                </p>
            )}
            {offer.status === 'REFUSED' && offer.refusalReason && (
                <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-800" data-testid="refusal-reason">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span><strong>{t('company.offers.refusal', 'Motif :')}</strong> {offer.refusalReason}</span>
                </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
                {offer.editable && (
                    <button type="button" onClick={onEdit} data-testid="offer-edit"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#2f63ee] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2453d6] cursor-pointer">
                        <PenLine className="h-4 w-4" aria-hidden="true" /> {t('company.offers.edit', 'Modifier')}
                    </button>
                )}
                {offer.canMarkFilled && (
                    <button type="button" onClick={onFill} data-testid="offer-fill"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-[#1d1d1f] hover:bg-[#f5f5f7] cursor-pointer">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('company.offers.fill', 'Poste pourvu')}
                    </button>
                )}
                <button type="button" onClick={onDuplicate} data-testid="offer-duplicate"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-[#1d1d1f] hover:bg-[#f5f5f7] cursor-pointer">
                    <Copy className="h-4 w-4" aria-hidden="true" /> {t('company.offers.duplicate', 'Dupliquer')}
                </button>
            </div>
        </article>
    );
}
