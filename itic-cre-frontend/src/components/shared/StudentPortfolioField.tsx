import { useState } from 'react';
import { Check, ExternalLink, Loader2, Palette, Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { displayPortfolioUrl, normalizePortfolioUrl, safePortfolioHref, updateStudentPortfolio } from '../../api-s/requests/StudentPortfolioRequest';
import { getApiErrorMessage } from '../../utils/errorHelper';

/** Fiche étudiant (équipe, lot 14) : lien vers le portfolio, ouvrable et modifiable sur place ; vouvoiement. */
export default function StudentPortfolioField({ studentId, portfolioUrl, readOnly = false }: {
    studentId: string;
    portfolioUrl?: string | null;
    readOnly?: boolean;
}) {
    const { t } = useTranslation();
    const [current, setCurrent] = useState<string | null>(portfolioUrl ?? null);
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState(portfolioUrl ?? '');
    const [saving, setSaving] = useState(false);
    const href = safePortfolioHref(current);
    const invalid = t('dashboard.etudiants.portfolio.invalid', 'Lien non valide. Exemple : https://www.behance.net/nom');

    const save = async () => {
        const normalized = normalizePortfolioUrl(value);
        if (normalized === null) {
            toast.error(invalid);
            return;
        }
        setSaving(true);
        try {
            const saved = await updateStudentPortfolio(studentId, normalized);
            setCurrent(saved.url);
            setValue(saved.url ?? '');
            setEditing(false);
            toast.success(t('dashboard.etudiants.portfolio.saved', 'Lien du portfolio enregistré.'));
        } catch (err) {
            // Le serveur nomme lui-même un lien refusé ; sans réponse lisible (serveur indisponible), on ne dit pas « non valide ».
            toast.error(getApiErrorMessage(err, t('dashboard.etudiants.portfolio.error', 'Le lien n’a pas pu être enregistré. Réessayez dans un instant.')));
        } finally {
            setSaving(false);
        }
    };

    if (editing) {
        return (
            <form noValidate className="flex items-center gap-1.5 mt-1" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <Palette className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input autoFocus type="url" inputMode="url" maxLength={300} value={value} onChange={(e) => setValue(e.target.value)}
                    aria-label={t('dashboard.etudiants.portfolio.label', 'Lien du portfolio')} placeholder="https://www.behance.net/nom"
                    className="w-56 max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-sm text-slate-800 dark:text-white" />
                <button type="submit" disabled={saving} aria-label={t('dashboard.etudiants.portfolio.save', 'Enregistrer')}
                    className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer">
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                </button>
                <button type="button" onClick={() => { setEditing(false); setValue(current ?? ''); }}
                    aria-label={t('dashboard.etudiants.portfolio.cancel', 'Annuler')}
                    className="p-1 rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="h-3.5 w-3.5" /></button>
            </form>
        );
    }
    return (
        <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 mt-0.5 min-w-0" data-testid="student-portfolio">
            <Palette className="h-3.5 w-3.5 shrink-0" />
            {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#3f74ff] hover:underline truncate">
                    <span className="truncate">{displayPortfolioUrl(href)}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
            ) : (
                <span className="italic">{t('dashboard.etudiants.portfolio.none', 'Pas de portfolio')}</span>
            )}
            {!readOnly && (
                <button type="button" onClick={() => setEditing(true)} title={t('dashboard.etudiants.portfolio.edit', 'Modifier le lien du portfolio')}
                    aria-label={t('dashboard.etudiants.portfolio.edit', 'Modifier le lien du portfolio')}
                    className="p-0.5 rounded text-slate-400 hover:text-[#3f74ff] cursor-pointer shrink-0"><Pencil className="h-3 w-3" /></button>
            )}
        </p>
    );
}
