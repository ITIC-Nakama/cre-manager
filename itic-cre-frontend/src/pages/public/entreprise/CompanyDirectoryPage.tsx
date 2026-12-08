import { Link } from 'react-router-dom';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCompanyDirectory } from './useCompanyDirectory';
import { LEVEL_LABEL, levelColor, tint } from '../../../components/company/levelColors';

/**
 * /entreprise/candidats : répertoire niveau → domaine → formation, avec le nombre de CV.
 * Lot 15.1 : seules les formations qui ont au moins un CV y figurent (calcul du serveur) ; une couleur par niveau, avec légende.
 * La couleur reste décorative (pastille, barre, fond léger) : les textes gardent leur contraste. Jamais en couleur de
 * bordure : le mode sombre impose celle des cartes (index.css, !important).
 */
export default function CompanyDirectoryPage() {
    const { t } = useTranslation();
    const { data, isLoading } = useCompanyDirectory();
    if (isLoading || !data) {
        return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
    }
    return (
        <div className="space-y-8">
            <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{t('company.directory.title', 'Répertoire de nos candidats')}</h1>
                <p className="text-slate-600 dark:text-[#9aa0a6]">
                    {t('company.directory.subtitle', 'Choisissez une formation pour consulter les CV de nos étudiants.')}
                </p>
                {data.levels.length > 0 && (
                    <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label={t('company.directory.legend', 'Légende des niveaux')} data-testid="level-legend">
                        {data.levels.map((level) => (
                            <li key={level.level}>
                                <a href={`#${level.level.toLowerCase()}`} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:underline">
                                    <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: levelColor(data.levelColors, level.level) }} />
                                    {LEVEL_LABEL[level.level]}
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {data.levels.length === 0 && (
                <p className="text-slate-500 dark:text-[#9aa0a6]" data-testid="directory-empty">
                    {t('company.directory.empty', 'Aucun CV n’est disponible pour le moment. Revenez bientôt ou contactez-nous.')}
                </p>
            )}
            {data.levels.map((level) => {
                const color = levelColor(data.levelColors, level.level);
                return (
                    <section key={level.level} id={level.level.toLowerCase()} className="space-y-4 scroll-mt-6" data-level={level.level}>
                        <h2 className="flex items-center gap-3 text-xl font-bold text-slate-900 dark:text-white">
                            <span aria-hidden="true" className="h-6 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                            {LEVEL_LABEL[level.level]}
                        </h2>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {level.domains.map((domain) => (
                                <div key={domain.domain} data-testid="domain-card"
                                    className="relative overflow-hidden bg-white dark:bg-[#15171f] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 pt-5">
                                    {/* Barre de couleur à part : le mode sombre impose la couleur des bordures (index.css, !important). */}
                                    <span aria-hidden="true" data-testid="level-accent" className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} />
                                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white px-2 pb-2">{domain.domain}</h3>
                                    <ul>
                                        {domain.programs.map((p) => (
                                            <li key={p.slug}>
                                                <Link to={`/entreprise/candidats/${p.slug}`}
                                                    className="flex items-center justify-between gap-3 px-2 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-[#1e2130] group">
                                                    <span className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-[#3f74ff]">{p.label}</span>
                                                    <span className="flex items-center gap-1 shrink-0">
                                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full text-slate-800 dark:text-slate-100"
                                                            style={{ backgroundColor: tint(color, '26') }}>
                                                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                                                            {t('company.cv_count', '{{count}} CV', { count: p.cvCount })}
                                                        </span>
                                                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-[#3f74ff]" />
                                                    </span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}
