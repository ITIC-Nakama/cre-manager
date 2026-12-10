import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, Download, Eye, Loader2, Lock, LockOpen, Mail, Phone, Search, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import { fieldClass } from '../../../components/basics/fieldStyles';
import { useModalLayer } from '../../../hooks/useModalLayer';
import {
    approveAccessRequest, deleteCompany, fetchAccessRequests, fetchBlockedDeletedCompanies, fetchCompanies, fetchCompanyViews,
    liftBlockedDeletedCompany, refuseAccessRequest, revokeCompanyAccess, setCompanyBlocked, type AdminCompany,
    type BlockedDeletedCompany, type CompanyAccessRequest,
} from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { NEW_REQUESTS_KEY } from './useNewCompanyRequestCount';
import { companiesCsv } from './companiesCsv';

const COMPANIES_KEY = ['company-space', 'companies'] as const;
const ACCESS_REQUESTS_KEY = ['company-space', 'access-requests'] as const;
const BLOCKED_DELETED_KEY = ['company-space', 'blocked-companies'] as const;

const matches = (c: AdminCompany, q: string) => {
    const needle = q.trim().toLocaleLowerCase('fr');
    if (!needle) return true;
    return [c.companyName, c.contactName, c.email, c.siret, c.nafCode].some((v) => v?.toLocaleLowerCase('fr').includes(needle));
};

/**
 * Lot 15.2 : entreprises qui ont demandé un accès aux profils (fiche remplie par le formulaire et l'API « Recherche
 * d'entreprises »), fin de l'accès, dernière visite, consultations ; retrait de l'accès (journal d'audit).
 * Lot 15.4 : demandes d'accès à valider (réglage « après validation par ITIC »), recherche, export, blocage, suppression
 * (admins).
 */
export default function CompaniesTab({ isAdmin = false }: { isAdmin?: boolean }) {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const { data, isLoading, isError } = useQuery({ queryKey: COMPANIES_KEY, queryFn: fetchCompanies });
    const [query, setQuery] = useState('');
    const [revoking, setRevoking] = useState<AdminCompany | null>(null);
    const [blocking, setBlocking] = useState<AdminCompany | null>(null);
    const [deleting, setDeleting] = useState<AdminCompany | null>(null);
    const [viewsOf, setViewsOf] = useState<AdminCompany | null>(null);
    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: COMPANIES_KEY });
        queryClient.invalidateQueries({ queryKey: ACCESS_REQUESTS_KEY });
        queryClient.invalidateQueries({ queryKey: NEW_REQUESTS_KEY });
        queryClient.invalidateQueries({ queryKey: BLOCKED_DELETED_KEY });
    };
    const onError = (err: unknown) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.')));
    const revoke = useMutation({
        mutationFn: (id: string) => revokeCompanyAccess(id),
        onSuccess: () => { setRevoking(null); refresh(); toast.success(t('company_admin.companies.revoked', 'Accès retiré.')); },
        onError,
    });
    const block = useMutation({
        mutationFn: ({ id, blocked }: { id: string; blocked: boolean }) => setCompanyBlocked(id, blocked),
        onSuccess: (c) => {
            setBlocking(null);
            refresh();
            toast.success(c.blocked
                ? t('company_admin.companies.blocked_done', 'Entreprise bloquée.')
                : t('company_admin.companies.unblocked_done', 'Entreprise débloquée : elle peut redemander un accès.'));
        },
        onError,
    });
    const remove = useMutation({
        mutationFn: (id: string) => deleteCompany(id),
        onSuccess: () => { setDeleting(null); refresh(); toast.success(t('company_admin.companies.deleted', 'Fiche supprimée.')); },
        onError,
    });
    const shown = useMemo(() => (data ?? []).filter((c) => matches(c, query)), [data, query]);
    const date = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' }) : '—');

    const exportCsv = () => {
        const blob = new Blob([companiesCsv(shown)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `espace-entreprise-entreprises-${new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    // La file des demandes ne dépend pas de la liste : elle reste visible si la liste est en erreur ou en chargement.
    if (isError || isLoading || !data) return (
        <div className="space-y-4">
            <AccessRequestsSection onDecided={refresh} />
            {isError
                ? <p className="text-sm text-red-500 py-10 text-center" role="alert">{t('company_admin.companies.error', 'La liste des entreprises n’a pas pu être chargée.')}</p>
                : <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}
        </div>
    );
    return (
        <div className="space-y-4">
            <AccessRequestsSection onDecided={refresh} />
            <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                {t('company_admin.companies.intro', 'Entreprises qui ont reçu un lien d’accès aux profils complets. Chaque profil et chaque CV ouvert est enregistré.')}
            </p>
            {data.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <label className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input type="search" className={`${fieldClass(false, false)} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)}
                            placeholder={t('company_admin.companies.search_placeholder', 'Entreprise, contact, e-mail, SIRET…')}
                            aria-label={t('company_admin.companies.search', 'Rechercher une entreprise')} />
                    </label>
                    <button type="button" onClick={exportCsv} disabled={shown.length === 0}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer">
                        <Download className="h-4 w-4" /> {t('company_admin.companies.export', 'Exporter ({{count}})', { count: shown.length })}
                    </button>
                </div>
            )}
            {data.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">{t('company_admin.companies.empty', 'Aucune entreprise pour le moment.')}</p>
            ) : shown.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">{t('company_admin.companies.no_match', 'Aucune entreprise ne correspond à cette recherche.')}</p>
            ) : (
                <ul className="space-y-3">
                    {shown.map((c) => (
                        <li key={c.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-3" data-testid="company-row">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900 dark:text-white break-words">
                                        {c.companyName}
                                        {c.blocked ? (
                                            <span className="ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                                                {t('company_admin.companies.blocked_since', 'Bloquée depuis le {{date}}', { date: date(c.blockedAt) })}
                                            </span>
                                        ) : c.approvedAt === null ? (
                                            <span className="ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                                                {t('company_admin.companies.awaiting', 'En attente de validation')}
                                            </span>
                                        ) : (
                                            <span className={`ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 ${c.accessExpiresAt
                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                                {c.accessExpiresAt
                                                    ? t('company_admin.companies.access_until', 'Accès jusqu’au {{date}}', { date: date(c.accessExpiresAt) })
                                                    : t('company_admin.companies.no_access', 'Sans accès')}
                                            </span>
                                        )}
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
                                    {c.accessExpiresAt && !c.blocked && (
                                        <button type="button" onClick={() => setRevoking(c)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer">
                                            <Ban className="h-4 w-4" /> {t('company_admin.companies.revoke', 'Retirer l’accès')}
                                        </button>
                                    )}
                                    {c.blocked ? (
                                        <button type="button" onClick={() => block.mutate({ id: c.id, blocked: false })} disabled={block.isPending}
                                            aria-label={t('company_admin.companies.unblock_aria', 'Débloquer {{company}}', { company: c.companyName })}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50">
                                            <LockOpen className="h-4 w-4" /> {t('company_admin.companies.unblock', 'Débloquer')}
                                        </button>
                                    ) : (
                                        <button type="button" onClick={() => setBlocking(c)}
                                            aria-label={t('company_admin.companies.block_aria', 'Bloquer {{company}}', { company: c.companyName })}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-sm font-semibold text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer">
                                            <Lock className="h-4 w-4" /> {t('company_admin.companies.block', 'Bloquer')}
                                        </button>
                                    )}
                                    {isAdmin && (
                                        <button type="button" onClick={() => setDeleting(c)} aria-label={t('company_admin.companies.delete_aria', 'Supprimer la fiche de {{company}}', { company: c.companyName })}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-500 hover:text-red-600 cursor-pointer">
                                            <Trash2 className="h-4 w-4" /> {t('company_admin.companies.delete', 'Supprimer')}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{c.contactName}</span>
                                <a href={`mailto:${encodeURIComponent(c.email)}`} className="inline-flex items-center gap-1.5 text-[#3f74ff] hover:underline break-all"><Mail className="h-4 w-4 shrink-0" />{c.email}</a>
                                {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><Phone className="h-4 w-4" />{c.phone}</a>}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
                                {t('company_admin.companies.summary', 'Dernière visite : {{visit}} · {{profiles}} profil(s) et {{cvs}} CV ouverts · {{offers}} offre(s) déposée(s)', {
                                    visit: date(c.lastVisitAt), profiles: c.profileViews, cvs: c.cvViews, offers: c.offers,
                                })}
                                {c.offers > 0 && (
                                    <> · <Link to="/supervisor/espace-entreprise?onglet=offres" className="font-semibold text-[#3f74ff] hover:underline">
                                        {t('company_admin.companies.see_offers', 'Voir les offres')}
                                    </Link></>
                                )}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
            <ConfirmDialog isOpen={!!revoking} title={t('company_admin.companies.revoke_title', 'Retirer l’accès de {{company}} ?', { company: revoking?.companyName ?? '' })}
                message={t('company_admin.companies.revoke_message', 'Le lien reçu par e-mail et le navigateur de l’entreprise ne donneront plus accès aux profils complets. Elle pourra en redemander un.')}
                confirmLabel={t('company_admin.companies.revoke', 'Retirer l’accès')} loading={revoke.isPending}
                onConfirm={() => revoking && revoke.mutate(revoking.id)} onClose={() => setRevoking(null)} />
            <ConfirmDialog isOpen={!!blocking} title={t('company_admin.companies.block_title', 'Bloquer {{company}} ?', { company: blocking?.companyName ?? '' })}
                message={t('company_admin.companies.block_message', 'Son accès est retiré tout de suite et elle ne pourra plus en redemander (le formulaire n’enverra plus rien). Ses offres en attente sont refusées, sans e-mail. Vous pourrez la débloquer.')}
                confirmLabel={t('company_admin.companies.block', 'Bloquer')} loading={block.isPending}
                onConfirm={() => blocking && block.mutate({ id: blocking.id, blocked: true })} onClose={() => setBlocking(null)} />
            <ConfirmDialog isOpen={!!deleting} title={t('company_admin.companies.delete_title', 'Supprimer la fiche de {{company}} ?', { company: deleting?.companyName ?? '' })}
                message={t('company_admin.companies.delete_message', 'La fiche, ses liens, ses consultations, ses offres non publiées et ses demandes « Ce profil m’intéresse » sont effacés définitivement (demande de l’entreprise, RGPD). Les offres déjà publiées restent dans « Offres d’emploi », sauf celles dont l’adresse de candidature est celle du contact : elles sont retirées.')
                    + (deleting?.blocked ? ' ' + t('company_admin.companies.delete_blocked_kept', 'Cette entreprise est bloquée : elle le reste. Seuls son SIRET et une empreinte de son adresse e-mail sont gardés, pour qu’elle ne puisse pas redemander d’accès (blocage levable plus bas, « Entreprises supprimées restées bloquées »).') : '')}
                confirmLabel={t('company_admin.companies.delete', 'Supprimer')} loading={remove.isPending}
                onConfirm={() => deleting && remove.mutate(deleting.id)} onClose={() => setDeleting(null)} />
            <BlockedDeletedSection />
            {viewsOf && <ViewsModal company={viewsOf} onClose={() => setViewsOf(null)} />}
        </div>
    );
}

/**
 * Lot 15.4 (corrections) : entreprises bloquées puis supprimées. Il ne reste que leur SIRET et une empreinte de leur
 * adresse : le formulaire les ignore tant que le blocage n'est pas levé. Rien si la liste est vide.
 */
function BlockedDeletedSection() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: BLOCKED_DELETED_KEY, queryFn: fetchBlockedDeletedCompanies });
    const [lifting, setLifting] = useState<BlockedDeletedCompany | null>(null);
    const lift = useMutation({
        mutationFn: (id: string) => liftBlockedDeletedCompany(id),
        onSuccess: () => {
            setLifting(null);
            queryClient.invalidateQueries({ queryKey: BLOCKED_DELETED_KEY });
            toast.success(t('company_admin.blocked_deleted.lifted', 'Blocage levé : l’entreprise peut redemander un accès.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    if (!data || data.length === 0) return null;
    const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });
    const label = (b: BlockedDeletedCompany) => (b.siret ? `SIRET ${b.siret}` : t('company_admin.blocked_deleted.no_siret', 'Sans SIRET (adresse e-mail seulement)'));
    return (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3"
            aria-label={t('company_admin.blocked_deleted.title', 'Entreprises supprimées restées bloquées')}>
            <div>
                <h2 className="font-bold text-slate-900 dark:text-white">
                    {t('company_admin.blocked_deleted.title_count', 'Entreprises supprimées restées bloquées ({{count}})', { count: data.length })}
                </h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                    {t('company_admin.blocked_deleted.intro', 'Leur fiche est effacée. Seuls le SIRET et une empreinte de l’adresse e-mail sont gardés : une nouvelle demande avec l’un ou l’autre est ignorée.')}
                </p>
            </div>
            <ul className="space-y-2">
                {data.map((b) => (
                    <li key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3" data-testid="blocked-deleted">
                        <span className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{label(b)}</span>
                            <span className="text-slate-500 dark:text-[#9aa0a6]">
                                {' · '}{t('company_admin.blocked_deleted.dates', 'bloquée le {{blocked}}, fiche supprimée le {{deleted}}', { blocked: day(b.blockedAt), deleted: day(b.deletedAt) })}
                            </span>
                        </span>
                        <button type="button" onClick={() => setLifting(b)}
                            aria-label={t('company_admin.blocked_deleted.lift_aria', 'Lever le blocage ({{label}})', { label: label(b) })}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
                            <LockOpen className="h-4 w-4" /> {t('company_admin.blocked_deleted.lift', 'Lever le blocage')}
                        </button>
                    </li>
                ))}
            </ul>
            <ConfirmDialog isOpen={!!lifting} title={t('company_admin.blocked_deleted.lift_title', 'Lever le blocage ?')}
                message={t('company_admin.blocked_deleted.lift_message', 'L’entreprise ({{label}}) pourra de nouveau demander un accès aux profils. Cette action est inscrite au journal d’audit.', { label: lifting ? label(lifting) : '' })}
                confirmLabel={t('company_admin.blocked_deleted.lift', 'Lever le blocage')} loading={lift.isPending}
                onConfirm={() => lifting && lift.mutate(lifting.id)} onClose={() => setLifting(null)} />
        </section>
    );
}

/** Lot 15.4 : demandes d'accès en attente de validation (réglage « après validation par ITIC »). Rien si la file est vide. */
function AccessRequestsSection({ onDecided }: { onDecided: () => void }) {
    const { t, i18n } = useTranslation();
    // Rafraîchie comme la pastille du menu (chaque minute), pour que les deux restent d'accord.
    const { data: queue, isError } = useQuery({ queryKey: ACCESS_REQUESTS_KEY, queryFn: fetchAccessRequests, refetchInterval: 60_000 });
    const data = queue?.content;
    const [refusing, setRefusing] = useState<CompanyAccessRequest | null>(null);
    const approve = useMutation({
        mutationFn: (id: string) => approveAccessRequest(id),
        onSuccess: () => { onDecided(); toast.success(t('company_admin.access_requests.approved', 'Accès accordé : le lien part par e-mail.')); },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    if (isError) return <p className="text-sm text-red-500" role="alert">{t('company_admin.access_requests.error', 'Les demandes d’accès à valider n’ont pas pu être chargées.')}</p>;
    if (!data || data.length === 0) return null;
    return (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3"
            aria-label={t('company_admin.access_requests.title', 'Demandes d’accès à valider')}>
            <div>
                <h2 className="font-bold text-slate-900 dark:text-white">
                    {t('company_admin.access_requests.title_count', 'Demandes d’accès à valider ({{count}})', { count: data.length })}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                    {queue?.canDecide
                        ? t('company_admin.access_requests.intro', 'Aucun lien n’est envoyé avant votre accord. « Accorder » envoie le lien d’accès par e-mail ; « Refuser » prévient l’entreprise.')
                        : t('company_admin.access_requests.read_only', 'Aucun lien n’est envoyé avant l’accord d’un valideur (onglet Réglages) : vous voyez la file en lecture seule.')}
                </p>
            </div>
            <ul className="space-y-2">
                {data.map((r) => (
                    <li key={r.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3" data-testid="access-request">
                        <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-slate-900 dark:text-white break-words">
                                {r.companyName}
                                {r.firstRequest && (
                                    <span className="ml-2 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
                                        {t('company_admin.access_requests.first', 'Première demande')}
                                    </span>
                                )}
                            </p>
                            <p className="text-sm text-slate-600 dark:text-slate-300 break-all">{r.contactName} · {r.email}{r.phone ? ` · ${r.phone}` : ''}</p>
                            <p className="text-xs text-slate-400">
                                {[r.siret ? `SIRET ${r.siret}` : null, r.headcount, r.nafCode ? `NAF ${r.nafCode}` : null].filter(Boolean).join(' · ')
                                    || t('company_admin.companies.no_siret', 'Fiche saisie à la main')}
                                {' · '}{new Date(r.createdAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}
                            </p>
                            {r.offerTitle && (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('company_admin.access_requests.offer', 'Avec une offre : {{title}}', { title: r.offerTitle })}
                                </p>
                            )}
                        </div>
                        {queue?.canDecide && <div className="flex gap-2 shrink-0">
                            <button type="button" onClick={() => approve.mutate(r.id)} disabled={approve.isPending}
                                aria-label={t('company_admin.access_requests.approve_aria', 'Accorder l’accès à {{company}}', { company: r.companyName })}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                                {approve.isPending && approve.variables === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                {t('company_admin.access_requests.approve', 'Accorder')}
                            </button>
                            <button type="button" onClick={() => setRefusing(r)}
                                aria-label={t('company_admin.access_requests.refuse_aria', 'Refuser la demande de {{company}}', { company: r.companyName })}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer">
                                <X className="h-4 w-4" /> {t('company_admin.access_requests.refuse', 'Refuser')}
                            </button>
                        </div>}
                    </li>
                ))}
            </ul>
            {refusing && <RefuseAccessModal request={refusing} onDone={() => { setRefusing(null); onDecided(); }} onClose={() => setRefusing(null)} />}
        </section>
    );
}

function RefuseAccessModal({ request, onDone, onClose }: { request: CompanyAccessRequest; onDone: () => void; onClose: () => void }) {
    const { t } = useTranslation();
    useModalLayer();
    const [reason, setReason] = useState('');
    const [alsoBlock, setAlsoBlock] = useState(false);
    const refuse = useMutation({
        mutationFn: () => refuseAccessRequest(request.id, reason, alsoBlock),
        onSuccess: () => { toast.success(t('company_admin.access_requests.refused', 'Demande refusée : l’entreprise est prévenue.')); onDone(); },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !refuse.isPending) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, refuse.isPending]);
    const heading = t('company_admin.access_requests.refuse_title', 'Refuser la demande de {{company}}', { company: request.companyName });
    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60" role="dialog" aria-modal="true" aria-label={heading}>
            <div className="bg-white dark:bg-[#15171f] w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{heading}</h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                    {request.firstRequest
                        ? t('company_admin.access_requests.refuse_text_first', 'L’entreprise reçoit un e-mail. Sa fiche et son offre éventuelle sont effacées : elle pourra redemander un accès, sauf si vous la bloquez.')
                        : t('company_admin.access_requests.refuse_text', 'L’entreprise reçoit un e-mail. Sa fiche reste, sans nouvel accès.')}
                </p>
                <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-rose-600" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
                    <span>{t('company_admin.access_requests.also_block', 'Bloquer aussi cette entreprise (elle ne pourra plus redemander d’accès)')}</span>
                </label>
                <label className="block space-y-1.5">
                    <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_offers.reason_label', 'Motif (facultatif, envoyé à l’entreprise)')}</span>
                    <textarea className={`${fieldClass(false, false)} min-h-[96px]`} value={reason} maxLength={1000} autoFocus onChange={(e) => setReason(e.target.value)} />
                </label>
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        {t('common.cancel', 'Annuler')}
                    </button>
                    <button type="button" disabled={refuse.isPending} onClick={() => refuse.mutate()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer">
                        {refuse.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        {t('company_admin.access_requests.refuse_confirm', 'Refuser la demande')}
                    </button>
                </div>
            </div>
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
