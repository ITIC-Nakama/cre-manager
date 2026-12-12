import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BriefcaseBusiness, CalendarClock, GraduationCap, MapPin, Repeat, UserRoundSearch, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AccessRequestModal from './AccessRequestModal';
import FullProfileModal, { Info, Skills } from './FullProfileModal';
import ProposeOfferModal, { type OfferCandidate } from './ProposeOfferModal';
import { COMPANY_ACCESS_KEY, useCompanyAccess } from './useCompanyAccess';
import { Reveal } from './motionKit';
import { formationPhoto } from './photos';
import { Photo } from './Photo';
import { tapFeedback } from './feedback';
import type { CompanyCandidate, CompanyProgramPage } from '../../api-s/requests/CompanySpaceRequest';

const LEVEL_LABEL: Record<string, string> = { BTS: 'BTS', BACHELOR: 'Bachelor', MASTERE: 'Mastère' };

/**
 * Page d'une formation. Lot 15.2 : cartes anonymisées pour tous, sans rien remplir (initiales, formation, rythme,
 * début possible, zone, 3 compétences clés). « Voir le profil complet » : avec un accès, le profil (nom, CV, portfolio) ;
 * sans accès, le formulaire court à deux choix. Lot 15.3 : « Proposer une offre » (avec un accès ; sinon le même
 * formulaire). Sert aussi à l'aperçu du back-office (boutons désactivés, aucun appel).
 */
export default function ProgramView({ page, preview = false }: { page: CompanyProgramPage; preview?: boolean }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { data: access } = useCompanyAccess(!preview);
    const [profileOf, setProfileOf] = useState<CompanyCandidate | null>(null);
    const [askAccess, setAskAccess] = useState(false);
    const [offerFor, setOfferFor] = useState<OfferCandidate | null>(null);

    // Accès pas encore connu (réponse en route, erreur réseau) : on tente le profil, le serveur répond 403 sans accès.
    const openProfile = (c: CompanyCandidate) => {
        if (access?.active === false) setAskAccess(true);
        else setProfileOf(c);
    };
    // Lot 15.3 : même règle ; un accès perdu entre-temps (403 à l'envoi) rouvre le formulaire.
    const proposeOffer = (c: OfferCandidate) => {
        if (access?.active === false) setAskAccess(true);
        else setOfferFor(c);
    };
    const accessLost = useCallback(() => {
        setProfileOf(null);
        setOfferFor(null);
        queryClient.invalidateQueries({ queryKey: COMPANY_ACCESS_KEY });
        setAskAccess(true);
    }, [queryClient]);

    return (
        <div className="space-y-6">
            <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#3f74ff]">
                    {LEVEL_LABEL[page.level] ?? page.level} · {page.domain}
                </p>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">{page.displayName}</h1>
                <p className="max-w-2xl text-[17px] leading-relaxed text-slate-600 dark:text-[#9aa0a6]">{page.intro}</p>
                {page.texts.warningText && (
                    <p className="flex items-start gap-2 text-sm font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-4 py-3">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                        <span>{page.texts.warningText.replace(/^⚠️\s*/, '')}</span>
                    </p>
                )}
            </div>

            {page.candidates.length === 0 ? (
                <div className="flex flex-col items-center text-center gap-2 py-12 px-4 bg-white dark:bg-[#15171f] rounded-2xl border border-slate-200 dark:border-slate-800">
                    <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="font-semibold text-slate-700 dark:text-slate-200">{t('company.program.empty_title', 'Aucun CV disponible pour le moment')}</p>
                    <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                        {t('company.program.empty_text', 'Contactez-nous : l’équipe du Pôle Entreprises vous présentera les profils disponibles.')}
                    </p>
                </div>
            ) : (
                <>
                    <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                        {t('company.program.count', '{{count}} CV disponible(s)', { count: page.candidates.length })}
                        {!preview && !access?.active && ` · ${t('company.program.anonymous_hint', 'profils anonymes : le nom et le CV s’affichent après une courte demande d’accès.')}`}
                    </p>
                    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {page.candidates.map((c, i) => (
                            <Reveal as="li" key={c.id} index={Math.min(i, 8)} className="h-full">
                                <div className="flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-[0_2px_18px_rgba(0,0,0,0.07)] transition-shadow hover:shadow-[0_10px_34px_rgba(0,0,0,0.12)] dark:bg-[#15171f]"
                                    data-testid="candidate-card">
                                    {/* Tuile galerie : photo d'ambiance de la formation, grande initiale par-dessus. */}
                                    <div className="relative h-28 overflow-hidden" aria-hidden="true">
                                        <Photo photo={formationPhoto(page.domain, c.formation)} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="h-full" />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
                                        <span className="absolute bottom-3 left-5 text-4xl font-bold leading-none text-white drop-shadow-sm">
                                            {c.initials.replace(/[.\s]/g, '')}
                                        </span>
                                    </div>
                                    <div className="flex flex-1 flex-col p-5">
                                        <p className="font-bold text-slate-900 dark:text-white leading-tight">
                                            {t('company.card.anonymous_title', 'Profil {{initials}}', { initials: c.initials })}
                                        </p>
                                        <dl className="mt-4 space-y-2 text-sm">
                                            <Info icon={<GraduationCap className="h-4 w-4" />} label={t('company.card.formation', 'Formation')} value={c.formation} />
                                            <Info icon={<Repeat className="h-4 w-4" />} label={t('company.card.rhythm', 'Rythme')} value={c.rhythm} />
                                            <Info icon={<CalendarClock className="h-4 w-4" />} label={t('company.card.availability', 'Disponibilité')} value={c.availability} />
                                            <Info icon={<MapPin className="h-4 w-4" />} label={t('company.card.zone', 'Zone')} value={c.zone} />
                                        </dl>
                                        <div className="mt-3 flex-1">{c.skills.length > 0 && <Skills skills={c.skills} declared={c.skillsDeclared} />}</div>
                                        <button type="button" onClick={() => { tapFeedback(); openProfile(c); }} disabled={preview}
                                            title={preview ? t('company.card.preview_disabled', 'Désactivé dans l’aperçu') : undefined}
                                            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3f74ff] px-3 py-2.5 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:bg-[#2f63ee] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                                            <UserRoundSearch className="h-4 w-4" /> {t('company.card.full_profile', 'Voir le profil complet')}
                                        </button>
                                        <button type="button" disabled={preview} data-testid="propose-offer"
                                            onClick={() => { tapFeedback(); proposeOffer({ id: c.id, label: t('company.card.anonymous_title', 'Profil {{initials}}', { initials: c.initials }), formation: c.formation }); }}
                                            title={preview ? t('company.card.preview_disabled', 'Désactivé dans l’aperçu') : undefined}
                                            className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-[transform,background-color] duration-200 hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                                            <BriefcaseBusiness className="h-4 w-4" /> {t('company.card.propose_offer', 'Proposer une offre')}
                                        </button>
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </ul>
                </>
            )}

            {profileOf && (
                <FullProfileModal slug={page.slug} studentId={profileOf.id} onClose={() => setProfileOf(null)} onAccessLost={accessLost}
                    onProposeOffer={(c) => { setProfileOf(null); setOfferFor(c); }} />
            )}
            {offerFor && (
                <ProposeOfferModal slug={page.slug} candidate={offerFor} onClose={() => setOfferFor(null)} onAccessLost={accessLost} />
            )}
            {askAccess && <AccessRequestModal slug={page.slug} retentionMonths={page.texts.companyRetentionMonths} onClose={() => setAskAccess(false)} />}
        </div>
    );
}
