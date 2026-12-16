import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Code2, Globe } from 'lucide-react';
import { fetchMyLinks, MY_LINKS_KEY } from '../../../api-s/requests/StudentLinksRequest';

/**
 * Lot 15.9 (Jules, 16/12) : l'ancien champ « Mon portfolio » du Profil est remplacé par un renvoi vers la carte
 * « Mes liens » de Mon CV (GitHub, portfolio en lien ou en PDF), où les talents la trouvent.
 */
export default function MyLinksRenvoiCard() {
    const { t } = useTranslation();
    const { data } = useQuery({ queryKey: MY_LINKS_KEY, queryFn: fetchMyLinks });
    const count = data ? [data.githubUrl, data.portfolioUrl || (data.portfolioFile ? 'pdf' : null)].filter(Boolean).length : 0;
    return (
        <section data-testid="my-links-renvoi"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
            <span className="flex items-center gap-2 text-slate-500"><Code2 className="h-5 w-5" /><Globe className="h-5 w-5" /></span>
            <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{t('student.links.renvoi_title', 'GitHub et portfolio')}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {count > 0
                        ? t('student.links.renvoi_count', { count, defaultValue: '{{count}} lien(s) enregistré(s). Tes liens se gèrent maintenant dans Mon CV.' })
                        : t('student.links.renvoi_empty', 'Ajoute ton GitHub et ton portfolio dans Mon CV : les entreprises qui ont un accès les verront.')}
                </span>
            </span>
            <Link to="/student/cv/depot#mes-liens"
                className="self-start sm:self-auto inline-flex items-center px-3.5 py-2 rounded-xl bg-[#3f74ff] hover:bg-[#2f63ee] text-white text-sm font-semibold">
                {t('student.links.renvoi_btn', 'Gérer mes liens')}
            </Link>
        </section>
    );
}
