import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ExternalLink, Eye, GraduationCap, HeartHandshake, Loader2, MapPin, Repeat, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import PdfViewerModal from '../shared/PdfViewerModal';
import InterestModal from './InterestModal';
import EeModal from './EeModal';
import { tapFeedback } from './feedback';
import { companyCvPath, fetchCompanyProfile } from '../../api-s/requests/CompanySpaceRequest';
import { safePortfolioHref } from '../../api-s/requests/StudentPortfolioRequest';

/**
 * Lot 15.2 : profil complet d'un candidat, pour une entreprise qui a un accès valable. Le serveur enregistre la
 * consultation (et celle du CV). Accès expiré ou retiré entre-temps (403) : onAccessLost rouvre le formulaire.
 * Lot 15.8 (point 6) : deux boutons, comme sur la carte — « Voir le CV » et « Ce profil m'intéresse » (formulaire à
 * deux onglets) ; « Proposer une offre à ce candidat » est retiré (« Déposer une offre » reste dans l'espace).
 */
export default function FullProfileModal({ slug, studentId, cardName, onClose, onAccessLost }: {
    slug: string; studentId: string;
    /** « Inès B. » : nom de la carte, repris dans « Ce profil m'intéresse ». */
    cardName?: string;
    onClose: () => void; onAccessLost: () => void;
}) {
    const { t } = useTranslation();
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
    // Échap sur la coquille ne doit pas fermer le profil tant qu'une fenêtre fille (CV, demande) est ouverte.
    const close = () => {
        if (!viewingCv && !interested) onClose();
    };
    return (
        <EeModal onClose={close} label={name || t('company.profile.title', 'Profil complet')}>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-black/5 bg-white/85 px-6 py-5 backdrop-blur-xl">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3f74ff] to-[#6d5efc] font-bold text-white">
                        {data ? `${(data.firstName[0] ?? '').toUpperCase()}${(data.lastName[0] ?? '').toUpperCase()}` : ''}
                    </span>
                    <div className="min-w-0">
                        <h2 className="truncate text-xl font-bold tracking-tight">{name || t('company.profile.title', 'Profil complet')}</h2>
                        {data && <p className="text-sm text-[#6e6e73]">{data.formation}</p>}
                    </div>
                </div>
                <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')}
                    className="ee-btn ee-btn-quiet -mr-2 h-9 w-9 shrink-0 !p-0">
                    <X className="h-4.5 w-4.5" />
                </button>
            </div>
            {isLoading ? (
                <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
            ) : !data ? (
                <p className="p-8 text-center text-sm text-[#6e6e73]">
                    {status === 403
                        ? t('company.profile.access_lost', 'Votre accès n’est plus valable : demandez un nouveau lien.')
                        : status === 429
                            ? t('company.profile.too_many', 'Trop de demandes en peu de temps : réessayez dans quelques minutes.')
                            : t('company.profile.unavailable', 'Ce profil n’est plus disponible.')}
                </p>
            ) : (
                <div className="space-y-5 px-6 py-5 sm:px-7">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                        <Info icon={<Users className="h-4 w-4" />} label={t('company.card.promotion', 'Promotion')} value={data.promotion} />
                        <Info icon={<GraduationCap className="h-4 w-4" />} label={t('company.card.formation', 'Formation')} value={data.formation} />
                        <Info icon={<Repeat className="h-4 w-4" />} label={t('company.card.rhythm', 'Rythme')} value={data.rhythm} />
                        <Info icon={<CalendarClock className="h-4 w-4" />} label={t('company.card.availability', 'Disponibilité')} value={data.availability} />
                        <Info icon={<MapPin className="h-4 w-4" />} label={t('company.card.zone', 'Zone')} value={data.zone} />
                    </dl>
                    {data.skills.length > 0 && <Skills skills={data.skills} declared={data.skillsDeclared} />}
                    <div className="grid gap-2 sm:grid-cols-2">
                        <button type="button" onClick={() => { tapFeedback(); setViewingCv(true); }}
                            className="ee-btn ee-btn-primary justify-center !text-sm">
                            <Eye className="h-4 w-4" aria-hidden="true" /> {t('company.card.view_cv', 'Voir le CV')}
                        </button>
                        <button type="button" onClick={() => { tapFeedback(); setInterested(true); }}
                            className="ee-btn justify-center !text-sm !ring-1 !ring-[#d2d2d7] text-[#1d1d1f] hover:bg-[#f5f5f7]">
                            <HeartHandshake className="h-4 w-4" aria-hidden="true" /> {t('company.card.interested', 'Ce profil m’intéresse')}
                        </button>
                        {/* Lot 14 : portfolio dans un nouvel onglet, sans transmettre la page d'origine. */}
                        {portfolio && (
                            <a href={portfolio} target="_blank" rel="noopener noreferrer nofollow" data-testid="portfolio-link"
                                className="ee-btn justify-center !text-sm !ring-1 !ring-[#3f74ff]/35 text-[#2f5fe0] hover:bg-[#3f74ff]/10 sm:col-span-2">
                                <ExternalLink className="h-4 w-4" aria-hidden="true" /> {t('company.card.portfolio', 'Voir le portfolio')}
                            </a>
                        )}
                    </div>
                </div>
            )}
            {data && (
                <PdfViewerModal isOpen={viewingCv} url={viewingCv ? companyCvPath(data.cvToken) : ''}
                    fileName={`CV-${data.firstName}-${data.lastName}.pdf`} title={`${name} · ${data.formation}`}
                    onClose={() => setViewingCv(false)} />
            )}
            {data && interested && (
                <InterestModal slug={slug} onClose={() => setInterested(false)} onAccessLost={onAccessLost}
                    candidate={{ id: data.id, name: cardName ?? `${data.firstName} ${(data.lastName[0] ?? '').toUpperCase()}.`, formation: data.formation }} />
            )}
        </EeModal>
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

/**
 * Lot 15.8 (point 6) : « Voir le CV » directement depuis la carte. Le profil est chargé (consultation enregistrée
 * comme aujourd'hui) pour obtenir le lien signé du CV, puis le PDF s'ouvre.
 */
export function CvQuickView({ slug, studentId, onClose, onAccessLost }: {
    slug: string; studentId: string; onClose: () => void; onAccessLost: () => void;
}) {
    const { t } = useTranslation();
    const { data, error } = useQuery({
        queryKey: ['company-space', 'profile', slug, studentId, 'cv'],
        queryFn: () => fetchCompanyProfile(slug, studentId),
        retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
    });
    const status = (error as { response?: { status?: number } } | null)?.response?.status;
    useEffect(() => {
        if (status === 403) onAccessLost();
    }, [status, onAccessLost]);
    if (error && status !== 403) {
        return (
            <EeModal onClose={onClose} label={t('company.card.view_cv', 'Voir le CV')} size="sm">
                <p className="p-8 text-center text-sm text-[#6e6e73]">
                    {status === 429
                        ? t('company.profile.too_many', 'Trop de demandes en peu de temps : réessayez dans quelques minutes.')
                        : t('company.profile.unavailable', 'Ce profil n’est plus disponible.')}
                </p>
            </EeModal>
        );
    }
    if (!data) {
        return (
            <EeModal onClose={onClose} label={t('company.card.view_cv', 'Voir le CV')} size="sm">
                <div className="flex justify-center py-12" aria-busy="true"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
            </EeModal>
        );
    }
    return (
        <PdfViewerModal isOpen url={companyCvPath(data.cvToken)} fileName={`CV-${data.firstName}-${data.lastName}.pdf`}
            title={`${data.firstName} ${data.lastName} · ${data.formation}`} onClose={onClose} />
    );
}
