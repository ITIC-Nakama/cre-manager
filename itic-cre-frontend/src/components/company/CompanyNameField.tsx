import { useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../basics/fieldStyles';
import { searchCompanies, type CompanyMatch } from '../../api-s/requests/CompanySpaceRequest';

/**
 * Lot 15.2 : nom de l'entreprise avec autocomplétion (API publique « Recherche d'entreprises », appelée par le serveur).
 * Choisir une suggestion remplit SIRET, effectif, code NAF et IDCC. Rien trouvé ou API absente : la saisie reste libre,
 * le formulaire ne bloque jamais.
 */
export default function CompanyNameField({ value, onChange, onPick, id, invalid = false, describedBy }: {
    value: string;
    onChange: (name: string) => void;
    onPick: (match: CompanyMatch) => void;
    id?: string;
    /** Corrections du 12/12 (A.1) : erreur reliée au champ (`aria-invalid` + `aria-describedby`). */
    invalid?: boolean;
    describedBy?: string;
}) {
    const { t } = useTranslation();
    // Suggestions rattachées à la saisie qui les a demandées : une réponse en retard ne s'affiche pas sous un autre nom.
    const [result, setResult] = useState<{ q: string; list: CompanyMatch[] }>({ q: '', list: [] });
    // Recherche en cours, pour cette saisie seulement : le sablier s'arrête dès que la saisie change.
    const [pending, setPending] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    /** Nom choisi dans la liste : pas de nouvelle recherche tant qu'il n'est pas modifié. */
    const [picked, setPicked] = useState<string | null>(null);

    const query = value.trim();
    const searchable = query.length >= 3 && query !== picked;
    const answered = searchable && result.q === query;
    const matches = answered ? result.list : [];
    const loading = searchable && pending === query;

    useEffect(() => {
        if (!searchable) return;
        let cancelled = false;
        const timer = setTimeout(() => {
            setPending(query);
            searchCompanies(query)
                .then((list) => { if (!cancelled) { setResult({ q: query, list }); setOpen(list.length > 0); setActive(-1); } })
                .catch(() => { if (!cancelled) setResult({ q: query, list: [] }); })
                .finally(() => setPending((p) => (p === query ? null : p)));
        }, 350);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query, searchable]);

    const pick = (m: CompanyMatch) => {
        setPicked(m.name);
        onChange(m.name);
        onPick(m);
        setOpen(false);
    };

    const listId = `${id ?? 'company'}-suggestions`;
    const optionId = (i: number) => `${listId}-${i}`;
    const showList = open && matches.length > 0;
    return (
        <div className="relative">
            <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#3f74ff] pointer-events-none">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
                </span>
                <input id={id} className={fieldClass(invalid)} value={value} maxLength={150} autoComplete="organization" required
                    aria-invalid={invalid} aria-describedby={describedBy}
                    role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
                    aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
                    onChange={(e) => { setPicked(null); onChange(e.target.value); }}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    onKeyDown={(e) => {
                        if (!showList) return;
                        if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
                        if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                        if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(matches[active]); }
                        if (e.key === 'Escape') setOpen(false);
                    }} />
            </div>
            {showList && (
                <ul id={listId} role="listbox" className="absolute z-10 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#15171f] shadow-xl">
                    {matches.map((m, i) => (
                        <li key={`${m.siret ?? m.name}-${i}`} id={optionId(i)} role="option" aria-selected={i === active}
                            onMouseDown={(e) => { e.preventDefault(); pick(m); }}
                            className={`px-4 py-2.5 cursor-pointer text-sm ${i === active ? 'bg-[#3f74ff]/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                            <span className="block font-semibold text-slate-800 dark:text-white">{m.name}</span>
                            <span className="block text-xs text-slate-500 dark:text-[#9aa0a6]">
                                {[m.city, m.siret ? `SIRET ${m.siret}` : null, m.headcount].filter(Boolean).join(' · ')}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            <span className="sr-only" aria-live="polite">
                {answered && !loading && matches.length === 0 ? t('company.access.no_match', 'Aucune entreprise trouvée : saisie libre.') : ''}
            </span>
        </div>
    );
}
