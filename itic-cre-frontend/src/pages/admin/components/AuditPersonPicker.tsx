import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Search, X } from 'lucide-react';
import { searchAuditPeople, type AuditPerson } from '../../../api-s/requests/AuditRequest';

/** Délai entre la dernière lettre tapée et la recherche. */
export const PERSON_SEARCH_DELAY_MS = 300;

interface Props {
    /** Étudiants, personnel ou tout le monde : la liste ne propose que ce type de comptes. */
    scope: 'all' | 'students' | 'staff';
    value: AuditPerson | null;
    onChange: (person: AuditPerson | null) => void;
    /** Texte en cours, remonté pour bloquer le téléchargement tant qu'il n'est pas transformé en choix. */
    query: string;
    onQueryChange: (query: string) => void;
}

/**
 * Choix d'une personne précise pour l'export du journal d'audit (21/12/2026) : on tape au moins
 * deux lettres, la liste propose les comptes qui correspondent (nom, e-mail, rôle) et on en choisit un.
 */
export default function AuditPersonPicker({ scope, value, onChange, query, onQueryChange }: Props) {
    const { t } = useTranslation();
    const listId = useId();
    const inputId = useId();
    const [results, setResults] = useState<AuditPerson[]>([]);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const requestId = useRef(0);

    useEffect(() => {
        const text = query.trim();
        if (value || text.length < 2) return;
        const id = ++requestId.current;
        const timer = setTimeout(() => {
            setLoading(true);
            setFailed(false);
            searchAuditPeople(text, scope)
                .then((people) => { if (id === requestId.current) { setResults(people); setActive(0); } })
                .catch(() => { if (id === requestId.current) { setResults([]); setFailed(true); } })
                .finally(() => { if (id === requestId.current) setLoading(false); });
        }, PERSON_SEARCH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [query, scope, value]);

    const roleLabel = (role: AuditPerson['role']) => t(`dashboard.audit_page.export_dialog.person_role_${role}`);

    const choose = (person: AuditPerson) => {
        onChange(person);
        onQueryChange('');
        setOpen(false);
    };

    if (value) {
        return (
            <div className="flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl border border-[#E2762F]/50 bg-orange-50 dark:bg-orange-950/30"
                data-testid="audit-person-selected">
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {value.firstName} {value.lastName}
                        <span className="ml-2 text-xs font-medium text-slate-500">{roleLabel(value.role)}</span>
                    </p>
                    <p className="text-xs text-slate-500 truncate">{value.email}</p>
                </div>
                <button type="button" onClick={() => onChange(null)}
                    aria-label={t('dashboard.audit_page.export_dialog.person_clear', { name: `${value.firstName} ${value.lastName}` })}
                    className="p-1.5 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-900/40 text-slate-500 cursor-pointer shrink-0">
                    <X className="h-4 w-4" />
                </button>
            </div>
        );
    }

    const searchable = query.trim().length >= 2;
    const showList = open && searchable;

    return (
        <div className="relative">
            <label htmlFor={inputId} className="sr-only">{t('dashboard.audit_page.export_dialog.person')}</label>
            <Search className="pointer-events-none absolute left-3 top-[1.15rem] -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input id={inputId} type="text" role="combobox" autoComplete="off"
                aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
                aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
                value={query}
                placeholder={t('dashboard.audit_page.export_dialog.person_placeholder')}
                onChange={(e) => { onQueryChange(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
                    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                    if (e.key === 'Enter' && showList && results[active]) { e.preventDefault(); choose(results[active]); }
                    if (e.key === 'Escape' && showList) { e.stopPropagation(); setOpen(false); }
                }}
                className="w-full pl-9 pr-9 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            {loading && searchable && <Loader2 className="absolute right-3 top-[1.15rem] -translate-y-1/2 h-4 w-4 animate-spin text-slate-400" />}

            {showList && (
                <ul id={listId} role="listbox"
                    className="mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm py-1">
                    {!loading && failed && (
                        <li className="px-3 py-2 text-sm text-red-600 dark:text-red-400">{t('dashboard.audit_page.export_dialog.person_error')}</li>
                    )}
                    {!loading && !failed && results.length === 0 && (
                        <li className="px-3 py-2 text-sm text-slate-500">{t('dashboard.audit_page.export_dialog.person_none')}</li>
                    )}
                    {results.map((person, index) => (
                        <li key={person.email} id={`${listId}-${index}`} role="option" aria-selected={index === active}
                            onMouseDown={(e) => { e.preventDefault(); choose(person); }}
                            onMouseEnter={() => setActive(index)}
                            className={`px-3 py-2 cursor-pointer ${index === active ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>
                            <p className="text-sm font-medium text-slate-900 dark:text-white">
                                {person.firstName} {person.lastName}
                                <span className="ml-2 text-xs font-medium text-slate-500">{roleLabel(person.role)}</span>
                            </p>
                            <p className="text-xs text-slate-500">{person.email}</p>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
