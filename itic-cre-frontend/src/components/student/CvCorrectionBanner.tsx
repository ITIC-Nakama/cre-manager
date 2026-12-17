import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FilePen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CV_CORRECTION_SUMMARY_KEY, fetchCvCorrectionSummary } from '../../api-s/requests/CvCorrectionRequest';

/**
 * Lot 15.9 (demande de Jules du 16/12) : bandeau de rappel du tableau de bord, dans le style de « Complète ton
 * adresse ». Correction non lue : « Ton conseiller a relu ton CV » › « Voir les corrections ». Lue, CV toujours
 * « À corriger » : « Pense à déposer ton CV corrigé ». Disparaît quand une nouvelle version est déposée.
 */
export default function CvCorrectionBanner() {
    const { t } = useTranslation();
    const { data } = useQuery({ queryKey: CV_CORRECTION_SUMMARY_KEY, queryFn: fetchCvCorrectionSummary, staleTime: 30_000, retry: false });
    if (!data || (data.unread === 0 && !data.toCorrect)) return null;
    const unread = data.unread > 0;
    const text = unread
        ? (data.points > 0
            ? t('cv_correction.banner_points', 'Ton conseiller a relu ton CV : {{count}} points à corriger. Lis ses retours puis dépose ta version corrigée.', { count: data.points })
            : t('cv_correction.banner_read', 'Ton conseiller a relu ton CV. Lis ses retours puis dépose ta version corrigée.'))
        : t('cv_correction.banner_upload', 'Pense à déposer ton CV corrigé.');
    return (
        <div role="status" data-testid="cv-correction-banner"
            className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-sm">
            <span className="flex items-center gap-3 flex-1">
                <FilePen className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-amber-900 dark:text-amber-200">{text}</span>
            </span>
            <Link to={unread ? '/student/cv/corrections' : '/student/cv/depot'}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 shrink-0">
                {unread ? t('cv_correction.banner_open', 'Voir les corrections') : t('cv_correction.banner_upload_btn', 'Déposer mon CV corrigé')}
            </Link>
        </div>
    );
}
