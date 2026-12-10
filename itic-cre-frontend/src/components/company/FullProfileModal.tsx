import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BriefcaseBusiness, CalendarClock, ExternalLink, Eye, GraduationCap, HeartHandshake, Loader2, MapPin, Repeat, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModalLayer } from '../../hooks/useModalLayer';
import PdfViewerModal from '../shared/PdfViewerModal';
import CompanyRequestModal from './CompanyRequestModal';
import type { OfferCandidate } from './ProposeOfferModal';
import { companyCvPath, fetchCompanyProfile } from '../../api-s/requests/CompanySpaceRequest';
import { safePortfolioHref } from '../../api-s/requests/StudentPortfolioRequest';

/**
 * Lot 15.2 : profil complet d'un candidat, pour une entreprise qui a un accès valable. Le serveur enregistre la
 * consultation (et celle du CV). Accès expiré ou retiré entre-temps (403) : onAccessLost rouvre le formulaire.
 */
export default function FullProfileModal({ slug, studentId, onClose, onAccessLost, onProposeOffer }: {
    slug: string; studentId: string; onClose: () => void; onAccessLost: () => void;
    /** Lot 15.3 : « Proposer une offre à ce candidat ». */
    onProposeOffer?: (candidate: OfferCandidate) => void;
}) {
    const { t } = useTranslation();
    useModalLayer();
    const [viewingCv, setViewingCv] = useState(false);
    const [interested, setInterested] = useState(false);
    const { data, isLoading, error } = useQuery({
        queryKey: ['company-space', 'profile', slug, studentId],
        queryFn: () => fetchCompanyProfile(slug, studentId),
        retry: false,
        // Le lien du CV est signé pour 15 minutes : jamais réutilisé depuis le cache.
        gcTime: 0,
        staleTime: 0,
        // Un retour sur l'onglet ne recharge pas le profil (chaque chargement compte une consultation).
        refetchOnWindowFocus: false,
    });
    const status = (error as { response?: { status?: number } } | null)?.response?.status;
    useEffect(() => {
        if (status === 403) onAccessLost();
    }, [status, onAccessLost]);

    const name = data ? `${data.firstName} ${data.lastName}` : '';
    const portfolio = data ? safePortfolioHref(data.portfolioUrl) : null;
    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 animate-fadeIn"
            role="dialog" aria-modal="true" aria-label={name || t('company.profile.title', 'Profil complet')}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto animate-scale-up">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-[#3f74ff] to-[#6d5efc] text-white font-bold flex items-center justify-center">
                            {data ? `${(data.firstName[0] ?? '').toUpperCase()}${(data.lastName[0] ?? '').toUpperCase()}` : ''}
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{name || t('company.profile.title', 'Profil complet')}</h2>
                            {data && <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">{data.formation}</p>}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                {isLoading ? (
                    <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                ) : !data ? (
                    <p className="p-8 text-center text-sm text-slate-500 dark:text-[#9aa0a6]">
                        {status === 403
                            ? t('company.profile.access_lost', 'Votre accès n’est plus valable : demandez un nouveau lien.')
                            : status === 429
                                ? t('company.profile.too_many', 'Trop de demandes en peu de temps : réessayez dans quelques minutes.')
                                : t('company.profile.unavailable', 'Ce profil n’est plus disponible.')}
                    </p>
                ) : (
                    <div className="p-5 space-y-5">
                        <dl className="grid gap-3 sm:grid-cols-2 text-sm">
                            <Info icon={<Users className="h-4 w-4" />} label={t('company.card.promotion', 'Promotion')} value={data.promotion} />
                            <Info icon={<GraduationCap className="h-4 w-4" />} label={t('company.card.formation', 'Formation')} value={data.formation} />
                            <Info icon={<Repeat className="h-4 w-4" />} label={t('company.card.rhythm', 'Rythme')} value={data.rhythm} />
                            <Info icon={<CalendarClock className="h-4 w-4" />} label={t('company.card.availability', 'Disponibilité')} value={data.availability} />
                            <Info icon={<MapPin className="h-4 w-4" />} label={t('company.card.zone', 'Zone')} value={data.zone} />
                        </dl>
                        {data.skills.length > 0 && <Skills skills={data.skills} declared={data.skillsDeclared} />}
                        <div className="grid gap-2 sm:grid-cols-2">
                            <button type="button" onClick={() => setViewingCv(true)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] cursor-pointer">
                                <Eye className="h-4 w-4" /> {t('company.card.view_cv', 'Voir le CV')}
                            </button>
                            <button type="button" onClick={() => setInterested(true)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                                <HeartHandshake className="h-4 w-4" /> {t('company.card.interested', 'Ce profil m’intéresse')}
                            </button>
                            {onProposeOffer && (
                                <button type="button" onClick={() => onProposeOffer({ id: data.id, label: name, formation: data.formation })}
                                    data-testid="profile-propose-offer"
                                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                                    <BriefcaseBusiness className="h-4 w-4" /> {t('company.offer.title', 'Proposer une offre à ce candidat')}
                                </button>
                            )}
                            {/* Lot 14 : portfolio dans un nouvel onglet, sans transmettre la page d'origine. */}
                            {portfolio && (
                                <a href={portfolio} target="_blank" rel="noopener noreferrer nofollow" data-testid="portfolio-link"
                                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#3f74ff]/30 text-[#2f5fe0] dark:text-[#8fb0ff] text-sm font-semibold hover:bg-[#3f74ff]/10">
                                    <ExternalLink className="h-4 w-4" /> {t('company.card.portfolio', 'Voir le portfolio')}
                                </a>
                            )}
                        </div>
                    </div>
                )}
            </div>
            {data && (
                <PdfViewerModal isOpen={viewingCv} url={viewingCv ? companyCvPath(data.cvToken) : ''}
                    fileName={`CV-${data.firstName}-${data.lastName}.pdf`} title={`${name} · ${data.formation}`}
                    onClose={() => setViewingCv(false)} />
            )}
            {data && interested && (
                <CompanyRequestModal candidate={{ id: data.id, name, formation: data.formation }} slug={slug} onClose={() => setInterested(false)} />
            )}
        </div>
    );
}

/** declared (lot 15.4) : compétences saisies par l'étudiant, non relues par l'école : mention sous la liste. */
export function Skills({ skills, declared = false }: { skills: string[]; declared?: boolean }) {
    const { t } = useTranslation();
    return (
        <div>
            <ul className="flex flex-wrap gap-1.5" aria-label="Compétences clés">
                {skills.map((s) => (
                    <li key={s} className="px-2.5 py-1 rounded-full bg-[#3f74ff]/10 text-[#2f5fe0] dark:text-[#8fb0ff] text-xs font-semibold">{s}</li>
                ))}
            </ul>
            {declared && (
                <p className="mt-1 text-[11px] italic text-slate-400 dark:text-slate-500" data-testid="skills-declared">
                    {t('company.skills_declared', 'Compétences déclarées par l’étudiant')}
                </p>
            )}
        </div>
    );
}

export function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
    if (!value) return null;
    return (
        <div className="flex items-start gap-2">
            <span className="text-slate-400 mt-0.5">{icon}</span>
            <div className="min-w-0">
                <dt className="text-xs text-slate-400 dark:text-slate-500">{label}</dt>
                <dd className="text-slate-700 dark:text-slate-200 font-medium">{value}</dd>
            </div>
        </div>
    );
}
