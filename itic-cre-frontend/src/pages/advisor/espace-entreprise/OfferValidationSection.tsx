import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, ShieldCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { fieldClass } from '../../../components/basics/fieldStyles';
import {
    fetchOfferValidationSettings, updateOfferValidationSettings,
} from '../../../api-s/requests/CompanySpaceRequest';
import type { OfferValidationSettings } from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { NEW_REQUESTS_KEY } from './useNewCompanyRequestCount';

const OFFER_SETTINGS_KEY = ['company-space', 'offer-settings'] as const;

/**
 * Lot 15.3 : qui valide les offres des entreprises (rôles, fonctions, personnes nommées ; rien de choisi = toute
 * l'équipe) et plafond d'offres par entreprise et par jour. Modification : admin ; les autres voient la règle.
 */
export default function OfferValidationSection({ isAdmin }: { isAdmin: boolean }) {
    const { t } = useTranslation();
    const { data, isError } = useQuery({ queryKey: OFFER_SETTINGS_KEY, queryFn: fetchOfferValidationSettings });
    if (isError) {
        return <p role="alert" className="text-sm text-red-500">{t('company_offers.settings_error', 'Le réglage des valideurs n’a pas pu être chargé.')}</p>;
    }
    if (!data) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
    return <Form key={JSON.stringify([data.roles, data.jobTitles, data.validatorIds, data.dailyCap])} initial={data} isAdmin={isAdmin} />;
}

function Form({ initial, isAdmin }: { initial: OfferValidationSettings; isAdmin: boolean }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [roles, setRoles] = useState<string[]>(initial.roles);
    const [jobTitles, setJobTitles] = useState<string[]>(initial.jobTitles);
    const [people, setPeople] = useState<string[]>(initial.validatorIds);
    const [dailyCap, setDailyCap] = useState<number>(initial.dailyCap);
    const [newTitle, setNewTitle] = useState('');
    const save = useMutation({
        mutationFn: () => updateOfferValidationSettings({ roles, jobTitles, validatorIds: people, dailyCap }),
        onSuccess: (s) => {
            queryClient.setQueryData(OFFER_SETTINGS_KEY, s);
            queryClient.invalidateQueries({ queryKey: NEW_REQUESTS_KEY });
            queryClient.invalidateQueries({ queryKey: ['company-space', 'offers'] });
            toast.success(t('company_admin.saved', 'Enregistré.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    const toggle = (list: string[], value: string, set: (v: string[]) => void) =>
        set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
    const addTitle = (value: string) => {
        const v = value.trim().replace(/\s+/g, ' ');
        if (v && !jobTitles.some((j) => j.toLowerCase() === v.toLowerCase())) setJobTitles([...jobTitles, v]);
        setNewTitle('');
    };
    const validCap = Number.isInteger(dailyCap) && dailyCap >= 1 && dailyCap <= 50;
    const open = roles.length === 0 && jobTitles.length === 0 && people.length === 0;
    const suggestions = initial.knownJobTitles.filter((k) => !jobTitles.some((j) => j.toLowerCase() === k.toLowerCase()));
    const roleLabel = (r: string) => r === 'ADMIN' ? t('company_offers.role_admin', 'Administrateurs') : t('company_offers.role_advisor', 'Conseillers');

    return (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4" data-testid="offer-validation-settings">
            <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><ShieldCheck className="h-4 w-4" />{t('company_offers.settings_title', 'Validation des offres des entreprises')}</h2>
            <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                {t('company_offers.settings_text', 'Les valideurs reçoivent un e-mail à chaque nouvelle offre et voient la pastille « Offres à valider ». Rien de choisi : toute l’équipe valide. Sinon, valide qui a l’un des rôles, l’une des fonctions ou fait partie des personnes choisies. Un administrateur peut toujours décider.')}
            </p>

            <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_offers.settings_roles', 'Par rôle')}</legend>
                <div className="flex flex-wrap gap-4">
                    {['ADVISOR', 'ADMIN'].map((r) => (
                        <label key={r} className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-100">
                            <input type="checkbox" className="h-5 w-5 accent-[#3f74ff]" checked={roles.includes(r)} disabled={!isAdmin}
                                onChange={() => toggle(roles, r, setRoles)} />
                            {roleLabel(r)}
                        </label>
                    ))}
                </div>
            </fieldset>

            <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_offers.settings_titles', 'Par fonction (champ « Fonction » du conseiller)')}</legend>
                <div className="flex flex-wrap gap-2">
                    {jobTitles.map((j) => (
                        <span key={j} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#3f74ff]/10 text-[#2f5fe0] dark:text-[#8fb0ff] text-xs font-semibold">
                            {j}
                            {isAdmin && (
                                <button type="button" aria-label={t('company_offers.remove_title', 'Retirer {{title}}', { title: j })}
                                    onClick={() => setJobTitles(jobTitles.filter((x) => x !== j))} className="cursor-pointer"><X className="h-3 w-3" /></button>
                            )}
                        </span>
                    ))}
                    {jobTitles.length === 0 && <span className="text-xs text-slate-400">{t('company_offers.none', 'Aucune')}</span>}
                </div>
                {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                        <input className={`${fieldClass(false, false)} max-w-xs`} value={newTitle} maxLength={100} list="offer-validator-titles"
                            placeholder={t('company_offers.add_title_placeholder', 'Ex. Chargée de relations entreprises')}
                            onChange={(e) => setNewTitle(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTitle(newTitle); } }} />
                        <datalist id="offer-validator-titles">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
                        <button type="button" onClick={() => addTitle(newTitle)} disabled={!newTitle.trim()}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer">
                            <Plus className="h-4 w-4" />{t('company_offers.add_title', 'Ajouter')}
                        </button>
                    </div>
                )}
            </fieldset>

            <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_offers.settings_people', 'Personnes nommées')}</legend>
                <div className="grid gap-1.5 sm:grid-cols-2 max-h-56 overflow-y-auto pr-1">
                    {initial.staff.map((s) => (
                        <label key={s.id} className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-100">
                            <input type="checkbox" className="h-4 w-4 accent-[#3f74ff]" checked={people.includes(s.id)} disabled={!isAdmin}
                                onChange={() => toggle(people, s.id, setPeople)} />
                            <span className="truncate">{s.name}<span className="text-slate-400"> · {s.jobTitle?.trim() || (s.role === 'ADMIN' ? t('company_offers.role_admin_one', 'Administrateur') : t('company_offers.role_advisor_one', 'Conseiller'))}</span></span>
                        </label>
                    ))}
                </div>
            </fieldset>

            <label className="block space-y-1.5 max-w-xs">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_offers.settings_cap', 'Offres par entreprise et par jour')}</span>
                <input type="number" min={1} max={50} className={fieldClass(!validCap, false)} value={Number.isNaN(dailyCap) ? '' : dailyCap} disabled={!isAdmin}
                    onChange={(e) => setDailyCap(e.target.valueAsNumber)} data-testid="offer-cap" />
                <span className="block text-xs text-slate-400">{t('company_offers.settings_cap_hint', 'De 1 à 50, sur 24 heures glissantes. Par défaut : 3.')}</span>
            </label>

            <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="current-validators">
                <span className="font-semibold">{t('company_offers.current_validators', 'Valideurs actuels :')}</span>{' '}
                {open
                    ? t('company_offers.everyone', 'toute l’équipe ({{count}} personne(s))', { count: initial.validators.length })
                    : initial.validators.length > 0 ? initial.validators.map((v) => v.name).join(', ') : t('company_offers.nobody', 'personne (seuls les administrateurs peuvent décider)')}
            </p>

            {isAdmin ? (
                <button type="button" disabled={save.isPending || !validCap} onClick={() => save.mutate()} data-testid="save-offer-validation"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                    {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                </button>
            ) : <p className="text-xs text-slate-400">{t('company_admin.settings.admin_only', 'Modification réservée aux administrateurs.')}</p>}
        </section>
    );
}
