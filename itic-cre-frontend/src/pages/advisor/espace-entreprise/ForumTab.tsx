import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Download, Loader2, Mail, Phone, Trash2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { fieldClass } from '../../../components/basics/fieldStyles';
import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import {
    deleteForumRegistration, fetchAdminForum, updateForumSettings,
} from '../../../api-s/requests/CompanySpaceRequest';
import type { AdminForum, AdminForumRegistration } from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { FORUM_ADMIN_KEY } from './queryKeys';
import { forumCsv } from './forumCsv';

/**
 * Lot 15.7 : onglet « Forum alternance » du back-office — réglages (admin) et liste des inscriptions
 * (équipe), avec export CSV et suppression (admin, journal d'audit côté serveur).
 */
export default function ForumTab({ isAdmin }: { isAdmin: boolean }) {
    const { t } = useTranslation();
    const { data, isLoading, isError } = useQuery({ queryKey: FORUM_ADMIN_KEY, queryFn: fetchAdminForum });
    if (isLoading || !data) {
        return isError
            ? <p className="text-sm text-red-500 py-10 text-center" role="alert">{t('company_admin.forum.error', 'Le Forum alternance n’a pas pu être chargé.')}</p>
            : <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
    }
    return (
        <div className="space-y-8">
            <ForumSettingsSection key={`${data.enabled}-${data.date ?? ''}`} forum={data} isAdmin={isAdmin} />
            <RegistrationsSection registrations={data.registrations} isAdmin={isAdmin} />
        </div>
    );
}

/** Réglages du forum : activé, date, titre, intro, lieu. Lecture pour tous, modification : admin. */
function ForumSettingsSection({ forum, isAdmin }: { forum: AdminForum; isAdmin: boolean }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [enabled, setEnabled] = useState(forum.enabled);
    const [date, setDate] = useState(forum.date ?? '');
    const [title, setTitle] = useState(forum.title ?? '');
    const [intro, setIntro] = useState(forum.intro ?? '');
    const [place, setPlace] = useState(forum.place ?? '');
    const save = useMutation({
        mutationFn: () => updateForumSettings({ enabled, date, title, intro, place }),
        onSuccess: (next) => {
            queryClient.setQueryData(FORUM_ADMIN_KEY, next);
            toast.success(t('company_admin.saved', 'Enregistré.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });

    return (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4"
            aria-label={t('company_admin.forum.settings', 'Réglages du forum')}>
            <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                    <CalendarDays className="h-5 w-5 text-[#3f74ff]" /> {t('company_admin.forum.settings', 'Réglages du forum')}
                </h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-1">
                    {t('company_admin.forum.settings_hint', 'La page publique et le pop-up d’annonce n’apparaissent que si le forum est activé et daté. Un champ de texte vide affiche le texte par défaut.')}
                </p>
            </div>
            <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={enabled} disabled={!isAdmin} onChange={(e) => setEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#3f74ff]" data-testid="forum-enabled" />
                {t('company_admin.forum.enabled', 'Forum activé (page publique et annonce visibles)')}
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{t('company_admin.forum.date', 'Date du forum')}</span>
                    <input type="date" className={`${fieldClass(false, false)} mt-1.5`} value={date} disabled={!isAdmin}
                        onChange={(e) => setDate(e.target.value)} data-testid="forum-date-input" />
                </label>
                <label className="block text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{t('company_admin.forum.title', 'Titre')}</span>
                    <input className={`${fieldClass(false, false)} mt-1.5`} value={title} maxLength={150} disabled={!isAdmin}
                        placeholder={forum.defaultTitle} onChange={(e) => setTitle(e.target.value)} />
                </label>
            </div>
            <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-200">{t('company_admin.forum.place', 'Lieu')}</span>
                <input className={`${fieldClass(false, false)} mt-1.5`} value={place} maxLength={300} disabled={!isAdmin}
                    placeholder={forum.defaultPlace} onChange={(e) => setPlace(e.target.value)} />
            </label>
            <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-200">{t('company_admin.forum.intro', 'Texte de présentation')}</span>
                <textarea className={`${fieldClass(false, false)} mt-1.5 min-h-24 resize-y`} value={intro} maxLength={4000} disabled={!isAdmin}
                    placeholder={forum.defaultIntro} onChange={(e) => setIntro(e.target.value)} />
            </label>
            {isAdmin ? (
                <button type="button" onClick={() => save.mutate()} disabled={save.isPending} data-testid="forum-save"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-60 cursor-pointer">
                    {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t('company_admin.forum.save', 'Enregistrer les réglages')}
                </button>
            ) : (
                <p className="text-xs text-slate-400">{t('company_admin.forum.admin_only', 'Seul un administrateur peut modifier ces réglages.')}</p>
            )}
        </section>
    );
}

/** Inscriptions : liste (date, entreprise, contact, e-mail, personnes), export CSV, suppression (admin). */
function RegistrationsSection({ registrations, isAdmin }: { registrations: AdminForumRegistration[]; isAdmin: boolean }) {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const [deleting, setDeleting] = useState<AdminForumRegistration | null>(null);
    const remove = useMutation({
        mutationFn: (id: string) => deleteForumRegistration(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: FORUM_ADMIN_KEY });
            setDeleting(null);
            toast.success(t('company_admin.forum.deleted', 'Inscription supprimée.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    const date = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
    const forumDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

    const exportCsv = () => {
        const blob = new Blob([forumCsv(registrations)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `forum-alternance-inscriptions-${new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <section className="space-y-4" aria-label={t('company_admin.forum.registrations', 'Inscriptions')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {t('company_admin.forum.registrations_count', 'Inscriptions ({{count}})', { count: registrations.length })}
                </h2>
                <button type="button" onClick={exportCsv} disabled={registrations.length === 0} data-testid="forum-export"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer">
                    <Download className="h-4 w-4" /> {t('company_admin.forum.export', 'Exporter ({{count}})', { count: registrations.length })}
                </button>
            </div>
            {registrations.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">{t('company_admin.forum.empty', 'Aucune inscription pour le moment.')}</p>
            ) : (
                <ul className="space-y-3">
                    {registrations.map((r) => (
                        <li key={r.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-2"
                            data-testid="forum-registration">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="font-bold text-slate-900 dark:text-white">{r.company}</p>
                                    <p className="text-xs text-slate-400">
                                        {t('company_admin.forum.for_date', 'Forum du {{date}}', { date: forumDay(r.forumDate) })} · {t('company_admin.forum.registered_at', 'inscrite le {{date}}', { date: date(r.createdAt) })}
                                    </p>
                                </div>
                                {isAdmin && (
                                    <button type="button" onClick={() => setDeleting(r)} data-testid="forum-delete"
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer">
                                        <Trash2 className="h-4 w-4" /> {t('company_admin.forum.delete', 'Supprimer')}
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                    {r.contactName}{r.jobTitle ? ` · ${r.jobTitle}` : ''}
                                </span>
                                <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1.5 text-[#3f74ff] hover:underline"><Mail className="h-4 w-4" />{r.email}</a>
                                {r.phone && <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><Phone className="h-4 w-4" />{r.phone}</a>}
                                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                    <Users className="h-4 w-4" />{t('company_admin.forum.attendees', '{{count}} pers.', { count: r.attendees })}
                                </span>
                            </div>
                            {r.sectors && (
                                <p className="text-sm text-slate-600 dark:text-[#9aa0a6]">
                                    {t('company_admin.forum.sectors', 'Profils recherchés :')} {r.sectors}
                                </p>
                            )}
                            {r.message && <p className="text-sm text-slate-600 dark:text-[#9aa0a6] whitespace-pre-wrap">{r.message}</p>}
                        </li>
                    ))}
                </ul>
            )}
            <p className="text-xs text-slate-400">{t('company_admin.forum.retention', 'Les inscriptions sont supprimées automatiquement un an après leur dépôt.')}</p>
            <ConfirmDialog isOpen={!!deleting}
                title={t('company_admin.forum.delete_title', 'Supprimer l’inscription de {{company}} ?', { company: deleting?.company ?? '' })}
                message={t('company_admin.forum.delete_message', 'L’inscription est effacée définitivement (l’entreprise ne reçoit pas d’e-mail). Elle pourra se réinscrire avec la même adresse.')}
                confirmLabel={t('company_admin.forum.delete', 'Supprimer')} loading={remove.isPending}
                onConfirm={() => deleting && remove.mutate(deleting.id)} onClose={() => setDeleting(null)} />
        </section>
    );
}
