import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Eye, Loader2, Mail, Phone, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import { useModalLayer } from '../../../hooks/useModalLayer';
import { fetchCompanies, fetchCompanyViews, revokeCompanyAccess, type AdminCompany } from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';

const COMPANIES_KEY = ['company-space', 'companies'] as const;

/**
 * Lot 15.2 : entreprises qui ont demandé un accès aux profils (fiche remplie par le formulaire et l'API « Recherche
 * d'entreprises »), fin de l'accès, dernière visite, consultations ; retrait de l'accès (journal d'audit).
 * Recherche, export et suppression : lot 15.4.
 */
export default function CompaniesTab() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const { data, isLoading, isError } = useQuery({ queryKey: COMPANIES_KEY, queryFn: fetchCompanies });
    const [revoking, setRevoking] = useState<AdminCompany | null>(null);
    const [viewsOf, setViewsOf] = useState<AdminCompany | null>(null);
    const revoke = useMutation({
        mutationFn: (id: string) => revokeCompanyAccess(id),
        onSuccess: () => {
            setRevoking(null);
            queryClient.invalidateQueries({ queryKey: COMPANIES_KEY });
            toast.success(t('company_admin.companies.revoked', 'Accès retiré.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' }) : '—');

    if (isError) return <p className="text-sm text-red-500 py-10 text-center" role="alert">{t('company_admin.companies.error', 'La liste des entreprises n’a pas pu être chargée.')}</p>;
    if (isLoading || !data) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
    return (
        <div className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                {t('company_admin.companies.intro', 'Entreprises qui ont reçu un lien d’accès aux profils complets. Chaque profil et chaque CV ouvert est enregistré.')}
            </p>
            {data.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">{t('company_admin.companies.empty', 'Aucune entreprise pour le moment.')}</p>
            ) : (
                <ul className="space-y-3">
                    {data.map((c) => (
                        <li key={c.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-3" data-testid="company-row">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900 dark:text-white">
                                        {c.companyName}
                                        <span className={`ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 ${c.accessExpiresAt
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                            {c.accessExpiresAt
                                                ? t('company_admin.companies.access_until', 'Accès jusqu’au {{date}}', { date: date(c.accessExpiresAt) })
                                                : t('company_admin.companies.no_access', 'Sans accès')}
                                        </span>
                                    </p>
                                    <p className="text-xs text-slate-400">
                                        {[c.siret ? `SIRET ${c.siret}` : null, c.headcount, c.nafCode ? `NAF ${c.nafCode}` : null, c.idcc ? `IDCC ${c.idcc}` : null]
                                            .filter(Boolean).join(' · ') || t('company_admin.companies.no_siret', 'Fiche saisie à la main')}
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" onClick={() => setViewsOf(c)}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                                        <Eye className="h-4 w-4" /> {t('company_admin.companies.views', 'Consultations ({{count}})', { count: c.profileViews + c.cvViews })}
                                    </button>
                                    {c.accessExpiresAt && (
                                        <button type="button" onClick={() => setRevoking(c)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer">
                                            <Ban className="h-4 w-4" /> {t('company_admin.companies.revoke', 'Retirer l’accès')}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{c.contactName}</span>
                                <a href={`mailto:${encodeURIComponent(c.email)}`} className="inline-flex items-center gap-1.5 text-[#3f74ff] hover:underline"><Mail className="h-4 w-4" />{c.email}</a>
                                {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><Phone className="h-4 w-4" />{c.phone}</a>}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
                                {t('company_admin.companies.summary', 'Dernière visite : {{visit}} · {{profiles}} profil(s) et {{cvs}} CV ouverts · {{offers}} offre(s) déposée(s)', {
                                    visit: date(c.lastVisitAt), profiles: c.profileViews, cvs: c.cvViews, offers: c.offers,
                                })}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
            <ConfirmDialog isOpen={!!revoking} title={t('company_admin.companies.revoke_title', 'Retirer l’accès de {{company}} ?', { company: revoking?.companyName ?? '' })}
                message={t('company_admin.companies.revoke_message', 'Le lien reçu par e-mail et le navigateur de l’entreprise ne donneront plus accès aux profils complets. Elle pourra en redemander un.')}
                confirmLabel={t('company_admin.companies.revoke', 'Retirer l’accès')} loading={revoke.isPending}
                onConfirm={() => revoking && revoke.mutate(revoking.id)} onClose={() => setRevoking(null)} />
            {viewsOf && <ViewsModal company={viewsOf} onClose={() => setViewsOf(null)} />}
        </div>
    );
}

function ViewsModal({ company, onClose }: { company: AdminCompany; onClose: () => void }) {
    const { t, i18n } = useTranslation();
    useModalLayer();
    const { data, isLoading, isError } = useQuery({ queryKey: ['company-space', 'companies', company.id, 'views'], queryFn: () => fetchCompanyViews(company.id) });
    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60" role="dialog" aria-modal="true"
            aria-label={t('company_admin.companies.views_title', 'Consultations de {{company}}', { company: company.companyName })}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[85vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {t('company_admin.companies.views_title', 'Consultations de {{company}}', { company: company.companyName })}
                    </h2>
                    <button type="button" onClick={onClose} aria-label={t('company.request.close', 'Fermer')} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                {isError ? (
                    <p className="p-8 text-center text-sm text-red-500" role="alert">{t('company_admin.companies.views_error', 'Les consultations n’ont pas pu être chargées.')}</p>
                ) : isLoading || !data ? (
                    <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                ) : data.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">{t('company_admin.companies.views_empty', 'Aucun profil ni CV ouvert.')}</p>
                ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {data.map((v, i) => (
                            <li key={`${v.studentId}-${v.viewedAt}-${i}`} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                                <span className="min-w-0">
                                    <Link to={`/supervisor/etudiants/${v.studentId}`} className="font-semibold text-[#3f74ff] hover:underline">{v.studentName}</Link>
                                    {v.promotion && <span className="block text-xs text-slate-400">{v.promotion}</span>}
                                </span>
                                <span className="text-right shrink-0">
                                    <span className="block font-medium text-slate-700 dark:text-slate-200">
                                        {v.kind === 'CV' ? t('company_admin.companies.kind_cv', 'CV ouvert') : t('company_admin.companies.kind_profile', 'Profil complet')}
                                    </span>
                                    <span className="block text-xs text-slate-400">{new Date(v.viewedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
