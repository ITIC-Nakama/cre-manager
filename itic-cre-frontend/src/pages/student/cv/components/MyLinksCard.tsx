import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Code2, ExternalLink, FileUp, Globe, Loader2, Trash2 } from 'lucide-react';
import {
    deleteMyPortfolioPdf, fetchMyLinks, isGithubUrl, MY_LINKS_KEY, MY_PORTFOLIO_PDF_PATH, normalizeHttps, type StudentLinks,
    updateMyLinks, uploadMyPortfolioPdf,
} from '../../../../api-s/requests/StudentLinksRequest';
import { usePublicConfig } from '../../../../hooks/usePublicConfig';
import { getApiErrorMessage } from '../../../../utils/errorHelper';
import { openFileSecurely } from '../../../../utils/fileUtils';

const MAX_PDF = 10 * 1024 * 1024;

/**
 * Lot 15.9 (Jules, 16/12) : carte « Mes liens (facultatifs) » de Mon CV › « Déposer un CV / Portfolio / GitHub ».
 * GitHub (https://github.com/…), portfolio en lien ou en PDF (10 Mo max). Remplace le champ du Profil.
 */
export default function MyLinksCard() {
    const { data } = useQuery({ queryKey: MY_LINKS_KEY, queryFn: fetchMyLinks });
    if (!data) return null;
    return <LinksForm key={`${data.githubUrl ?? ''}|${data.portfolioUrl ?? ''}`} initial={data} />;
}

function LinksForm({ initial }: { initial: StudentLinks }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { companySpaceEnabled } = usePublicConfig();
    const [github, setGithub] = useState(initial.githubUrl ?? '');
    const [portfolio, setPortfolio] = useState(initial.portfolioUrl ?? '');
    const [errors, setErrors] = useState<{ github?: string; portfolio?: string }>({});
    const fileInput = useRef<HTMLInputElement>(null);

    const apply = (saved: StudentLinks) => {
        queryClient.setQueryData(MY_LINKS_KEY, saved);
        // L'ancien champ « Mon portfolio » lit la même colonne.
        queryClient.invalidateQueries({ queryKey: ['me', 'portfolio'] });
    };
    const fail = (fallback: string) => (err: unknown) => toast.error(getApiErrorMessage(err, fallback));

    const save = useMutation({
        mutationFn: ({ g, p }: { g: string; p: string }) => updateMyLinks(g, p),
        onSuccess: (saved) => { apply(saved); toast.success(t('student.links.saved', 'Liens enregistrés.')); },
        onError: fail(t('student.links.error', 'Les liens n’ont pas pu être enregistrés. Réessaie dans un instant.')),
    });
    const upload = useMutation({
        mutationFn: uploadMyPortfolioPdf,
        onSuccess: (saved) => { apply(saved); toast.success(t('student.links.pdf_saved', 'Portfolio PDF déposé.')); },
        onError: fail(t('student.links.pdf_error', 'Le PDF n’a pas pu être déposé.')),
    });
    const remove = useMutation({
        mutationFn: deleteMyPortfolioPdf,
        onSuccess: (saved) => { apply(saved); toast.success(t('student.links.pdf_removed', 'Portfolio PDF retiré.')); },
        onError: fail(t('student.links.pdf_error_remove', 'Le PDF n’a pas pu être retiré.')),
    });

    const submit = () => {
        const g = normalizeHttps(github);
        const p = normalizeHttps(portfolio);
        const next: typeof errors = {};
        if (g === null || (g !== '' && !isGithubUrl(g))) {
            next.github = t('student.links.github_invalid', 'Le lien GitHub commence par https://github.com/ (exemple : https://github.com/ton-pseudo).');
        }
        if (p === null) next.portfolio = t('student.links.https_required', 'Le lien doit commencer par https://');
        setErrors(next);
        if (next.github || next.portfolio || g === null || p === null) return;
        setGithub(g);
        setPortfolio(p);
        save.mutate({ g, p });
    };

    const pickPdf = (file: File | undefined) => {
        if (!file) return;
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            toast.error(t('student.links.pdf_only', 'Seuls les fichiers PDF sont acceptés.'));
            return;
        }
        if (file.size > MAX_PDF) {
            toast.error(t('student.links.pdf_too_large', 'Ce PDF dépasse 10 Mo.'));
            return;
        }
        upload.mutate(file);
    };

    const changed = github.trim() !== (initial.githubUrl ?? '') || portfolio.trim() !== (initial.portfolioUrl ?? '');
    const input = 'w-full rounded-xl border bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3f74ff]';
    const audience = companySpaceEnabled
        ? t('student.links.audience_company', 'Visible par ton conseiller, l’équipe ITIC et, si tu apparais dans la CVthèque, les entreprises qui ont un accès. Chaque ouverture est enregistrée.')
        : t('student.links.audience', 'Visible par ton conseiller et l’équipe ITIC.');

    return (
        <section id="mes-liens" data-testid="my-links-card"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col gap-4 scroll-mt-24">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {t('student.links.title', 'Mes liens')} <span className="font-normal text-slate-400">{t('student.links.optional', '(facultatifs)')}</span>
            </h2>

            <label className="flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    <Code2 className="h-4 w-4" /> GitHub
                </span>
                <input type="url" inputMode="url" value={github} onChange={(e) => setGithub(e.target.value)}
                    placeholder="https://github.com/ton-pseudo" aria-invalid={!!errors.github}
                    className={`${input} ${errors.github ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'}`} />
                {errors.github && <span role="alert" className="text-xs text-red-600 dark:text-red-400">{errors.github}</span>}
            </label>

            <label className="flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    <Globe className="h-4 w-4" /> {t('student.links.portfolio', 'Portfolio')}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t('student.links.portfolio_hint', 'Site, Behance, Dribbble, dossier partagé…')}
                </span>
                <input type="url" inputMode="url" value={portfolio} onChange={(e) => setPortfolio(e.target.value)}
                    placeholder="https://…" aria-invalid={!!errors.portfolio}
                    className={`${input} ${errors.portfolio ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'}`} />
                {errors.portfolio && <span role="alert" className="text-xs text-red-600 dark:text-red-400">{errors.portfolio}</span>}
            </label>

            <div className="flex flex-wrap items-center gap-2 text-sm">
                {initial.portfolioFile ? (
                    <>
                        <button type="button" onClick={() => openFileSecurely(MY_PORTFOLIO_PDF_PATH, 'portfolio.pdf')}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#2f5fe0] dark:text-[#8fb0ff] hover:underline cursor-pointer">
                            {t('student.links.pdf_view', 'Voir mon portfolio PDF')} <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 cursor-pointer disabled:opacity-50">
                            <Trash2 className="h-3.5 w-3.5" /> {t('student.links.pdf_remove', 'Retirer')}
                        </button>
                    </>
                ) : (
                    <button type="button" onClick={() => fileInput.current?.click()} disabled={upload.isPending}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#2f5fe0] dark:text-[#8fb0ff] hover:underline cursor-pointer disabled:opacity-50">
                        {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                        {t('student.links.pdf_upload', 'ou déposer un portfolio en PDF (10 Mo max)')}
                    </button>
                )}
                <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="hidden" data-testid="portfolio-pdf-input"
                    onChange={(e) => { pickPdf(e.target.files?.[0]); e.target.value = ''; }} />
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">{audience}</p>

            <button type="button" onClick={submit} disabled={!changed || save.isPending}
                className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3f74ff] hover:bg-[#2f63ee] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('student.links.save', 'Enregistrer mes liens')}
            </button>
        </section>
    );
}
