import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { fetchMyCompanySpace, updateMyCompanyPhoto } from '../../api-s/requests/CompanySpaceRequest';

const KEY = ['me', 'company-space'] as const;

/**
 * « Montrer ta photo aux entreprises ? » (réunion du 22/12, n° 20). Sans cette question, un étudiant qui a une photo
 * devait trouver un réglage au fond de son profil, et sa carte restait sans visage. Posée une seule fois : un oui ou un
 * non l'efface, et le réglage reste modifiable dans les paramètres. Son accord reste nécessaire (droit à l'image).
 */
export default function CompanyPhotoBanner() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: KEY, queryFn: fetchMyCompanySpace, retry: false });
    const answer = useMutation({
        mutationFn: updateMyCompanyPhoto,
        onSuccess: (next) => {
            queryClient.setQueryData(KEY, next);
            toast.success(next.photoVisible
                ? t('student.company_space.photo_yes_done', 'Ta photo s’affiche maintenant sur ta carte.')
                : t('student.company_space.photo_no_done', 'D’accord, ta photo reste masquée.'));
        },
        onError: () => toast.error(t('student.company_space.error', 'La préférence n’a pas pu être enregistrée.')),
    });
    if (!data?.visible || !data.hasPhoto || data.photoAsked !== false) return null;
    const button = 'rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3f74ff] focus-visible:ring-offset-2';

    return (
        <section aria-labelledby="company-photo-ask" data-testid="company-photo-ask"
            className="flex flex-col gap-4 rounded-2xl border border-[#3f74ff]/25 bg-[#3f74ff]/10 p-4 sm:flex-row sm:items-center sm:p-5">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3f74ff]/15 text-[#3f74ff] sm:flex">
                <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
                <h2 id="company-photo-ask" className="text-base font-bold text-slate-900 dark:text-white">
                    {t('student.company_space.photo_ask', 'Montrer ta photo aux entreprises ?')}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {t('student.company_space.photo_ask_body', 'Elle s’affichera sur ta carte, floutée tant que l’entreprise n’a pas proposé d’offre. Tu peux changer d’avis dans tes paramètres.')}
                </p>
            </div>
            <div className="flex gap-2">
                <button type="button" disabled={answer.isPending} onClick={() => answer.mutate(true)} className={`${button} bg-[#2f63ee] text-white hover:bg-[#2453d6]`}>
                    {t('student.company_space.photo_yes', 'Oui, la montrer')}
                </button>
                <button type="button" disabled={answer.isPending} onClick={() => answer.mutate(false)}
                    className={`${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200`}>
                    {t('student.company_space.photo_no', 'Non')}
                </button>
            </div>
        </section>
    );
}
