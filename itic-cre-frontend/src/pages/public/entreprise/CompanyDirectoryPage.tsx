import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BriefcaseBusiness, CalendarClock, ChevronRight, Loader2, MapPin, MessagesSquare, Repeat, Search, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCompanyDirectory } from './useCompanyDirectory';
import { LEVEL_LABEL, levelColor, tint } from '../../../components/company/levelColors';
import { Reveal } from '../../../components/company/motionKit';
import { formationPhoto } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import { tapFeedback } from '../../../components/company/feedback';
import CompanyRequestModal from '../../../components/company/CompanyRequestModal';
import { searchCandidates, type CandidateSearchResults } from '../../../api-s/requests/CompanySpaceRequest';

/**
 * /entreprise/candidats : répertoire niveau → domaine → formation, avec le nombre de CV.
 * Lot 15.1 : seules les formations qui ont au moins un CV y figurent (calcul du serveur) ; une couleur par niveau,
 * avec légende. La couleur reste décorative (pastille, barre, fond léger), jamais en couleur de bordure.
 * Lot 15.5 : tuiles galerie — photo d'ambiance de la famille de formations, apparition en cascade.
 */
export default function CompanyDirectoryPage() {
    const { t } = useTranslation();
    const { data, isLoading } = useCompanyDirectory();
    // Lot 15.6 : « Je cherche… » sur tout l'annuaire (cartes anonymisées, groupées par formation).
    // La requête vit ici (abonnée dès l'ouverture, déclenchée par `enabled`) : un composant monté au moment
    // exact où sa requête se résout peut rater la notification et rester bloqué sur « chargement ».
    // Le champ « Je cherche… » de l'accueil arrive ici avec ?q=… : la recherche part d'emblée.
    const [params] = useSearchParams();
    const [typed, setTyped] = useState(() => params.get('q') ?? '');
    const [query, setQuery] = useState(() => (params.get('q') ?? '').trim());
    useEffect(() => {
        const timer = setTimeout(() => setQuery(typed.trim()), 450);
        return () => clearTimeout(timer);
    }, [typed]);
    const searching = query.length >= 2;
    const search = useQuery({
        queryKey: ['company-space', 'search', query],
        queryFn: () => searchCandidates(query),
        enabled: searching,
        staleTime: 60_000,
        retry: false,
    });
    if (isLoading || !data) {
        return (
            <div className="bg-white px-6 pb-24 pt-32 sm:pt-44" aria-busy="true">
                <div className="mx-auto max-w-6xl space-y-6">
                    <div className="ee-skeleton h-16 w-full max-w-xl" />
                    <div className="ee-skeleton h-5 w-80 max-w-full" />
                    <div className="grid gap-5 pt-6 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="ee-skeleton h-72" /><div className="ee-skeleton h-72" /><div className="ee-skeleton h-72" />
                    </div>
                </div>
            </div>
        );
    }
    return (
        <div className="bg-white pb-24 pt-32 sm:pt-44">
            <div className="mx-auto max-w-6xl space-y-14 px-6">
                <div className="max-w-3xl space-y-5">
                    <Reveal>
                        <h1 className="ee-title text-4xl sm:text-5xl">{t('company.directory.title', 'Répertoire de nos candidats')}</h1>
                    </Reveal>
                    <Reveal index={1}>
                        <p className="ee-subtitle text-[#6e6e73]">
                            {t('company.directory.subtitle', 'Choisissez une formation pour consulter les CV de nos étudiants.')}
                        </p>
                    </Reveal>
                    <Reveal index={2}>
                        <label className="relative block max-w-xl">
                            <span className="sr-only">{t('company.search.label', 'Je cherche un profil')}</span>
                            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6e6e73]" aria-hidden="true" />
                            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="candidate-search"
                                placeholder={t('company.search.placeholder_v2', 'Je cherche… (ex. : commerce, RH, 93, Excel)')}
                                className="min-h-[48px] w-full rounded-full border border-[#d2d2d7] bg-white py-3 pl-12 pr-4 text-[15px] font-medium text-[#1d1d1f] outline-none transition-colors focus:border-[#2f63ee] focus:ring-2 focus:ring-[#2f63ee]/30" />
                        </label>
                    </Reveal>
                    {data.levels.length > 0 && !searching && (
                        <Reveal index={3}>
                            <ul className="flex flex-wrap gap-2.5" aria-label={t('company.directory.legend', 'Légende des niveaux')} data-testid="level-legend">
                                {data.levels.map((level) => (
                                    <li key={level.level}>
                                        <a href={`#${level.level.toLowerCase()}`}
                                            className="inline-flex items-center gap-2 rounded-full bg-[#f5f5f7] px-4 py-2 text-sm font-semibold text-[#1d1d1f] transition-colors hover:bg-[#e8e8ed]">
                                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: levelColor(data.levelColors, level.level) }} />
                                            {LEVEL_LABEL[level.level]}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </Reveal>
                    )}
                </div>
                {searching && <SearchResults result={search.data} loading={search.isLoading} error={search.isError} />}
                {!searching && data.levels.length === 0 && (
                    <p className="ee-body text-[#6e6e73]" data-testid="directory-empty">
                        {t('company.directory.empty', 'Aucun CV n’est disponible pour le moment. Revenez bientôt ou contactez-nous.')}
                    </p>
                )}
                {!searching && data.levels.map((level) => {
                    const color = levelColor(data.levelColors, level.level);
                    return (
                        <section key={level.level} id={level.level.toLowerCase()} className="scroll-mt-28 space-y-6" data-level={level.level}>
                            <Reveal>
                                <h2 className="flex items-center gap-4 text-3xl font-bold tracking-tight text-[#1d1d1f] sm:text-4xl">
                                    <span aria-hidden="true" className="h-9 w-2 rounded-full" style={{ backgroundColor: color }} />
                                    {LEVEL_LABEL[level.level]}
                                </h2>
                            </Reveal>
                            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                                {level.domains.map((domain, i) => (
                                    <Reveal key={domain.domain} index={i} className="h-full">
                                        <div data-testid="domain-card"
                                            className="relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-[0_2px_18px_rgba(0,0,0,0.07)] transition-shadow hover:shadow-[0_10px_34px_rgba(0,0,0,0.12)] dark:bg-[#15171f]">
                                            {/* Barre de couleur à part : jamais en couleur de bordure (mode sombre du reste du site, index.css). */}
                                            <span aria-hidden="true" data-testid="level-accent" className="absolute inset-x-0 top-0 z-10 h-1.5" style={{ backgroundColor: color }} />
                                            <div className="relative h-36 overflow-hidden" aria-hidden="true">
                                                <Photo photo={formationPhoto(domain.domain)} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="h-full" />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                                                <span className="absolute bottom-3 left-5 text-4xl font-bold text-white drop-shadow-sm">
                                                    {domain.domain.charAt(0).toUpperCase()}
                                                </span>
                                            </div>
                                            <div className="flex flex-1 flex-col p-5 pt-4">
                                                <h3 className="text-base sm:text-lg font-bold tracking-tight text-[#1d1d1f] px-2 pb-2 dark:text-white">{domain.domain}</h3>
                                                <ul className="flex-1">
                                                    {domain.programs.map((p) => (
                                                        <li key={p.slug}>
                                                            <Link to={`/entreprise/candidats/${p.slug}`} viewTransition onClick={tapFeedback}
                                                                className="group flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-[#f5f5f7] dark:hover:bg-[#1e2130]">
                                                                <span className="font-semibold text-[#1d1d1f] group-hover:text-[#3f74ff] dark:text-slate-100">{p.displayName}</span>
                                                                <span className="flex shrink-0 items-center gap-1">
                                                                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold text-[#1d1d1f] dark:text-slate-100"
                                                                        style={{ backgroundColor: tint(color, '26') }}>
                                                                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                                                                        {t('company.cv_count', '{{count}} CV', { count: p.cvCount })}
                                                                    </span>
                                                                    <ChevronRight className="h-4 w-4 text-[#c7c7cc] transition-transform group-hover:translate-x-0.5 group-hover:text-[#3f74ff]" aria-hidden="true" />
                                                                </span>
                                                            </Link>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        </div>
                                    </Reveal>
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * Lot 15.6 : résultats de « Je cherche… » — mêmes cartes anonymisées que les pages des formations (§27),
 * groupées par formation, avec un lien vers la page de chaque formation (où tout se passe : profil, offre).
 */
function SearchResults({ result, loading, error }: { result?: CandidateSearchResults; loading: boolean; error?: boolean }) {
    const { t } = useTranslation();
    const [contactOpen, setContactOpen] = useState(false);
    // Relecture du 14/12 : sans ce cas, une erreur (dont la limite 429) laissait la roue tourner sans fin.
    if (error) {
        return (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center" data-testid="search-error">
                <Users className="h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="font-semibold text-slate-700">{t('company.search.error_title', 'La recherche n\u2019a pas abouti')}</p>
                <p className="text-sm text-[#6e6e73]">
                    {t('company.search.error_text', 'R\u00e9essayez dans quelques minutes, ou effacez le champ pour parcourir le r\u00e9pertoire.')}
                </p>
            </div>
        );
    }
    if (loading || !result) {
        return (
            <div className="flex justify-center py-16" aria-busy="true" data-testid="search-loading">
                <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
        );
    }
    const data = result;
    if (data.total === 0) {
        // Lot 15.8 (point 1) : jamais une page vide — formations du domaine le plus proche, dépôt d'offre, contact.
        const suggestions = data.suggestions ?? [];
        return (
            <div className="flex flex-col items-center gap-3 px-4 py-14 text-center" data-testid="search-empty">
                <Users className="h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="font-semibold text-slate-700">{t('company.search.empty_title', 'Aucun profil ne correspond à cette recherche')}</p>
                {suggestions.length > 0 ? (
                    <div className="w-full max-w-2xl space-y-3" data-testid="search-suggestions">
                        <p className="text-sm text-[#6e6e73]">
                            {t('company.search.suggestions_text', 'Ces formations du même domaine ont des CV disponibles :')}
                        </p>
                        <ul className="flex flex-wrap justify-center gap-2">
                            {suggestions.map((s) => (
                                <li key={s.slug}>
                                    <Link to={`/entreprise/candidats/${s.slug}`} viewTransition onClick={tapFeedback}
                                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#f5f5f7] px-4 py-2 text-sm font-semibold text-[#1d1d1f] transition-colors hover:bg-[#e8e8ed]">
                                        <span className="text-[#6e6e73]">{LEVEL_LABEL[s.level] ?? s.level}</span>
                                        {s.displayName}
                                        <span className="text-[#6e6e73]">· {t('company.cv_count', '{{count}} CV', { count: s.cvCount })}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : (
                    <p className="text-sm text-[#6e6e73]">
                        {t('company.search.empty_text_v2', 'Essayez un autre mot (métier, compétence, formation, département), ou laissez-nous chercher pour vous.')}
                    </p>
                )}
                <div className="mt-3 flex flex-wrap justify-center gap-3">
                    <Link to="/entreprise/deposer-une-offre" viewTransition onClick={tapFeedback} data-testid="search-empty-deposit"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#2f63ee] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2453d6]">
                        <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" /> {t('company.search.empty_deposit', 'Déposer une offre')}
                    </Link>
                    <button type="button" onClick={() => { tapFeedback(); setContactOpen(true); }} data-testid="search-empty-contact"
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#d2d2d7] px-5 py-2.5 text-sm font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]">
                        <MessagesSquare className="h-4 w-4" aria-hidden="true" /> {t('company.search.empty_contact', 'Le Pôle Entreprises cherche pour vous')}
                    </button>
                </div>
                {contactOpen && (
                    <CompanyRequestModal onClose={() => setContactOpen(false)}
                        initialMessage={t('company.search.contact_message', 'Bonjour, nous cherchons un profil « {{query}} » en alternance. Pouvez-vous nous proposer des candidats ?', { query: data.query })} />
                )}
            </div>
        );
    }
    return (
        <div className="space-y-12" data-testid="search-results">
            <p className="text-sm text-[#6e6e73]" aria-live="polite">
                {t('company.search.count', '{{count}} profil(s) trouvé(s)', { count: data.total })}
            </p>
            {data.groups.map((group) => (
                <section key={group.slug} className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-2xl font-bold tracking-tight text-[#1d1d1f] sm:text-3xl">{group.displayName}</h2>
                        <Link to={`/entreprise/candidats/${group.slug}`} viewTransition onClick={tapFeedback}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#f5f5f7] px-4 py-2 text-sm font-semibold text-[#1d1d1f] transition-colors hover:bg-[#e8e8ed]">
                            {t('company.search.open_program', 'Voir la formation')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {group.candidates.map((c) => (
                            <li key={c.id}>
                                <Link to={`/entreprise/candidats/${group.slug}`} viewTransition onClick={tapFeedback} data-testid="search-card"
                                    className="flex h-full flex-col rounded-[1.75rem] bg-white p-5 shadow-[0_2px_18px_rgba(0,0,0,0.07)] transition-shadow hover:shadow-[0_10px_34px_rgba(0,0,0,0.12)]">
                                    <p className="font-bold text-slate-900">{c.name}</p>
                                    <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
                                        {c.rhythm && <div className="flex items-center gap-2"><Repeat className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dd>{c.rhythm}</dd></div>}
                                        {c.availability && <div className="flex items-center gap-2"><CalendarClock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dd>{c.availability}</dd></div>}
                                        {c.zone && <div className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /><dd>{c.zone}</dd></div>}
                                    </dl>
                                    {c.skills.length > 0 && (
                                        <ul className="mt-3 flex flex-wrap gap-1.5">
                                            {c.skills.map((s) => (
                                                <li key={s} className="rounded-full bg-[#f5f5f7] px-2.5 py-1 text-xs font-semibold text-[#1d1d1f]">{s}</li>
                                            ))}
                                        </ul>
                                    )}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}
