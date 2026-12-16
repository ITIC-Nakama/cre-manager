import { ArrowUpRight, BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMyFormation } from '../../hooks/useMyFormation';

/**
 * Lot 15.9 (demande de Jules du 16/12) : bloc « Ma fiche formation » du tableau de bord, dans la carte Progression.
 * Nouvel onglet, comme avant. Pas de fiche pour la formation : rien (jamais de lien mort).
 */
export function MyFormationBlock() {
    const { t } = useTranslation();
    const { data } = useMyFormation();
    if (!data?.pedagogyUrl) return null;
    return (
        <a href={data.pedagogyUrl} target="_blank" rel="noopener noreferrer" data-testid="my-formation-block"
            className="group mt-1 flex items-center gap-3 rounded-2xl border border-[#3d76ff]/25 bg-[#3d76ff]/5 p-3.5 transition-colors hover:border-[#3d76ff]/60 hover:bg-[#3d76ff]/10">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3d76ff] text-white">
                <BookOpen className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{t('student.my_formation', 'Ma fiche formation')}</span>
                <span className="block line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {[data.fullName ?? data.formation, data.levelName].filter(Boolean).join(' · ')}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t('student.my_formation_hint', 'Durées de stage, missions acceptées, entreprises d’accueil')}
                </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3d76ff] shadow-sm dark:bg-[#15171f]">
                {t('student.my_formation_open', 'Ouvrir')} <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
        </a>
    );
}

/** Lot 15.9 : pastille « Ma fiche formation » du Profil, juste après le grade. Pas de fiche : rien. */
export function MyFormationStat() {
    const { t } = useTranslation();
    const { data } = useMyFormation();
    if (!data?.pedagogyUrl) return null;
    return (
        <a href={data.pedagogyUrl} target="_blank" rel="noopener noreferrer" data-testid="my-formation-stat"
            className="inline-flex items-center gap-2.5 h-16 pl-2.5 pr-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 hover:border-[#3d76ff]/60 transition-colors">
            <BookOpen className="h-8 w-8 text-[#3d76ff] shrink-0" strokeWidth={2} />
            <span className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-500/70 dark:text-blue-400/60">
                    {t('student.my_formation', 'Ma fiche formation')}
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-bold text-[#3d76ff]">
                    {data.badge ?? data.formation} <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
            </span>
        </a>
    );
}

/** Ancien bouton (conservé pour compatibilité) : même lien que le bloc. */
export default function MyFormationButton() {
    return <MyFormationBlock />;
}
