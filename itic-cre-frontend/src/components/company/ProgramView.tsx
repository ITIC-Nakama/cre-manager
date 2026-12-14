import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BriefcaseBusiness, CalendarClock, FilterX, GraduationCap, MapPin, Repeat, UserRoundSearch, Users } from 'lucide-react';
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
import { FILTER_KEYS, type FilterKey, type ProgramFilters } from './programFilters';

const LEVEL_LABEL: Record<string, string> = { BTS: 'BTS', BACHELOR: 'Bachelor', MASTERE: 'Mastère' };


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
export default function ProgramView({ page, preview = false, filters: controlled, onFiltersChange }: {
    page: CompanyProgramPage;
    preview?: boolean;
    /** Lot 15.6 : filtres contrôlés par le parent (la page publique les garde dans l'adresse) ; sinon état local. */
    filters?: ProgramFilters;
    onFiltersChange?: (next: ProgramFilters) => void;
}) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { data: access } = useCompanyAccess(!preview);
    const [profileOf, setProfileOf] = useState<CompanyCandidate | null>(null);
    const [askAccess, setAskAccess] = useState(false);
    const [offerFor, setOfferFor] = useState<OfferCandidate | null>(null);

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
                        {!preview && !access?.active && ` · ${t('company.program.anonymous_hint', 'profils anonymes : le nom et le CV s’affichent après une courte demande d’accès.')}`}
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
