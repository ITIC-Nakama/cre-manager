import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { Building2, Check, Loader2, Mail, Phone, Plus, Trash2, User, Users, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../basics/fieldStyles';
import EeModal, { EeModalHeader } from './EeModal';
import { ErrorSummary, FieldError } from './formErrors';
import { checkCompany, checkContactName, checkEmail, checkPhone, errorId, serverError, todayIso, useFieldErrors, type FieldErrors } from './fieldChecks';
import { errorFeedback, successFeedback, tapFeedback } from './feedback';
import { useCompanyAccess } from './useCompanyAccess';
import { messageStudent, requestMeeting, type MeetingFormat, type MeetingSlot } from '../../api-s/requests/CompanySpaceRequest';

/** Profil visé : « Inès B. » et sa formation. */
export interface InterestCandidate { id: string; name: string; formation: string }

type Tab = 'pole' | 'student';
type MeetingKey = 'format' | 'slots' | 'company' | 'contactName' | 'email' | 'phone';
type MessageKey = 'subject' | 'message' | 'replyTo' | 'msgPhone' | 'msgFormat' | 'msgSlots';

const MEETING_ID: Record<MeetingKey, string> = {
    format: 'interest-format', slots: 'interest-slot-0-date', company: 'interest-company', contactName: 'interest-name',
    email: 'interest-email', phone: 'interest-phone',
};
const MESSAGE_ID: Record<MessageKey, string> = {
    subject: 'interest-subject', message: 'interest-message', replyTo: 'interest-reply-to', msgPhone: 'interest-msg-phone',
    msgFormat: 'interest-msg-format', msgSlots: 'interest-msg-slot-0-date',
};
const MAX_SLOTS = 3;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Prénom d'une carte « Inès B. ». */
const firstNameOf = (name: string) => name.split(' ')[0] ?? name;

/**
 * Lot 15.8 (corrections du 16/12, point 6) : « Ce profil m'intéresse », pour une entreprise qui a un accès. Un seul
 * formulaire, deux onglets : passer par le Pôle Entreprises pour organiser un rendez-vous (visio ou présentiel, 1 à 3
 * créneaux), ou écrire directement à l'étudiant (sa messagerie sur la plateforme, alerte par e-mail, copie au Pôle
 * Entreprises). Les coordonnées viennent de l'accès (modifiables).
 */
export default function InterestModal({ slug, candidate, onClose, onAccessLost }: {
    slug: string; candidate: InterestCandidate; onClose: () => void; onAccessLost?: () => void;
}) {
    const { t } = useTranslation();
    const { data: access } = useCompanyAccess();
    const known = access?.active ? access : null;
    const firstName = firstNameOf(candidate.name);
    const [tab, setTab] = useState<Tab>('pole');
    const [sent, setSent] = useState<Tab | null>(null);
    const [sending, setSending] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);

    // ─── Onglet 1 : rendez-vous ───────────────────────────────────────────────────
    const [format, setFormat] = useState<MeetingFormat | ''>('');
    const [slots, setSlots] = useState<MeetingSlot[]>([{ date: '', from: '', to: '' }]);
    const [meetingMessage, setMeetingMessage] = useState('');
    const [company, setCompany] = useState(known?.companyName ?? '');
    const [contactName, setContactName] = useState(known?.contactName ?? '');
    const [email, setEmail] = useState(known?.email ?? '');
    const [phone, setPhone] = useState(known?.phone ?? '');
    // ─── Onglet 2 : message direct ────────────────────────────────────────────────
    const defaultSubject = (name?: string | null) => (name
        ? t('company.interest.default_subject', 'Votre profil nous intéresse : {{company}}', { company: name })
        : t('company.interest.default_subject_plain', 'Votre profil nous intéresse'));
    const [subject, setSubject] = useState(() => defaultSubject(known?.companyName));
    const [message, setMessage] = useState(() => t('company.interest.default_message',
        'Bonjour {{firstName}}, nous recherchons un(e) alternant(e) et votre profil nous intéresse. Seriez-vous disponible pour un échange ?',
        { firstName }));
    const [replyTo, setReplyTo] = useState(known?.email ?? '');
    // Lot 20 (retour du 28/12) : l'entreprise ne peut pas répondre dans la messagerie. Elle laisse de quoi être jointe
    // (téléphone facultatif, e-mail déjà obligatoire) et peut proposer jusqu'à 3 créneaux dès son premier message.
    const [msgPhone, setMsgPhone] = useState(known?.phone ?? '');
    const [msgFormat, setMsgFormat] = useState<MeetingFormat | ''>('');
    const [msgSlots, setMsgSlots] = useState<MeetingSlot[]>([]);
    // L'accès peut arriver après l'ouverture : préremplissage une seule fois, sans écraser la saisie.
    const [prefilled, setPrefilled] = useState(!!known);
    if (known && !prefilled) {
        setPrefilled(true);
        if (!company) setCompany(known.companyName ?? '');
        if (!contactName) setContactName(known.contactName ?? '');
        if (!email) setEmail(known.email ?? '');
        if (!phone) setPhone(known.phone ?? '');
        if (!replyTo) setReplyTo(known.email ?? '');
        if (!msgPhone) setMsgPhone(known.phone ?? '');
        if (subject === defaultSubject(null)) setSubject(defaultSubject(known.companyName));
    }

    const meetingChecks = useFieldErrors<MeetingKey>();
    const messageChecks = useFieldErrors<MessageKey>();

    const slotError = (list: MeetingSlot[]): string | null => {
        const today = todayIso();
        for (const s of list) {
            if (!s.date || !s.from || !s.to) return t('company.interest.err_slot_incomplete', 'Indiquez le jour, l’heure de début et l’heure de fin de chaque créneau');
            if (s.date < today) return t('company.interest.err_slot_past', 'Choisissez un jour à partir d’aujourd’hui');
            if (s.to <= s.from) return t('company.interest.err_slot_order', 'L’heure de fin doit être après l’heure de début');
        }
        return null;
    };

    const fail = (err: unknown, fallback: string) => {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 403 && onAccessLost) {
            onAccessLost();
            return;
        }
        const mapped = status === 429
            ? { message: t('company.interest.too_many', 'Vous avez envoyé beaucoup de messages aujourd’hui : réessayez demain, ou passez par le Pôle Entreprises.') }
            : serverError(err, fallback);
        setGeneralError(mapped.message);
        errorFeedback(mapped.message);
    };

    const submitMeeting = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        const all: FieldErrors<MeetingKey> = {
            format: format ? undefined : t('company.interest.err_format', 'Choisissez le format du rendez-vous'),
            slots: slotError(slots) ?? undefined,
            company: checkCompany(company) ?? undefined,
            contactName: checkContactName(contactName) ?? undefined,
            email: checkEmail(email) ?? undefined,
            phone: checkPhone(phone) ?? undefined,
        };
        if (!meetingChecks.submitCheck(all, ['format', 'slots', 'company', 'contactName', 'email', 'phone'], (f) => MEETING_ID[f])) {
            errorFeedback();
            return;
        }
        setSending(true);
        setGeneralError(null);
        try {
            await requestMeeting({
                slug, studentId: candidate.id, format: format as MeetingFormat, slots,
                message: meetingMessage.trim() || undefined, company: company.trim(), contactName: contactName.trim(),
                email: email.trim(), phone: phone.trim() || undefined,
            });
            successFeedback(t('company.interest.meeting_sent', 'Demande envoyée au Pôle Entreprises'));
            setSent('pole');
        } catch (err) {
            fail(err, t('company.interest.error', 'L’envoi n’a pas abouti. Merci de réessayer.'));
        } finally {
            setSending(false);
        }
    };

    const submitMessage = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        const all: FieldErrors<MessageKey> = {
            subject: subject.trim() ? undefined : t('company.interest.err_subject', 'Indiquez l’objet du message'),
            message: message.trim() ? undefined : t('company.interest.err_message', 'Écrivez votre message'),
            replyTo: EMAIL.test(replyTo.trim()) ? undefined : t('company.interest.err_reply_to', 'Indiquez l’adresse e-mail où recevoir la réponse'),
            msgPhone: checkPhone(msgPhone) ?? undefined,
            msgFormat: msgSlots.length && !msgFormat ? t('company.interest.err_format', 'Choisissez le format du rendez-vous') : undefined,
            msgSlots: msgSlots.length ? slotError(msgSlots) ?? undefined : undefined,
        };
        if (!messageChecks.submitCheck(all, ['subject', 'message', 'replyTo', 'msgPhone', 'msgFormat', 'msgSlots'], (f) => MESSAGE_ID[f])) {
            errorFeedback();
            return;
        }
        setSending(true);
        setGeneralError(null);
        try {
            await messageStudent({
                slug, studentId: candidate.id, subject: subject.trim(), message: message.trim(), replyTo: replyTo.trim(),
                phone: msgPhone.trim() || undefined,
                ...(msgSlots.length ? { format: msgFormat as MeetingFormat, slots: msgSlots } : {}),
            });
            successFeedback(t('company.interest.message_sent', 'Message envoyé'));
            setSent('student');
        } catch (err) {
            fail(err, t('company.interest.error', 'L’envoi n’a pas abouti. Merci de réessayer.'));
        } finally {
            setSending(false);
        }
    };

    const tabs: { key: Tab; label: string }[] = [
        { key: 'pole', label: t('company.interest.tab_pole', 'Contacter le Pôle Entreprises') },
        { key: 'student', label: t('company.interest.tab_student', 'Contacter l’étudiant') },
    ];
    // Onglets au clavier : flèches gauche / droite, Début / Fin (motif « tabs » de l'ARIA).
    const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
        const index = tabs.findIndex((x) => x.key === tab);
        let next: number;
        if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        else return;
        e.preventDefault();
        setTab(tabs[next].key);
        setGeneralError(null);
        document.getElementById(`interest-tab-${tabs[next].key}`)?.focus();
    };

    const title = t('company.interest.title', 'Ce profil m’intéresse');
    return (
        <EeModal onClose={onClose} label={title} size="lg" testId="interest-modal">
            <EeModalHeader title={title} onClose={onClose} subtitle={`${candidate.name} · ${candidate.formation}`} />
            {sent ? (
                <div className="flex flex-col items-center gap-3 p-8 text-center" data-testid="interest-sent">
                    <motion.span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3f74ff] text-white"
                        initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                        <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                    </motion.span>
                    <p className="text-lg font-bold tracking-tight">
                        {sent === 'pole'
                            ? t('company.interest.meeting_sent', 'Demande envoyée au Pôle Entreprises')
                            : t('company.interest.message_sent', 'Message envoyé')}
                    </p>
                    <p className="max-w-sm text-sm text-[#6e6e73]">
                        {sent === 'pole'
                            ? t('company.interest.meeting_sent_text', 'Le Pôle Entreprises organise le rendez-vous avec {{firstName}} et vous confirme le créneau par e-mail.', { firstName })
                            : t('company.interest.message_sent_text_v2', '{{firstName}} le lit dans sa messagerie et voit vos coordonnées ; sa réponse vous arrivera par e-mail.', { firstName })}
                    </p>
                    <button type="button" onClick={onClose} className="ee-btn ee-btn-primary mt-2 !text-[15px]">
                        {t('company.request.close', 'Fermer')}
                    </button>
                </div>
            ) : (
                <div className="px-6 pb-6 pt-4 sm:px-7">
                    <div role="tablist" aria-label={title} className="grid grid-cols-2 gap-1 rounded-full bg-[#f5f5f7] p-1">
                        {tabs.map((x) => (
                            <button key={x.key} type="button" role="tab" id={`interest-tab-${x.key}`} aria-selected={tab === x.key}
                                aria-controls={`interest-panel-${x.key}`} tabIndex={tab === x.key ? 0 : -1} onKeyDown={onTabKey}
                                onClick={() => { tapFeedback(); setTab(x.key); setGeneralError(null); }}
                                className={`min-h-[44px] cursor-pointer rounded-full px-3 py-2 text-[13px] font-semibold transition-colors sm:text-sm ${tab === x.key
                                    ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73] hover:text-[#1d1d1f]'}`}>
                                {x.label}
                            </button>
                        ))}
                    </div>
                    {generalError && <p className="mt-4 text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}

                    {tab === 'pole' ? (
                        <form id="interest-panel-pole" role="tabpanel" aria-labelledby="interest-tab-pole" onSubmit={submitMeeting}
                            className="mt-4 space-y-4" noValidate data-testid="interest-pole">
                            <p className="rounded-2xl bg-[#3f74ff]/8 px-4 py-3 text-sm text-[#1d1d1f]">
                                {t('company.interest.pole_intro', 'Proposez vos disponibilités : le Pôle Entreprises organise le rendez-vous avec {{firstName}} et vous confirme le créneau.', { firstName })}
                            </p>
                            <ErrorSummary count={meetingChecks.summaryCount} />
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-medium text-[#1d1d1f]">
                                    {t('company.interest.format', 'Format du rendez-vous')} <span className="text-rose-500">*</span>
                                </legend>
                                <div className="grid grid-cols-2 gap-2" id={MEETING_ID.format} tabIndex={-1}
                                    aria-describedby={meetingChecks.errors.format ? errorId(MEETING_ID.format) : undefined}>
                                    {([['VISIO', t('company.interest.visio', 'Visio'), <Video key="v" className="h-4 w-4" aria-hidden="true" />],
                                        ['ONSITE', t('company.interest.onsite', 'En présentiel'), <Users key="o" className="h-4 w-4" aria-hidden="true" />]] as const)
                                        .map(([value, label, icon]) => (
                                            <label key={value} className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors ${format === value
                                                ? 'border-[#2f63ee] bg-[#2f63ee]/8 text-[#2f63ee]' : 'border-[#d2d2d7] text-[#1d1d1f] hover:bg-[#f5f5f7]'}`}>
                                                <input type="radio" name="interest-format" value={value} checked={format === value} className="sr-only"
                                                    onChange={() => { setFormat(value); meetingChecks.touch('format', null); }} />
                                                {icon} {label}
                                            </label>
                                        ))}
                                </div>
                                <FieldError id={errorId(MEETING_ID.format)} message={meetingChecks.errors.format} />
                            </fieldset>
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-medium text-[#1d1d1f]">
                                    {t('company.interest.slots', 'Vos disponibilités (1 à 3 créneaux)')} <span className="text-rose-500">*</span>
                                </legend>
                                <ul className="space-y-2" data-testid="interest-slots">
                                    {slots.map((s, i) => (
                                        <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                                            <input id={`interest-slot-${i}-date`} type="date" min={todayIso()} value={s.date}
                                                aria-label={t('company.interest.slot_day', 'Jour du créneau {{n}}', { n: i + 1 })}
                                                className={`${fieldClass(!!meetingChecks.errors.slots, false)} col-span-3 sm:col-span-1`}
                                                onChange={(e) => setSlots((list) => list.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
                                            <input type="time" value={s.from} step={900} aria-label={t('company.interest.slot_from', 'Début du créneau {{n}}', { n: i + 1 })}
                                                className={`${fieldClass(!!meetingChecks.errors.slots, false)} w-full sm:w-[6.5rem]`}
                                                onChange={(e) => setSlots((list) => list.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
                                            <input type="time" value={s.to} step={900} aria-label={t('company.interest.slot_to', 'Fin du créneau {{n}}', { n: i + 1 })}
                                                className={`${fieldClass(!!meetingChecks.errors.slots, false)} w-full sm:w-[6.5rem]`}
                                                onChange={(e) => setSlots((list) => list.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
                                            <button type="button" disabled={slots.length === 1}
                                                aria-label={t('company.interest.remove_slot', 'Retirer le créneau {{n}}', { n: i + 1 })}
                                                onClick={() => setSlots((list) => list.filter((_, j) => j !== i))}
                                                className="ee-btn ee-btn-quiet h-11 w-11 !p-0 disabled:opacity-30">
                                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                                <FieldError id={errorId(MEETING_ID.slots)} message={meetingChecks.errors.slots} />
                                {slots.length < MAX_SLOTS && (
                                    <button type="button" onClick={() => { tapFeedback(); setSlots((list) => [...list, { date: '', from: '', to: '' }]); }}
                                        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#2f63ee] hover:underline" data-testid="interest-add-slot">
                                        <Plus className="h-4 w-4" aria-hidden="true" /> {t('company.interest.add_slot', 'Ajouter un créneau')}
                                    </button>
                                )}
                            </fieldset>
                            <Field id="interest-meeting-message" label={t('company.interest.meeting_message', 'Message (facultatif)')}>
                                <textarea id="interest-meeting-message" className={`${fieldClass(false, false)} min-h-20 resize-y`} value={meetingMessage}
                                    maxLength={2000} onChange={(e) => setMeetingMessage(e.target.value)}
                                    placeholder={t('company.interest.meeting_message_placeholder', 'Poste visé, questions pour l’étudiant…')} />
                            </Field>
                            <fieldset className="space-y-3 rounded-2xl bg-[#f5f5f7] p-4">
                                <legend className="sr-only">{t('company.interest.coordinates', 'Vos coordonnées')}</legend>
                                <p className="text-xs font-semibold text-[#6e6e73]">
                                    {t('company.interest.coordinates_hint', 'Vos coordonnées, reprises de votre accès (modifiables) :')}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field id={MEETING_ID.company} label={t('company.request.company', 'Entreprise')} required error={meetingChecks.errors.company}>
                                        <IconField icon={<Building2 className="h-4 w-4" />}>
                                            <input id={MEETING_ID.company} className={fieldClass(!!meetingChecks.errors.company)} value={company} maxLength={150}
                                                autoComplete="organization" onChange={(e) => setCompany(e.target.value)}
                                                aria-invalid={!!meetingChecks.errors.company}
                                                aria-describedby={meetingChecks.errors.company ? errorId(MEETING_ID.company) : undefined} />
                                        </IconField>
                                    </Field>
                                    <Field id={MEETING_ID.contactName} label={t('company.request.name', 'Nom')} required error={meetingChecks.errors.contactName}>
                                        <IconField icon={<User className="h-4 w-4" />}>
                                            <input id={MEETING_ID.contactName} className={fieldClass(!!meetingChecks.errors.contactName)} value={contactName}
                                                maxLength={150} autoComplete="name" onChange={(e) => setContactName(e.target.value)}
                                                aria-invalid={!!meetingChecks.errors.contactName}
                                                aria-describedby={meetingChecks.errors.contactName ? errorId(MEETING_ID.contactName) : undefined} />
                                        </IconField>
                                    </Field>
                                    <Field id={MEETING_ID.email} label={t('company.request.email', 'E-mail')} required error={meetingChecks.errors.email}>
                                        <IconField icon={<Mail className="h-4 w-4" />}>
                                            <input id={MEETING_ID.email} type="email" className={fieldClass(!!meetingChecks.errors.email)} value={email}
                                                maxLength={254} autoComplete="email" onChange={(e) => setEmail(e.target.value)}
                                                aria-invalid={!!meetingChecks.errors.email}
                                                aria-describedby={meetingChecks.errors.email ? errorId(MEETING_ID.email) : undefined} />
                                        </IconField>
                                    </Field>
                                    <Field id={MEETING_ID.phone} label={t('company.request.phone', 'Téléphone (facultatif)')} error={meetingChecks.errors.phone}>
                                        <IconField icon={<Phone className="h-4 w-4" />}>
                                            <input id={MEETING_ID.phone} type="tel" className={fieldClass(!!meetingChecks.errors.phone)} value={phone}
                                                maxLength={30} autoComplete="tel" onChange={(e) => setPhone(e.target.value)}
                                                aria-invalid={!!meetingChecks.errors.phone}
                                                aria-describedby={meetingChecks.errors.phone ? errorId(MEETING_ID.phone) : undefined} />
                                        </IconField>
                                    </Field>
                                </div>
                            </fieldset>
                            <button type="submit" disabled={sending} className="ee-btn ee-btn-primary w-full !text-[15px] disabled:opacity-60" data-testid="interest-send-pole">
                                {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                {t('company.interest.send_pole', 'Envoyer au Pôle Entreprises')}
                            </button>
                        </form>
                    ) : (
                        <form id="interest-panel-student" role="tabpanel" aria-labelledby="interest-tab-student" onSubmit={submitMessage}
                            className="mt-4 space-y-4" noValidate data-testid="interest-student">
                            <p className="rounded-2xl bg-[#3f74ff]/8 px-4 py-3 text-sm text-[#1d1d1f]">
                                {t('company.interest.student_intro', 'Votre message arrive directement dans la messagerie de {{firstName}} sur la plateforme, avec une alerte par e-mail.', { firstName })}
                            </p>
                            <ErrorSummary count={messageChecks.summaryCount} />
                            <Field id={MESSAGE_ID.subject} label={t('company.interest.subject', 'Objet')} required error={messageChecks.errors.subject}>
                                <input id={MESSAGE_ID.subject} className={fieldClass(!!messageChecks.errors.subject, false)} value={subject} maxLength={200}
                                    onChange={(e) => setSubject(e.target.value)} aria-invalid={!!messageChecks.errors.subject}
                                    aria-describedby={messageChecks.errors.subject ? errorId(MESSAGE_ID.subject) : undefined} />
                            </Field>
                            <Field id={MESSAGE_ID.message} label={t('company.interest.message', 'Message')} required error={messageChecks.errors.message}>
                                <textarea id={MESSAGE_ID.message} className={`${fieldClass(!!messageChecks.errors.message, false)} min-h-32 resize-y`}
                                    value={message} maxLength={4000} onChange={(e) => setMessage(e.target.value)}
                                    aria-invalid={!!messageChecks.errors.message}
                                    aria-describedby={messageChecks.errors.message ? errorId(MESSAGE_ID.message) : undefined} />
                            </Field>
                            <fieldset className="space-y-3 rounded-2xl bg-[#f5f5f7] p-4" data-testid="interest-msg-contact">
                                <legend className="sr-only">{t('company.interest.msg_contact', 'Où {{firstName}} peut vous joindre', { firstName })}</legend>
                                <p className="text-xs font-semibold text-[#6e6e73]">
                                    {t('company.interest.msg_contact_hint', '{{firstName}} verra ces coordonnées dans la conversation, pour vous répondre directement :', { firstName })}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field id={MESSAGE_ID.replyTo} label={t('company.interest.reply_to_v2', 'Votre e-mail')} required error={messageChecks.errors.replyTo}>
                                        <IconField icon={<Mail className="h-4 w-4" />}>
                                            <input id={MESSAGE_ID.replyTo} type="email" className={fieldClass(!!messageChecks.errors.replyTo)} value={replyTo}
                                                maxLength={254} autoComplete="email" onChange={(e) => setReplyTo(e.target.value)}
                                                aria-invalid={!!messageChecks.errors.replyTo}
                                                aria-describedby={messageChecks.errors.replyTo ? errorId(MESSAGE_ID.replyTo) : undefined} />
                                        </IconField>
                                    </Field>
                                    <Field id={MESSAGE_ID.msgPhone} label={t('company.request.phone', 'Téléphone (facultatif)')} error={messageChecks.errors.msgPhone}>
                                        <IconField icon={<Phone className="h-4 w-4" />}>
                                            <input id={MESSAGE_ID.msgPhone} type="tel" className={fieldClass(!!messageChecks.errors.msgPhone)} value={msgPhone}
                                                maxLength={30} autoComplete="tel" onChange={(e) => setMsgPhone(e.target.value)}
                                                aria-invalid={!!messageChecks.errors.msgPhone}
                                                aria-describedby={messageChecks.errors.msgPhone ? errorId(MESSAGE_ID.msgPhone) : undefined} />
                                        </IconField>
                                    </Field>
                                </div>
                            </fieldset>
                            <fieldset className="space-y-2" data-testid="interest-msg-meeting">
                                <legend className="text-sm font-medium text-[#1d1d1f]">
                                    {t('company.interest.msg_slots', 'Proposer un rendez-vous (facultatif)')}
                                </legend>
                                {msgSlots.length === 0 ? (
                                    <p className="text-xs text-[#6e6e73]">
                                        {t('company.interest.msg_slots_hint', 'Gagnez du temps : indiquez 1 à 3 créneaux, {{firstName}} choisit celui qui lui convient.', { firstName })}
                                    </p>
                                ) : (
                                    <>
                                        <div className="grid grid-cols-2 gap-2" id={MESSAGE_ID.msgFormat} tabIndex={-1}
                                            aria-describedby={messageChecks.errors.msgFormat ? errorId(MESSAGE_ID.msgFormat) : undefined}>
                                            {([['VISIO', t('company.interest.visio', 'Visio'), <Video key="v" className="h-4 w-4" aria-hidden="true" />],
                                                ['ONSITE', t('company.interest.onsite', 'En présentiel'), <Users key="o" className="h-4 w-4" aria-hidden="true" />]] as const)
                                                .map(([value, label, icon]) => (
                                                    <label key={value} className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors ${msgFormat === value
                                                        ? 'border-[#2f63ee] bg-[#2f63ee]/8 text-[#2f63ee]' : 'border-[#d2d2d7] text-[#1d1d1f] hover:bg-[#f5f5f7]'}`}>
                                                        <input type="radio" name="interest-msg-format" value={value} checked={msgFormat === value} className="sr-only"
                                                            onChange={() => { setMsgFormat(value); messageChecks.touch('msgFormat', null); }} />
                                                        {icon} {label}
                                                    </label>
                                                ))}
                                        </div>
                                        <FieldError id={errorId(MESSAGE_ID.msgFormat)} message={messageChecks.errors.msgFormat} />
                                        <ul className="space-y-2" data-testid="interest-msg-slots">
                                            {msgSlots.map((s, i) => (
                                                <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                                                    <input id={`interest-msg-slot-${i}-date`} type="date" min={todayIso()} value={s.date}
                                                        aria-label={t('company.interest.slot_day', 'Jour du créneau {{n}}', { n: i + 1 })}
                                                        className={`${fieldClass(!!messageChecks.errors.msgSlots, false)} col-span-3 sm:col-span-1`}
                                                        onChange={(e) => setMsgSlots((list) => list.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
                                                    <input type="time" value={s.from} step={900} aria-label={t('company.interest.slot_from', 'Début du créneau {{n}}', { n: i + 1 })}
                                                        className={`${fieldClass(!!messageChecks.errors.msgSlots, false)} w-full sm:w-[6.5rem]`}
                                                        onChange={(e) => setMsgSlots((list) => list.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
                                                    <input type="time" value={s.to} step={900} aria-label={t('company.interest.slot_to', 'Fin du créneau {{n}}', { n: i + 1 })}
                                                        className={`${fieldClass(!!messageChecks.errors.msgSlots, false)} w-full sm:w-[6.5rem]`}
                                                        onChange={(e) => setMsgSlots((list) => list.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
                                                    <button type="button" aria-label={t('company.interest.remove_slot', 'Retirer le créneau {{n}}', { n: i + 1 })}
                                                        onClick={() => { setMsgSlots((list) => list.filter((_, j) => j !== i)); messageChecks.touch('msgSlots', null); }}
                                                        className="ee-btn ee-btn-quiet h-11 w-11 !p-0">
                                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                        <FieldError id={errorId(MESSAGE_ID.msgSlots)} message={messageChecks.errors.msgSlots} />
                                    </>
                                )}
                                {msgSlots.length < MAX_SLOTS && (
                                    <button type="button" onClick={() => { tapFeedback(); setMsgSlots((list) => [...list, { date: '', from: '', to: '' }]); }}
                                        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#2f63ee] hover:underline" data-testid="interest-msg-add-slot">
                                        <Plus className="h-4 w-4" aria-hidden="true" />
                                        {msgSlots.length ? t('company.interest.add_slot', 'Ajouter un créneau') : t('company.interest.msg_add_first_slot', 'Proposer un créneau')}
                                    </button>
                                )}
                            </fieldset>
                            <p className="text-xs text-[#6e6e73]" data-testid="interest-copy-note">
                                {t('company.interest.copy_note', 'Une copie est envoyée au Pôle Entreprises, qui suit la mise en relation. Texte seul, sans pièce jointe.')}
                            </p>
                            <button type="submit" disabled={sending} className="ee-btn ee-btn-primary w-full !text-[15px] disabled:opacity-60" data-testid="interest-send-student">
                                {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                {t('company.interest.send_student', 'Envoyer le message')}
                            </button>
                        </form>
                    )}
                </div>
            )}
        </EeModal>
    );
}

function Field({ id, label, required = false, error, children }: {
    id: string; label: string; required?: boolean; error?: string | null; children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-[#1d1d1f]">
                {label} {required && <span className="text-rose-500">*</span>}
            </label>
            {children}
            <FieldError id={errorId(id)} message={error} />
        </div>
    );
}

function IconField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="group relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#3f74ff]">{icon}</span>
            {children}
        </div>
    );
}
