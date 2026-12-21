import { useState, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { renderTitleWithGradient } from '../../utils/titleUtils';
import { Search, Loader2, ShieldCheck, SlidersHorizontal, X, Download } from 'lucide-react';
import { fetchAllAuditLogs } from '../../api-s/requests/AuditRequest';
import { buildAuditLogsCsv, downloadCsv } from '../../utils/csvExport';

import { useAuditLogsInfinite } from '../../hooks/useAudit';
import { AUDIT_ACTIONS, auditActionColor } from '../../utils/auditActionColors';
import CustomSelect from '../../components/basics/CustomSelect';
import DateInput from '../../components/basics/DateInput';
import InfiniteScrollSentinel from '../../components/shared/InfiniteScrollSentinel';
import SortableTh, { toggleSort, type SortState } from '../../components/basics/SortableTh';

const PAGE_SIZE = 20;

const SORT_FIELD_BY_COLUMN: Record<string, string> = {
  action: 'action',
  description: 'description',
  actor: 'actorLastName',
  date: 'createdAt',
};

function toSortParam(sort: SortState | null): string {
  if (!sort) return 'createdAt,desc';
  const field = SORT_FIELD_BY_COLUMN[sort.key];
  if (!field) return 'createdAt,desc';
  return `${field},${sort.direction}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function AuditLogsPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState<SortState | null>(null);
  const handleSort = (key: string) => setSort((prev) => toggleSort(prev, key));
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const params = useMemo(() => ({
    size: PAGE_SIZE,
    search: debouncedSearch || undefined,
    action: actionFilter || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
    sort: toSortParam(sort),
  }), [debouncedSearch, actionFilter, fromDate, toDate, sort]);

  const {
    items: logs, totalElements, isLoading, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage,
  } = useAuditLogsInfinite(params);

  const actionOptions = [
    { value: '', label: t('dashboard.audit_page.filter_all_actions') },
    ...AUDIT_ACTIONS.map((action) => ({
      value: action,
      label: t(`dashboard.audit_page.actions.${action}`, { defaultValue: action }),
    })),
  ];

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  /** Télécharge tout le journal qui correspond aux filtres affichés (et pas seulement les lignes déjà chargées). */
  const handleExport = async () => {
    setIsExporting(true);
    setExportError(false);
    try {
      const all = await fetchAllAuditLogs({
        search: params.search, action: params.action, from: params.from, to: params.to, sort: params.sort,
      });
      const csv = buildAuditLogsCsv(all, (action) => t(`dashboard.audit_page.actions.${action}`, { defaultValue: action }));
      downloadCsv(csv, `journal-audit-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch {
      setExportError(true);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSearch = (value: string) => {
    setSearch(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setDebouncedSearch(value), 400);
  };

  const handleClearSearch = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearch('');
    setDebouncedSearch('');
  };

  const handleActionFilterChange = (value: string) => {
    setActionFilter(value);
  };

  const handleFromDateChange = (value: string) => {
    setFromDate(value);
  };

  const handleToDateChange = (value: string) => {
    setToDate(value);
  };

  return (
    <div className="flex flex-col gap-6  animate-fadeIn text-slate-800 dark:text-slate-100">

      {/* Header + Filters (sticky ensemble) */}
      <div className="sticky top-0 z-10 bg-slate-50 dark:bg-[#020203] py-2 flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="h-7 w-7 text-[#E2762F] shrink-0" />
            {renderTitleWithGradient(t('dashboard.audit_page.title', "Journaux d'Audit"), 'itic-gradient-blue')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-1">
            {t('dashboard.audit_page.subtitle', { count: totalElements })}
          </p>
        </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48 max-w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder={t('dashboard.audit_page.search_placeholder')}
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {search && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={t('common.clear', 'Effacer')}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <CustomSelect
          value={actionFilter}
          options={actionOptions}
          onChange={handleActionFilterChange}
          icon={<SlidersHorizontal className="h-4 w-4 text-slate-400" />}
          className="min-w-56"
          searchable
        />
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <label htmlFor="audit-from" className="sr-only">{t('dashboard.audit_page.from_date')}</label>
          <DateInput id="audit-from" value={fromDate} max={toDate || undefined} onChange={handleFromDateChange} />
          <span>{t('dashboard.audit_page.date_separator')}</span>
          <label htmlFor="audit-to" className="sr-only">{t('dashboard.audit_page.to_date')}</label>
          <DateInput id="audit-to" value={toDate} min={fromDate || undefined} onChange={handleToDateChange} />
        </div>
        {isFetching && !isLoading && <Loader2 className="h-4 w-4 text-slate-400 animate-spin" />}
        <button
          type="button"
          onClick={handleExport}
          disabled={isExporting || totalElements === 0}
          className="ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E2762F] text-white text-sm font-semibold hover:bg-[#c9661f] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {isExporting ? t('dashboard.audit_page.export_running') : t('dashboard.audit_page.export')}
        </button>
        {exportError && (
          <p role="alert" className="w-full text-sm text-red-600 dark:text-red-400">{t('dashboard.audit_page.export_error')}</p>
        )}
      </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <SortableTh label={t('dashboard.audit_page.table.action')} sortKey="action" currentSort={sort} onSort={handleSort} />
                <SortableTh label={t('dashboard.audit_page.table.description')} sortKey="description" currentSort={sort} onSort={handleSort} />
                <SortableTh label={t('dashboard.audit_page.table.actor')} sortKey="actor" currentSort={sort} onSort={handleSort} />
                <SortableTh label={t('dashboard.audit_page.table.date')} sortKey="date" currentSort={sort} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="text-center py-16">
                    <Loader2 className="h-6 w-6 text-slate-400 animate-spin mx-auto" />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-16 text-slate-400">
                    {t('dashboard.audit_page.table.empty')}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${auditActionColor(log.action)}`}>
                        {t(`dashboard.audit_page.actions.${log.action}`, { defaultValue: log.action })}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-400 max-w-[360px]">
                      {log.description ?? (`${log.targetType ?? ''} ${log.targetId ?? ''}`.trim() || '—')}
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-400" title={log.actorEmail ?? undefined}>
                      {log.actorFirstName || log.actorLastName
                        ? `${log.actorFirstName ?? ''} ${log.actorLastName ?? ''}`.trim()
                        : (log.actorEmail ?? '—')}
                    </td>
                    <td className="px-6 py-4 text-slate-400 font-mono text-xs whitespace-nowrap">
                      {formatDate(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && logs.length > 0 && (
          <InfiniteScrollSentinel
            hasMore={!!hasNextPage}
            isLoadingMore={isFetchingNextPage}
            onLoadMore={fetchNextPage}
          />
        )}
      </div>
    </div>
  );
}
