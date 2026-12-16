import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, Loader2, Send } from 'lucide-react';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import {
    MY_COMPANY_THREADS_KEY, markCompanyThreadRead, replyToCompany, type CompanyThread,
} from '../../../api-s/requests/StudentCompanyMessagesRequest';

/**
 * Lot 15.8 (corrections du 16/12, point 6) : une conversation « [Entreprise] » côté étudiant. L'entreprise a écrit
 * depuis l'Espace entreprise ; la réponse de l'étudiant lui part par e-mail, avec une copie au Pôle Entreprises.
 * Texte seul, sans pièce jointe. Ouvrir la conversation la marque comme lue.
 */
export default function CompanyThreadView({ thread }: { thread: CompanyThread }) {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const [text, setText] = useState('');
    const bottom = useRef<HTMLDivElement>(null);
    const read = useMutation({
        mutationFn: () => markCompanyThreadRead(thread.id),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_COMPANY_THREADS_KEY }),
    });
    useEffect(() => {
        if (thread.unread) read.mutate();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois par conversation non lue
    }, [thread.id, thread.unread]);
    useEffect(() => {
        bottom.current?.scrollIntoView?.({ block: 'end' });
    }, [thread.id, thread.messages.length]);
    const send = useMutation({
        mutationFn: (body: string) => replyToCompany(thread.id, body),
        onSuccess: () => {
            setText('');
            queryClient.invalidateQueries({ queryKey: MY_COMPANY_THREADS_KEY });
            toast.success(t('company_messages.sent', 'Réponse envoyée à {{company}}', { company: thread.companyName }));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_messages.send_error', 'Ta réponse n’a pas pu être envoyée, réessaie.'))),
    });
    const date = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

    return (
        <section className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 overflow-hidden"
            aria-label={t('company_messages.thread_label', 'Ta conversation avec {{company}}', { company: thread.companyName })} data-testid="company-thread">
            <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="h-10 w-10 rounded-full bg-[#E2762F]/10 flex items-center justify-center shrink-0">
                    <Building2 className="h-5 w-5 text-[#E2762F]" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{thread.companyName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('company_messages.header_hint', 'Entreprise de l’Espace entreprise. Ta réponse lui part par e-mail, avec une copie au Pôle Entreprises.')}
                    </p>
                </div>
            </header>
            <ol className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
                {thread.messages.map((m) => {
                    const mine = m.author === 'STUDENT';
                    return (
                        <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine
                                ? 'bg-[#3f74ff] text-white rounded-br-md'
                                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-md'}`}>
                                {m.subject && <p className="font-semibold mb-1">{m.subject}</p>}
                                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                <p className={`mt-1 text-[10px] ${mine ? 'text-white/70' : 'text-slate-400'}`}>{date(m.createdAt)}</p>
                            </div>
                        </li>
                    );
                })}
                <div ref={bottom} />
            </ol>
            <form className="flex items-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
                onSubmit={(e) => { e.preventDefault(); if (text.trim() && !send.isPending) send.mutate(text.trim()); }}>
                <label className="sr-only" htmlFor="company-reply">{t('company_messages.reply_label', 'Ta réponse')}</label>
                <textarea id="company-reply" value={text} maxLength={4000} rows={2} onChange={(e) => setText(e.target.value)}
                    placeholder={t('company_messages.placeholder', 'Réponds à {{company}}…', { company: thread.companyName })}
                    className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-[#3f74ff] focus:ring-2 focus:ring-[#3f74ff]/20" />
                <button type="submit" disabled={!text.trim() || send.isPending} aria-label={t('company_messages.send', 'Envoyer')}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#3f74ff] text-white hover:bg-[#2f63ee] disabled:opacity-40 cursor-pointer">
                    {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
            </form>
        </section>
    );
}
