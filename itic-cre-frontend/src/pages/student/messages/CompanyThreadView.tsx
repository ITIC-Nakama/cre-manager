import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, CalendarClock, Loader2, Mail, Phone, Send } from 'lucide-react';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import {
    MY_COMPANY_THREADS_KEY, markCompanyThreadRead, replyToCompany, type CompanyThread,
} from '../../../api-s/requests/StudentCompanyMessagesRequest';

/**
 * Lot 15.8 (corrections du 16/12, point 6) : une conversation « [Entreprise] » côté étudiant. L'entreprise a écrit
 * depuis l'Espace entreprise ; la réponse de l'étudiant lui part par e-mail, avec une copie au Pôle Entreprises.
 * Texte seul, sans pièce jointe. Ouvrir la conversation la marque comme lue.
 * Lot 20 (retour du 28/12) : l'entreprise ne peut pas répondre ici. L'étudiant voit donc où la joindre (e-mail, et
 * téléphone si elle l'a laissé) et, si elle a proposé des créneaux, en choisit un : sa réponse est préparée, il l'envoie.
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
    // Choisir un créneau prépare la réponse sans l'envoyer : l'étudiant relit, complète, puis envoie lui-même.
    const pickSlot = (slot: string) => {
        setText(t('company_messages.slot_reply', 'Bonjour, je suis disponible le {{slot}}.', { slot }));
        document.getElementById('company-reply')?.focus();
    };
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
            {thread.contactEmail && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs"
                    data-testid="company-contact">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {thread.contactName
                            ? t('company_messages.contact_named', 'Joindre {{name}} :', { name: thread.contactName })
                            : t('company_messages.contact', 'Joindre l’entreprise :')}
                    </span>
                    <a href={`mailto:${thread.contactEmail}`} className="inline-flex min-h-[32px] items-center gap-1.5 font-semibold text-[#2f63ee] hover:underline break-all">
                        <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {thread.contactEmail}
                    </a>
                    {thread.contactPhone && (
                        <a href={`tel:${thread.contactPhone.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-[32px] items-center gap-1.5 font-semibold text-[#2f63ee] hover:underline">
                            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {thread.contactPhone}
                        </a>
                    )}
                </div>
            )}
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
                                {!mine && !!m.meetingSlots?.length && (
                                    <div className="mt-3 space-y-2 rounded-xl bg-[#3f74ff]/8 p-3" data-testid="company-slots">
                                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                                            {m.meetingSlots.every((slot) => slot.past)
                                                ? t('company_messages.slots_all_past', 'Les créneaux proposés sont passés. Propose une autre date dans ta réponse.')
                                                : m.meetingFormat === 'ONSITE'
                                                    ? t('company_messages.slots_onsite', 'Rendez-vous proposé, en présentiel. Choisis un créneau :')
                                                    : t('company_messages.slots_visio', 'Rendez-vous proposé, en visio. Choisis un créneau :')}
                                        </p>
                                        <ul className="flex flex-wrap gap-2">
                                            {m.meetingSlots.map((slot) => (
                                                <li key={slot.label}>
                                                    <button type="button" disabled={slot.past} onClick={() => pickSlot(slot.label)}
                                                        title={slot.past ? t('company_messages.slot_past', 'Ce créneau est passé') : undefined}
                                                        className="min-h-[40px] cursor-pointer rounded-xl border border-[#3f74ff]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#2f63ee] hover:bg-[#3f74ff]/10 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:line-through disabled:hover:bg-white dark:bg-slate-950">
                                                        {slot.label}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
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
