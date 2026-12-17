import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Code2, Globe, Loader2 } from 'lucide-react';
import PdfViewerModal from '../shared/PdfViewerModal';
import { tapFeedback } from './feedback';
import { companyPortfolioPath, openTalentLink } from '../../api-s/requests/CompanySpaceRequest';

interface Props {
    slug: string;
    studentId: string;
    hasGithub: boolean;
    hasPortfolio: boolean;
    /** false : simple indicateur (« on sait qu'ils existent »), jamais le lien. */
    hasAccess: boolean;
    onAccessLost?: () => void;
    /** Nom affiché dans le titre de la visionneuse du portfolio PDF. */
    name?: string;
    className?: string;
}

/**
 * Lot 15.9 (Jules, 16/12) : GitHub et portfolio d'un talent dans la CVthèque. Sans accès : deux indicateurs, sans
 * lien (un pseudo GitHub ou un portfolio montre souvent le nom complet). Avec accès : boutons ; chaque clic passe par
 * le serveur, qui l'enregistre comme une consultation de CV, puis renvoie l'adresse (ou ouvre le PDF déposé).
 */
export default function TalentLinks({ slug, studentId, hasGithub, hasPortfolio, hasAccess, onAccessLost, name, className = '' }: Props) {
    const { t } = useTranslation();
    const [busy, setBusy] = useState<'GITHUB' | 'PORTFOLIO' | null>(null);
    const [pdfOpen, setPdfOpen] = useState(false);
    if (!hasGithub && !hasPortfolio) return null;

    const open = async (kind: 'GITHUB' | 'PORTFOLIO') => {
        tapFeedback();
        // Fenêtre ouverte tout de suite, sur le clic : sinon le navigateur la bloque après l'attente du serveur.
        const win = window.open('about:blank', '_blank');
        if (win) win.opener = null;
        setBusy(kind);
        try {
            const target = await openTalentLink(slug, studentId, kind);
            // Défense en profondeur : seule une adresse http(s) est ouverte (jamais javascript:, data:…).
            if (target.url && !/^https?:\/\//i.test(target.url)) throw Object.assign(new Error('lien refusé'), { response: { status: 404 } });
            if (target.url) {
                if (win) win.location.href = target.url;
                else window.open(target.url, '_blank', 'noopener,noreferrer');
            } else {
                win?.close();
                if (target.portfolioFile) setPdfOpen(true);
            }
        } catch (err) {
            win?.close();
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status === 403) onAccessLost?.();
            else toast.error(status === 404
                ? t('company.links.gone', 'Ce lien n’est plus disponible.')
                : t('company.links.error', 'Le lien n’a pas pu être ouvert. Réessayez dans un instant.'));
        } finally {
            setBusy(null);
        }
    };

    const items = [
        hasGithub && { kind: 'GITHUB' as const, label: 'GitHub', icon: Code2 },
        hasPortfolio && { kind: 'PORTFOLIO' as const, label: t('company.links.portfolio', 'Portfolio'), icon: Globe },
    ].filter(Boolean) as { kind: 'GITHUB' | 'PORTFOLIO'; label: string; icon: typeof Globe }[];

    return (
        <div className={`flex flex-wrap gap-2 ${className}`} data-testid="talent-links">
            {items.map(({ kind, label, icon: Icon }) => hasAccess ? (
                <button key={kind} type="button" onClick={() => open(kind)} disabled={busy !== null}
                    data-testid={`talent-link-${kind.toLowerCase()}`}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#2f5fe0] ring-1 ring-[#3f74ff]/35 transition-colors hover:bg-[#3f74ff]/10 cursor-pointer disabled:opacity-60 dark:text-[#8fb0ff]">
                    {busy === kind ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />} {label}
                </button>
            ) : (
                <span key={kind} data-testid={`talent-indicator-${kind.toLowerCase()}`}
                    title={t('company.links.with_access', 'Visible avec un accès au profil complet')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                </span>
            ))}
            {pdfOpen && (
                <PdfViewerModal isOpen url={companyPortfolioPath(slug, studentId)} fileName="portfolio.pdf"
                    title={name ? `${name} · ${t('company.links.portfolio', 'Portfolio')}` : t('company.links.portfolio', 'Portfolio')}
                    onClose={() => setPdfOpen(false)} />
            )}
        </div>
    );
}
