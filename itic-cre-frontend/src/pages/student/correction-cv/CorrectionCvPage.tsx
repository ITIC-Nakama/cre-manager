import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Eye, FilePen, FileText, Loader2, Send, Upload } from 'lucide-react';
import { renderTitleWithGradient } from '../../../utils/titleUtils';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { openFileSecurely } from '../../../utils/fileUtils';
import { useMyCV } from '../../../hooks/useCV';
import CorrectionBody from './CorrectionPoints';
import {
    CV_CORRECTION_KEY, fetchCvCorrections, markCvCorrectionsRead, replyToCvCorrection, type CvCorrectionItem,
} from '../../../api-s/requests/CvCorrectionRequest';

/**
 * Lot 15.9 (demande de Jules du 16/12) : onglet « Correction CV ». Le fil des retours du conseiller sur le CV, les
 * réponses de l'étudiant et les étapes du CV (version déposée, statut). Un message, deux endroits : tout est aussi
 * dans Messages, et le lire ici le marque lu là-bas. Tutoiement.
 */
export default function CorrectionCvPage({ embedded = false }: { embedded?: boolean }) {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const { data, isLoading, isError } = useQuery({ queryKey: CV_CORRECTION_KEY, queryFn: fetchCvCorrections, refetchInterval: 30_000 });
    const { data: myCv } = useMyCV();
    const [text, setText] = useState('');
    const bottom = useRef<HTMLLIElement>(null);
    const markRead = useMutation({
        mutationFn: markCvCorrectionsRead,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['me', 'cv-corrections'] });
            queryClient.invalidateQueries({ queryKey: ['my-conversation'] });
        },
    });
    useEffect(() => {
        if (data && data.unread > 0 && !markRead.isPending) markRead.mutate();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- une fois par arrivée de non-lus
    }, [data?.unread]);
    // Le fil défile dans son cadre (jamais la page) : les onglets de Mon CV restent visibles à l'ouverture.
    useEffect(() => {
        const list = bottom.current?.parentElement;
        if (list) list.scrollTop = list.scrollHeight;
    }, [data?.items.length]);
    const send = useMutation({
        mutationFn: (body: string) => replyToCvCorrection(body),
        onSuccess: () => {
            setText('');
            queryClient.invalidateQueries({ queryKey: ['me', 'cv-corrections'] });
            queryClient.invalidateQueries({ queryKey: ['my-conversation'] });
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('cv_correction.send_error', 'Ton message n’a pas pu être envoyé, réessaie.'))),
    });
    const time = (iso: string) => new Date(iso).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
    const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);
    const cv = data?.cv ?? null;
    const statusStyle = cv?.statusCode === 'A_CORRIGER'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
        : cv?.statusCode === 'VALIDE'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
            : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300';

    return (
        <div className="flex flex-col gap-5 animate-fadeIn" data-testid="correction-cv-page">
            {!embedded && <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                    <FilePen className="h-7 w-7 text-[#E2762F] shrink-0" />
                    {renderTitleWithGradient(t('cv_correction.title', 'Correction CV'), 'itic-gradient-blue')}
                </h1>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-1">
                    {t('cv_correction.subtitle', 'Les retours de ton conseiller sur ton CV, et tes réponses. Tout est aussi dans Messages.')}
                </p>
            </div>}

            {cv && (
                <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-[#262a36] bg-white dark:bg-[#15171f] p-4 sm:flex-row sm:items-center"
                    data-testid="correction-cv-card">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3d76ff]/10 text-[#3d76ff]">
                            <FileText className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{cv.fileName}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('cv_correction.version', 'Version {{n}} · déposée le {{date}}', { n: cv.version, date: cv.uploadedAt ? date(cv.uploadedAt) : '' })}
                            </p>
                        </div>
                        {cv.statusName && (
                            <span className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${statusStyle}`} data-testid="correction-cv-status">
                                {cv.statusName}
                            </span>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                        {myCv?.url && (
                            <button type="button" onClick={() => openFileSecurely(myCv.url, cv.fileName ?? 'CV.pdf')}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#262a36] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2130] cursor-pointer">
                                <Eye className="h-4 w-4" /> {t('cv_correction.view_cv', 'Voir mon CV')}
                            </button>
                        )}
                        <Link to="/student/cv/depot"
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#e17100] px-3 py-2 text-xs font-semibold text-white hover:bg-[#c96400]">
                            <Upload className="h-4 w-4" /> {t('cv_correction.upload_fixed', 'Déposer mon CV corrigé')}
                        </Link>
                    </div>
                </section>
            )}

            <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-[#262a36] bg-slate-50/60 dark:bg-[#0b0c11]"
                aria-label={t('cv_correction.thread_label', 'Fil de correction de ton CV')}>
                {isLoading ? (
                    <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                ) : isError || !data ? (
                    <p className="flex-1 p-6 text-center text-sm text-slate-500">{t('cv_correction.load_error', 'Le fil n’a pas pu être chargé. Réessaie dans un instant.')}</p>
                ) : data.items.length === 0 ? (
                    <p className="flex flex-1 items-center justify-center p-6 text-center text-sm text-slate-500 dark:text-slate-400" data-testid="correction-empty">
                        {t('cv_correction.empty', 'Pas encore de retour sur ton CV. Dès que ton conseiller l’aura relu, ses corrections arriveront ici.')}
                    </p>
                ) : (
                    <ol className="flex-1 max-h-[65vh] space-y-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" data-testid="correction-thread">
                        {data.items.map((item, i) => {
                            const previous = data.items[i - 1];
                            const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
                            return (
                                <li key={`${item.type}-${item.message?.id ?? i}-${item.createdAt}`}>
                                    {newDay && (
                                        <p className="my-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 first-letter:uppercase">{day(item.createdAt)}</p>
                                    )}
                                    <ThreadItem item={item} time={time} />
                                </li>
                            );
                        })}
                        <li ref={bottom} aria-hidden="true" />
                    </ol>
                )}
                <form className="flex items-end gap-2 border-t border-slate-200 dark:border-[#262a36] bg-white dark:bg-[#15171f] p-3"
                    onSubmit={(e) => { e.preventDefault(); if (text.trim() && !send.isPending) send.mutate(text.trim()); }}>
                    <label htmlFor="correction-reply" className="sr-only">{t('cv_correction.reply_label', 'Écris à ton conseiller')}</label>
                    <textarea id="correction-reply" rows={2} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
                        placeholder={t('cv_correction.placeholder', 'Écris à ton conseiller…')}
                        className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-[#262a36] bg-white dark:bg-[#020203] px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-[#3d76ff] focus:ring-2 focus:ring-[#3d76ff]/20" />
                    <button type="submit" disabled={!text.trim() || send.isPending}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#3d76ff] px-4 text-sm font-semibold text-white hover:bg-[#2f63ee] disabled:opacity-40 cursor-pointer">
                        {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        <span className="hidden sm:inline">{t('cv_correction.send', 'Envoyer')}</span>
                    </button>
                </form>
            </section>
        </div>
    );
}

function ThreadItem({ item, time }: { item: CvCorrectionItem; time: (iso: string) => string }) {
    const { t } = useTranslation();
    if (item.type === 'EVENT') {
        return (
            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400" data-testid="correction-event">
                {item.label} · {time(item.createdAt)}
            </p>
        );
    }
    const m = item.message!;
    if (m.fromStudent) {
        return (
            <div className="flex flex-col items-end">
                <span className="mb-0.5 px-1 text-[11px] font-semibold text-slate-500">{t('cv_correction.me', 'Toi')}</span>
                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[#3d76ff] px-4 py-2.5 text-sm text-white">{m.body}</div>
                <span className="mt-0.5 px-1 text-[10px] text-slate-400">{time(item.createdAt)}</span>
            </div>
        );
    }
    const name = m.formerStaff ? t('conversation.common.former_staff', 'Compte supprimé')
        : `${m.authorFirstName ?? ''} ${(m.authorLastName ?? '').charAt(0)}${m.authorLastName ? '.' : ''}`.trim();
    return (
        <div className="flex flex-col items-start" data-testid="correction-advisor-message">
            <span className="mb-1 inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                {t('cv_correction.advisor_label', '{{name}} · équipe CRE · conseiller', { name })}
            </span>
            <div className={`max-w-[92%] rounded-2xl rounded-bl-md border px-4 py-3 text-sm text-slate-800 dark:text-slate-100 ${item.read
                ? 'border-slate-200 bg-white dark:border-[#262a36] dark:bg-[#15171f]'
                : 'border-[#e17100]/40 bg-white dark:bg-[#15171f]'}`}>
                <CorrectionBody body={m.body} />
            </div>
            <span className="mt-0.5 px-1 text-[10px] text-slate-400">{time(item.createdAt)}</span>
        </div>
    );
}
