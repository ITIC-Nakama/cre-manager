import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ExternalLink, Loader2 } from 'lucide-react';
import {
    fetchMyPortfolio, MY_PORTFOLIO_KEY, normalizePortfolioUrl, safePortfolioHref, updateMyPortfolio, type StudentPortfolio,
} from '../../../api-s/requests/StudentPortfolioRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';

/** Profil étudiant (lot 14) : « Mon portfolio », lien facultatif montré à l'équipe et aux entreprises de la CVthèque. Tutoiement. */
export default function PortfolioCard({ companySpaceEnabled }: { companySpaceEnabled: boolean }) {
    const { data } = useQuery({ queryKey: MY_PORTFOLIO_KEY, queryFn: fetchMyPortfolio });
    if (!data) return null;
    return <PortfolioForm key={data.url ?? ''} initial={data} companySpaceEnabled={companySpaceEnabled} />;
}

function PortfolioForm({ initial, companySpaceEnabled }: { initial: StudentPortfolio; companySpaceEnabled: boolean }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [value, setValue] = useState(initial.url ?? '');
    const [error, setError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: (url: string) => updateMyPortfolio(url),
        onSuccess: (saved) => {
            queryClient.setQueryData(MY_PORTFOLIO_KEY, saved);
            toast.success(saved.url
                ? t('student.portfolio.saved', 'Lien du portfolio enregistré.')
                : t('student.portfolio.cleared', 'Lien du portfolio retiré.'));
        },
        onError: (err: unknown) => {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status === 400) {
                // Lien refusé par le serveur : message sous le champ.
                const message = getApiErrorMessage(err, t('student.portfolio.invalid', 'Ce lien n’est pas valide. Exemple : https://www.behance.net/ton-nom'));
                setError(message);
                toast.error(message);
            } else {
                toast.error(getApiErrorMessage(err, t('student.portfolio.error', 'Le lien n’a pas pu être enregistré. Réessaie dans un instant.')));
            }
        },
    });

    const href = safePortfolioHref(initial.url);
    const changed = value.trim() !== (initial.url ?? '');
    const submit = () => {
        const normalized = normalizePortfolioUrl(value);
        if (normalized === null) {
            setError(t('student.portfolio.invalid', 'Ce lien n’est pas valide. Exemple : https://www.behance.net/ton-nom'));
            return;
        }
        setError(null);
        if (normalized !== (initial.url ?? '')) save.mutate(normalized);
    };

    const audience = companySpaceEnabled
        ? t('student.portfolio.audience_company', 'Ton conseiller, l’équipe ITIC et, si tu apparais dans la CVthèque, les entreprises partenaires voient ce lien.')
        : t('student.portfolio.audience', 'Ton conseiller et l’équipe ITIC voient ce lien.');

    return (
        <div className="space-y-3 scroll-mt-24" id="portfolio">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('student.portfolio.title', 'Mon portfolio')}</h2>
            <form noValidate className="space-y-3 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
                onSubmit={(e) => { e.preventDefault(); submit(); }}>
                <label htmlFor="profile-portfolio" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {t('student.portfolio.label', 'Lien vers ton portfolio')}
                    <span className="ml-1 font-normal text-slate-400">{t('student.portfolio.optional', '(facultatif)')}</span>
                </label>
                <input id="profile-portfolio" type="url" inputMode="url" autoComplete="url" maxLength={300}
                    placeholder="https://www.behance.net/ton-nom" value={value} disabled={save.isPending}
                    aria-invalid={!!error} aria-describedby={error ? 'profile-portfolio-error' : 'profile-portfolio-hint'}
                    onChange={(e) => { setValue(e.target.value); if (error) setError(null); }}
                    className={`w-full rounded-xl border px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3f74ff] ${error ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'}`} />
                {error ? (
                    <p id="profile-portfolio-error" role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
                ) : (
                    <p id="profile-portfolio-hint" className="text-xs text-slate-500 dark:text-slate-400">
                        {t('student.portfolio.hint', 'Behance, Dribbble, GitHub, site personnel, dossier Google Drive partagé… Laisse vide si tu n’en as pas.')}
                    </p>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{audience}</p>
                    <div className="flex items-center gap-2 shrink-0">
                        {href && (
                            <a href={href} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#3f74ff] hover:bg-[#3f74ff]/10">
                                <ExternalLink className="h-4 w-4" />{t('student.portfolio.open', 'Ouvrir')}
                            </a>
                        )}
                        <button type="submit" disabled={!changed || save.isPending}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('student.portfolio.save', 'Enregistrer')}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
