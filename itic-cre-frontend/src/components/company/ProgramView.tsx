import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BriefcaseBusiness, CalendarClock, Eye, FilterX, GraduationCap, HeartHandshake, MapPin, Repeat, UserRoundSearch, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import AccessRequestModal from './AccessRequestModal';
import FullProfileModal, { CvQuickView, Info, Skills } from './FullProfileModal';
import TalentLinks from './TalentLinks';
import InterestModal from './InterestModal';
import { LEVEL_LABEL } from './levelColors';
import { COMPANY_ACCESS_KEY, useCompanyAccess } from './useCompanyAccess';
import { Reveal } from './motionKit';
import { formationPhoto } from './photos';
import { Photo } from './Photo';
import CandidateAvatar from './CandidateAvatar';
import { tapFeedback } from './feedback';
import type { CompanyCandidate, CompanyProgramPage } from '../../api-s/requests/CompanySpaceRequest';
import { FILTER_KEYS, type FilterKey, type ProgramFilters } from './programFilters';



/** Valeurs distinctes d'un champ des cartes, dans l'ordre d'apparition. */
function distinct(values: (string | null | undefined)[]): string[] {
    return [...new Set(values.filter((v): v is string => !!v && v.trim() !== ''))];
}

/**
 * Page d'une formation. Lot 15.2 : cartes anonymisées pour tous, sans rien remplir (initiales, formation, rythme,
 * début possible, zone, 3 compétences clés). « Voir le profil complet » : avec un accès, le profil (nom, CV, portfolio) ;
 * sans accès, le formulaire court à deux choix. Lot 15.3 : « Proposer une offre » (avec un accès ; sinon le même
 * formulaire). Sert aussi à l'aperçu du back-office (boutons désactivés, aucun appel).
 */
export default function ProgramView({ page, preview = false, hideHeading = false, filters: controlled, onFiltersChange }: {
    page: CompanyProgramPage;
    preview?: boolean;
    /** La page publique affiche elle-même le titre dans l'en-tête étoilé (réunion du 22/12). */
    hideHeading?: boolean;
    /** Lot 15.6 : filtres contrôlés par le parent (la page publique les garde dans l'adresse) ; sinon état local. */
    filters?: ProgramFilters;
    onFiltersChange?: (next: ProgramFilters) => void;
}) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    // isFetched : la photo attend de savoir si l'entreprise a proposé une offre (une seule requête, nette ou floue).
    const { data: access, isFetched: accessKnown } = useCompanyAccess(!preview);
    const navigate = useSafeNavigate();
    const [profileOf, setProfileOf] = useState<CompanyCandidate | null>(null);
    const [askAccess, setAskAccess] = useState<CompanyCandidate | null>(null);
    const [cvOf, setCvOf] = useState<CompanyCandidate | null>(null);
    const [interestFor, setInterestFor] = useState<CompanyCandidate | null>(null);
    const hasAccess = !preview && !!access?.active;

    // Lot 15.6 : filtres sans serveur. L'aperçu du back-office (et tout parent qui ne les contrôle pas) garde un
    // état local, sans rien écrire dans l'adresse.
    const [localFilters, setLocalFilters] = useState<ProgramFilters>({});
    const filters = controlled ?? localFilters;
    const applyFilters = onFiltersChange ?? setLocalFilters;
    const filterOf = useCallback((k: FilterKey) => filters[k] ?? '', [filters]);
    const setFilter = (k: FilterKey, v: string) => {
        const next = { ...filters };
        if (v) next[k] = v;
        else delete next[k];
        applyFilters(next);
    };
    const clearFilters = () => applyFilters({});
    const activeFilters = FILTER_KEYS.filter((k) => filterOf(k) !== '');
    const filtered = useMemo(() => page.candidates.filter((c) =>
        (filterOf('rythme') === '' || c.rhythm === filterOf('rythme'))
        && (filterOf('dispo') === '' || c.availability === filterOf('dispo'))
        && (filterOf('departement') === '' || c.zone === filterOf('departement'))
        && (filterOf('competence') === '' || c.skills.includes(filterOf('competence')))),
    [page.candidates, filterOf]);
    const options: Record<FilterKey, string[]> = useMemo(() => ({
        rythme: distinct(page.candidates.map((c) => c.rhythm)),
        dispo: distinct(page.candidates.map((c) => c.availability)),
        departement: distinct(page.candidates.map((c) => c.zone)),
        competence: distinct(page.candidates.flatMap((c) => c.skills)).sort((a, b) => a.localeCompare(b, 'fr')),
    }), [page.candidates]);

    // Accès pas encore connu (réponse en route, erreur réseau) : on tente le profil, le serveur répond 403 sans accès.
    const openProfile = (c: CompanyCandidate) => {
        if (access?.active === false) setAskAccess(c);
        else setProfileOf(c);
    };
    // Lot 15.8 (point 5) : sans accès, « Proposer une offre » ouvre le même formulaire que « Déposer une offre »,
    // formation du profil cochée d'avance.
    const proposeOffer = (c: CompanyCandidate) => {
        navigate?.('/entreprise/deposer-une-offre', {
            state: { fromProfile: { slug: page.slug, studentId: c.id, name: c.name, formation: c.formation } },
        });
    };
    // Un accès perdu entre-temps (403) rouvre le formulaire d'accès.
    const accessLost = useCallback(() => {
        const from = profileOf ?? cvOf ?? interestFor;
        setProfileOf(null);
        setCvOf(null);
        setInterestFor(null);
        queryClient.invalidateQueries({ queryKey: COMPANY_ACCESS_KEY });
        setAskAccess(from ?? ({} as CompanyCandidate));
    }, [queryClient, profileOf, cvOf, interestFor]);

    return (
        <div className="space-y-6">
            <div className="space-y-3">
                {!hideHeading && (
                    <>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#3f74ff]">
                            {LEVEL_LABEL[page.level] ?? page.level} · {page.domain}
                        </p>
                        <h1 className="ee-title text-slate-900 dark:text-white">{page.displayName}</h1>
                        <p className="max-w-2xl text-[17px] leading-relaxed text-slate-600 dark:text-[#9aa0a6]">{page.intro}</p>
                    </>
                )}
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
                    {/* Lot 15.6 : filtres sans serveur (rythme, disponibilité, département, compétence), gardés dans l'adresse. */}
                    <div className="flex flex-wrap items-end gap-3" data-testid="program-filters">
                        <FilterSelect id="filter-rythme" label={t('company.filters.rhythm', 'Rythme')} value={filterOf('rythme')}
                            options={options.rythme} all={t('company.filters.all', 'Tous')} onChange={(v) => setFilter('rythme', v)} />
                        <FilterSelect id="filter-dispo" label={t('company.filters.availability', 'Disponibilité')} value={filterOf('dispo')}
                            options={options.dispo} all={t('company.filters.all', 'Tous')} onChange={(v) => setFilter('dispo', v)} />
                        <FilterSelect id="filter-departement" label={t('company.filters.zone', 'Département')} value={filterOf('departement')}
                            options={options.departement} all={t('company.filters.all', 'Tous')} onChange={(v) => setFilter('departement', v)} />
                        <FilterSelect id="filter-competence" label={t('company.filters.skill', 'Compétence')} value={filterOf('competence')}
                            options={options.competence} all={t('company.filters.all', 'Toutes')} onChange={(v) => setFilter('competence', v)} />
                        {activeFilters.length > 0 && (
                            <button type="button" onClick={() => { tapFeedback(); clearFilters(); }} data-testid="filters-clear"
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                                <FilterX className="h-4 w-4" /> {t('company.filters.clear', 'Tout effacer')}
                            </button>
                        )}
                    </div>
                    <p className="text-sm text-slate-500 dark:text-[#9aa0a6]" data-testid="filters-count">
                        {activeFilters.length > 0
                            ? t('company.program.filtered_count', '{{count}} profil(s) sur {{total}}', { count: filtered.length, total: page.candidates.length })
                            : t('company.program.count', '{{count}} CV disponible(s)', { count: page.candidates.length })}
                        {!preview && !access?.active && ` · ${t('company.program.anonymous_hint_v2', 'le nom complet et le CV s’affichent après une courte demande d’accès.')}`}
                    </p>
                    {filtered.length === 0 && (
                        <div className="flex flex-col items-center text-center gap-2 py-12 px-4 bg-white dark:bg-[#15171f] rounded-2xl border border-slate-200 dark:border-slate-800"
                            data-testid="filters-empty">
                            <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="font-semibold text-slate-700 dark:text-slate-200">{t('company.filters.empty_title', 'Aucun profil ne correspond à ces filtres')}</p>
                            <button type="button" onClick={() => { tapFeedback(); clearFilters(); }}
                                className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#2f63ee] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2453d6] cursor-pointer">
                                <FilterX className="h-4 w-4" /> {t('company.filters.clear', 'Tout effacer')}
                            </button>
                        </div>
                    )}
                    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {filtered.map((c, i) => (
                            <Reveal as="li" key={c.id} index={Math.min(i, 8)} className="h-full">
                                <div className="flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-[0_2px_18px_rgba(0,0,0,0.07)] transition-shadow hover:shadow-[0_10px_34px_rgba(0,0,0,0.12)] dark:bg-[#15171f]"
                                    data-testid="candidate-card">
                                    {/* Tuile galerie : photo d'ambiance de la formation, grande initiale par-dessus. */}
                                    <div className="relative h-28 overflow-hidden" aria-hidden="true">
                                        <Photo photo={formationPhoto(page.domain, c.formation)} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="h-full" />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
                                        <span className="absolute bottom-3 left-5 text-4xl font-bold leading-none text-white drop-shadow-sm">
                                            {c.initials}
                                        </span>
                                    </div>
                                    <div className="flex flex-1 flex-col p-5">
                                        {/* Corrections du 22/12 : photo à côté du nom, floue tant qu'aucune offre n'est proposée. */}
                                        <div className="flex items-center gap-3">
                                        <CandidateAvatar slug={page.slug} studentId={c.id} initials={c.initials} hasPhoto={c.hasPhoto}
                                            sharp={!!access?.photosVisible} enabled={!preview && accessKnown} />
                                        {/* Lot 15.8 (point 4) : « Inès B. » ; avec un accès, un clic ouvre la fiche. */}
                                        {hasAccess ? (
                                            <button type="button" onClick={() => { tapFeedback(); setProfileOf(c); }} data-testid="card-name"
                                                className="-mx-1 cursor-pointer rounded-md px-1 text-left font-bold leading-tight text-slate-900 hover:text-[#2f63ee] dark:text-white">
                                                {c.name}
                                            </button>
                                        ) : (
                                            <p className="font-bold text-slate-900 dark:text-white leading-tight" data-testid="card-name">{c.name}</p>
                                        )}
                                        </div>
                                        <dl className="mt-4 space-y-2 text-sm">
                                            <Info icon={<GraduationCap className="h-4 w-4" />} label={t('company.card.formation', 'Formation')} value={c.formation} />
                                            <Info icon={<Repeat className="h-4 w-4" />} label={t('company.card.rhythm', 'Rythme')} value={c.rhythm} />
                                            <Info icon={<CalendarClock className="h-4 w-4" />} label={t('company.card.availability', 'Disponibilité')} value={c.availability} />
                                            <Info icon={<MapPin className="h-4 w-4" />} label={t('company.card.zone', 'Zone')} value={c.zone} />
                                        </dl>
                                        <div className="mt-3 flex-1">{c.skills.length > 0 && <Skills skills={c.skills} declared={c.skillsDeclared} />}</div>
                                        {/* Lot 15.9 : GitHub et portfolio ; sans accès, un simple indicateur. */}
                                        {!preview && (
                                            <TalentLinks slug={page.slug} studentId={c.id} hasGithub={!!c.hasGithub} hasPortfolio={!!c.hasPortfolio}
                                                hasAccess={hasAccess} onAccessLost={accessLost} name={c.name} className="mt-3" />
                                        )}
                                        {hasAccess ? (
                                            <>
                                                {/* Lot 15.8 (point 6) : avec un accès, le CV directement et le formulaire à deux onglets. */}
                                                <button type="button" onClick={() => { tapFeedback(); setCvOf(c); }} data-testid="card-view-cv"
                                                    className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3f74ff] px-3 py-2.5 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:bg-[#2f63ee] active:scale-[0.97] cursor-pointer">
                                                    <Eye className="h-4 w-4" /> {t('company.card.view_cv', 'Voir le CV')}
                                                </button>
                                                <button type="button" onClick={() => { tapFeedback(); setInterestFor(c); }} data-testid="card-interested"
                                                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-[transform,background-color] duration-200 hover:bg-slate-50 active:scale-[0.97] cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                                                    <HeartHandshake className="h-4 w-4" /> {t('company.card.interested', 'Ce profil m’intéresse')}
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button type="button" onClick={() => { tapFeedback(); openProfile(c); }} disabled={preview}
                                                    title={preview ? t('company.card.preview_disabled', 'Désactivé dans l’aperçu') : undefined}
                                                    className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#3f74ff] px-3 py-2.5 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:bg-[#2f63ee] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                                                    <UserRoundSearch className="h-4 w-4" /> {t('company.card.full_profile', 'Voir le profil complet')}
                                                </button>
                                                <button type="button" disabled={preview} data-testid="propose-offer"
                                                    onClick={() => { tapFeedback(); proposeOffer(c); }}
                                                    title={preview ? t('company.card.preview_disabled', 'Désactivé dans l’aperçu') : undefined}
                                                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-[transform,background-color] duration-200 hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                                                    <BriefcaseBusiness className="h-4 w-4" /> {t('company.card.propose_offer', 'Proposer une offre')}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </ul>
                </>
            )}

            {profileOf && (
                <FullProfileModal slug={page.slug} studentId={profileOf.id} cardName={profileOf.name}
                    onClose={() => setProfileOf(null)} onAccessLost={accessLost} />
            )}
            {cvOf && <CvQuickView slug={page.slug} studentId={cvOf.id} onClose={() => setCvOf(null)} onAccessLost={accessLost} />}
            {interestFor && (
                <InterestModal slug={page.slug} candidate={{ id: interestFor.id, name: interestFor.name, formation: interestFor.formation }}
                    onClose={() => setInterestFor(null)} onAccessLost={accessLost} />
            )}
            {askAccess && (
                <AccessRequestModal slug={page.slug} retentionMonths={page.texts.companyRetentionMonths} onClose={() => setAskAccess(null)}
                    candidate={askAccess.id ? { id: askAccess.id, name: askAccess.name, formation: askAccess.formation } : null} />
            )}
        </div>
    );
}

/** Un filtre de la page (liste déroulante) : masqué quand les cartes n'offrent aucune valeur pour ce champ. */
function FilterSelect({ id, label, value, options, all, onChange }: {
    id: string; label: string; value: string; options: string[]; all: string; onChange: (v: string) => void;
}) {
    if (options.length === 0) return null;
    return (
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-[#9aa0a6]">
            {label}
            <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={id}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 cursor-pointer dark:border-slate-700 dark:bg-[#15171f] dark:text-slate-100">
                <option value="">{all}</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
        </label>
    );
}

/** Navigation, sauf dans l'aperçu du back-office monté hors d'un routeur (boutons désactivés). */
function useSafeNavigate() {
    const inRouter = useInRouterContext();
    // Le contexte du routeur ne change jamais pendant la vie du composant : l'appel reste stable d'un rendu à l'autre.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return inRouter ? useNavigate() : null;
}
