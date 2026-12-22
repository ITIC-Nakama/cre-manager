import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCompanyDirectory } from './useCompanyDirectory';
import { LEVEL_LABEL, levelColor, tint } from '../../../components/company/levelColors';
import { Reveal } from '../../../components/company/motionKit';
import { formationPhoto } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import { tapFeedback } from '../../../components/company/feedback';

/**
 * /entreprise/candidats : répertoire niveau → domaine → formation, avec le nombre de CV.
 * Lot 15.1 : seules les formations qui ont au moins un CV y figurent (calcul du serveur) ; une couleur par niveau,
 * avec légende. La couleur reste décorative (pastille, barre, fond léger), jamais en couleur de bordure.
 * Lot 15.5 : tuiles galerie — photo d'ambiance de la famille de formations, apparition en cascade.
 */
export default function CompanyDirectoryPage() {
    const { t } = useTranslation();
    const { data, isLoading } = useCompanyDirectory();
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
                    {data.levels.length > 0 && (
                        <Reveal index={2}>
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
                {data.levels.length === 0 && (
                    <p className="ee-body text-[#6e6e73]" data-testid="directory-empty">
                        {t('company.directory.empty', 'Aucun CV n’est disponible pour le moment. Revenez bientôt ou contactez-nous.')}
                    </p>
                )}
                {data.levels.map((level) => {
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

