import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Loader2, X } from 'lucide-react';
import CustomSelect from '../../../components/basics/CustomSelect';
import DateInput from '../../../components/basics/DateInput';
import { fetchAllAuditLogs, AUDIT_EXPORT_MAX_ROWS, type AuditPerson } from '../../../api-s/requests/AuditRequest';
import { buildAuditLogsCsv, downloadCsv } from '../../../utils/csvExport';
import {
    auditExportFilename, filterByAuthor, filterByPerson, periodRange, personMatchesAuthor, type AuditAuthor, type AuditPeriod,
} from '../../../utils/auditExport';
import AuditPersonPicker from './AuditPersonPicker';
import { AUDIT_ACTIONS } from '../../../utils/auditActionColors';

export interface AuditExportInitial {
    search?: string;
    action?: string;
    from?: string;
    to?: string;
}

/**
 * « Télécharger le journal » (21/12/2026) : choix de la période, de l'auteur (étudiants ou personnel),
 * d'une personne (choisie dans une liste, filtrée sur son e-mail exact) et d'une action, puis export CSV de toutes les lignes correspondantes.
 * Page réservée aux administrateurs (route et API).
 */
export default function AuditExportDialog({ initial, onClose }: { initial: AuditExportInitial; onClose: () => void }) {
    const { t } = useTranslation();
    const [period, setPeriod] = useState<AuditPeriod>(initial.from || initial.to ? 'custom' : 'all');
    const [customFrom, setCustomFrom] = useState(initial.from ?? '');
    const [customTo, setCustomTo] = useState(initial.to ?? '');
    const [author, setAuthor] = useState<AuditAuthor>('all');
    const [person, setPerson] = useState<AuditPerson | null>(null);
    /** Texte tapé dans le choix de la personne ; la recherche de l'écran sert de point de départ. */
    const [personQuery, setPersonQuery] = useState(initial.search ?? '');
    const [action, setAction] = useState(initial.action ?? '');
    const [status, setStatus] = useState<'idle' | 'running' | 'empty' | 'error' | 'done'>('idle');
    const [rowCount, setRowCount] = useState(0);

    const periodOptions = (['all', 'today', 'last7', 'last30', 'thisMonth', 'custom'] as AuditPeriod[]).map((value) => ({
        value, label: t(`dashboard.audit_page.export_dialog.period_${value}`),
    }));
    const authorOptions = (['all', 'students', 'staff', 'system'] as AuditAuthor[]).map((value) => ({
        value, label: t(`dashboard.audit_page.export_dialog.author_${value}`),
    }));
    const actionOptions = [
        { value: '', label: t('dashboard.audit_page.filter_all_actions') },
        ...AUDIT_ACTIONS.map((a) => ({ value: a, label: t(`dashboard.audit_page.actions.${a}`, { defaultValue: a }) })),
    ];

    /** Un nom tapé mais pas choisi dans la liste ne filtre rien : on le dit au lieu de tout télécharger. */
    const personPending = !person && personQuery.trim().length > 0;

    const changeAuthor = (next: AuditAuthor) => {
        setAuthor(next);
        if (person && !personMatchesAuthor(person.role, next)) setPerson(null);
        if (next === 'system') setPersonQuery('');
    };

    const handleDownload = async () => {
        if (personPending) return;
        setStatus('running');
        try {
            const range = periodRange(period, new Date(), { from: customFrom, to: customTo });
            const fetched = await fetchAllAuditLogs({
                search: person?.email,
                action: action || undefined,
                from: range.from,
                to: range.to,
                sort: 'createdAt,desc',
            });
            const rows = filterByAuthor(filterByPerson(fetched, person?.email), author);
            setRowCount(rows.length);
            if (rows.length === 0) {
                setStatus('empty');
                return;
            }
            const csv = buildAuditLogsCsv(rows, (a) => t(`dashboard.audit_page.actions.${a}`, { defaultValue: a }));
            downloadCsv(csv, auditExportFilename(author, range, person));
            setStatus('done');
        } catch {
            setStatus('error');
        }
    };

    const labelClass = 'text-xs font-semibold text-slate-600 dark:text-slate-300';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true"
            aria-labelledby="audit-export-title">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h2 id="audit-export-title" className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                            <Download className="h-4 w-4 text-[#E2762F]" /> {t('dashboard.audit_page.export_dialog.title')}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">{t('dashboard.audit_page.export_dialog.subtitle')}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('common.close', 'Fermer')}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer">
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4">
                    <div className="flex flex-col gap-1.5">
                        <span className={labelClass}>{t('dashboard.audit_page.export_dialog.period')}</span>
                        <CustomSelect value={period} options={periodOptions} className="w-full" onChange={(v) => setPeriod(v as AuditPeriod)} />
                        {period === 'custom' && (
                            <div className="flex items-center gap-2 text-sm text-slate-500 pt-1">
                                <label htmlFor="audit-export-from" className="sr-only">{t('dashboard.audit_page.from_date')}</label>
                                <DateInput id="audit-export-from" value={customFrom} max={customTo || undefined} onChange={setCustomFrom} />
                                <span>{t('dashboard.audit_page.date_separator')}</span>
                                <label htmlFor="audit-export-to" className="sr-only">{t('dashboard.audit_page.to_date')}</label>
                                <DateInput id="audit-export-to" value={customTo} min={customFrom || undefined} onChange={setCustomTo} />
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <span className={labelClass}>{t('dashboard.audit_page.export_dialog.author')}</span>
                        <CustomSelect value={author} options={authorOptions} className="w-full" onChange={(v) => changeAuthor(v as AuditAuthor)} />
                    </div>

                    {author !== 'system' && (
                        <div className="flex flex-col gap-1.5">
                            <span className={labelClass}>{t('dashboard.audit_page.export_dialog.person')}</span>
                            <AuditPersonPicker scope={author} value={person} onChange={setPerson}
                                query={personQuery} onQueryChange={setPersonQuery} />
                            <p className={`text-xs ${personPending ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500'}`}>
                                {personPending
                                    ? t('dashboard.audit_page.export_dialog.person_pending')
                                    : t('dashboard.audit_page.export_dialog.person_hint')}
                            </p>
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <span className={labelClass}>{t('dashboard.audit_page.export_dialog.action')}</span>
                        <CustomSelect value={action} options={actionOptions} className="w-full" onChange={setAction} searchable />
                    </div>

                    {status === 'empty' && (
                        <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{t('dashboard.audit_page.export_dialog.empty')}</p>
                    )}
                    {status === 'done' && (
                        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
                            {t('dashboard.audit_page.export_dialog.done', { count: rowCount })}
                            {rowCount >= AUDIT_EXPORT_MAX_ROWS ? ` ${t('dashboard.audit_page.export_dialog.truncated', { max: AUDIT_EXPORT_MAX_ROWS })}` : ''}
                        </p>
                    )}
                    {status === 'error' && (
                        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t('dashboard.audit_page.export_error')}</p>
                    )}
                </div>

                <div className="flex justify-end gap-2 p-5 border-t border-slate-100 dark:border-slate-800">
                    <button type="button" onClick={onClose}
                        className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        {t('common.close', 'Fermer')}
                    </button>
                    <button type="button" onClick={handleDownload} disabled={status === 'running' || personPending}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E2762F] text-white text-sm font-semibold hover:bg-[#c9661f] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer">
                        {status === 'running' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        {status === 'running' ? t('dashboard.audit_page.export_running') : t('dashboard.audit_page.export_dialog.download')}
                    </button>
                </div>
            </div>
        </div>
    );
}
