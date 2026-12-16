import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, LayoutGrid, Link2, Loader2, Search, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { fieldClass } from '../../../components/basics/fieldStyles';
import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import {
    fetchCompanySpaceSettings, regenerateCompanySpaceKey, updateCompanySpaceSettings,
} from '../../../api-s/requests/CompanySpaceRequest';
import type { CandidateContractRule, CompanySpaceSettings } from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';
import { SETTINGS_KEY } from './queryKeys';
import { isHexColor } from '../../../components/company/levelColors';
import { LEVEL_LABEL as ADMIN_LEVEL_LABEL } from './programFormHelpers';

const LEVEL_LABEL: Record<string, string> = ADMIN_LEVEL_LABEL;
import OfferValidationSection from './OfferValidationSection';

type ColorKey = 'levelColorBts' | 'levelColorBachelor' | 'levelColorMastere';
const COLOR_FIELDS: { key: ColorKey; level: string }[] = [
    { key: 'levelColorBts', level: 'BTS' }, { key: 'levelColorBachelor', level: 'BACHELOR' }, { key: 'levelColorMastere', level: 'MASTERE' },
];

type TextKey = 'homeTitle' | 'homeIntro' | 'contactTitle' | 'contactText' | 'address' | 'phone' | 'promotionIntro' | 'warningText' | 'notificationEmail';

/** Textes de l'Espace entreprise, adresse prévenue et accès par lien privé (modification : admin). */
export default function SettingsTab({ isAdmin }: { isAdmin: boolean }) {
    const { t } = useTranslation();
    const { data } = useQuery({ queryKey: SETTINGS_KEY, queryFn: fetchCompanySpaceSettings });
    if (!data) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
    return <SettingsForm key={data.accessKey + String(data.privateAccess)} initial={data} isAdmin={isAdmin} t={t} />;
}

function SettingsForm({ initial, isAdmin, t }: { initial: CompanySpaceSettings; isAdmin: boolean; t: ReturnType<typeof useTranslation>['t'] }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState(initial);
    const [confirmKey, setConfirmKey] = useState(false);
    const onSaved = (s: CompanySpaceSettings) => {
        queryClient.setQueryData(SETTINGS_KEY, s);
        queryClient.invalidateQueries({ queryKey: ['company-space', 'directory'] });
        toast.success(t('company_admin.saved', 'Enregistré.'));
    };
    const save = useMutation({
        mutationFn: (body: Partial<CompanySpaceSettings>) => updateCompanySpaceSettings(body),
        onSuccess: onSaved,
        onError: (err) => toast.error(getApiErrorMessage(err, t('company_admin.save_error', 'La modification n’a pas pu être enregistrée.'))),
    });
    const regenerate = useMutation({ mutationFn: regenerateCompanySpaceKey, onSuccess: (s) => { setConfirmKey(false); onSaved(s); } });

    const fields: { key: TextKey; label: string; multiline?: boolean; hint?: string }[] = [
        { key: 'homeTitle', label: t('company_admin.settings.home_title', 'Titre de l’accueil') },
        { key: 'homeIntro', label: t('company_admin.settings.home_intro', 'Texte de l’accueil'), multiline: true },
        { key: 'promotionIntro', label: t('company_admin.settings.promotion_intro', 'Texte d’une page de formation'), hint: t('company_admin.settings.promotion_intro_hint', '{formation} est remplacé par le nom de la formation.') },
        { key: 'warningText', label: t('company_admin.settings.warning', 'Avertissement') },
        { key: 'contactTitle', label: t('company_admin.settings.contact_title', 'Titre du bloc contact') },
        { key: 'contactText', label: t('company_admin.settings.contact_text', 'Texte du bloc contact'), multiline: true },
        { key: 'address', label: t('company_admin.settings.address', 'Adresse'), multiline: true },
        { key: 'phone', label: t('company_admin.settings.phone', 'Téléphone') },
        { key: 'notificationEmail', label: t('company_admin.settings.notification_email', 'Adresse prévenue à chaque demande'), hint: t('company_admin.settings.notification_email_hint', 'Vide : seulement le badge du menu.') },
    ];
    const privateLink = `${window.location.origin}/entreprise?cle=${encodeURIComponent(form.accessKey)}`;
    const validDays = Number.isInteger(form.accessLinkDays) && form.accessLinkDays >= 1 && form.accessLinkDays <= 365;
    const retention = form.companyRetentionMonths ?? 12;
    const validRetention = Number.isInteger(retention) && retention >= 1 && retention <= 36;
    const contractRule: CandidateContractRule = form.candidateContractRule ?? 'EXCEPT_STAGE';
    const contractRules: { value: CandidateContractRule; label: string; hint: string }[] = [
        { value: 'EXCEPT_STAGE', label: t('company_admin.settings.rule_except_stage', 'Masquer les étudiants en alternance ou en contrat (par défaut)'),
            hint: t('company_admin.settings.rule_except_stage_hint', 'Un stage en cours ne masque pas : le stagiaire peut chercher son alternance.') },
        { value: 'ALL', label: t('company_admin.settings.rule_all', 'Masquer aussi les étudiants en stage'),
            hint: t('company_admin.settings.rule_all_hint', 'Tout contrat en cours, stage compris, retire l’étudiant de l’Espace entreprise.') },
        { value: 'NONE', label: t('company_admin.settings.rule_none', 'Ne pas tenir compte des contrats'),
            hint: t('company_admin.settings.rule_none_hint', 'Restent exigés dans tous les cas : CV validé, accord de l’étudiant et compte actif.') },
    ];

    return (
        <div className="space-y-6 max-w-3xl">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4">
                <h2 className="font-bold text-slate-900 dark:text-white">{t('company_admin.settings.texts', 'Textes et contact')}</h2>
                {fields.map((f) => (
                    <label key={f.key} className="block space-y-1.5">
                        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{f.label}</span>
                        {f.multiline ? (
                            <textarea className={`${fieldClass(false, false)} min-h-20`} value={form[f.key] ?? ''} disabled={!isAdmin}
                                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                        ) : (
                            <input className={fieldClass(false, false)} value={form[f.key] ?? ''} disabled={!isAdmin}
                                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                        )}
                        {f.hint && <span className="block text-xs text-slate-400">{f.hint}</span>}
                    </label>
                ))}
                {isAdmin ? (
                    <button type="button" disabled={save.isPending}
                        onClick={() => save.mutate(Object.fromEntries(fields.map((f) => [f.key, form[f.key] ?? ''])) as Partial<CompanySpaceSettings>)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                    </button>
                ) : <p className="text-xs text-slate-400">{t('company_admin.settings.admin_only', 'Modification réservée aux administrateurs.')}</p>}
            </section>

            {/* Lot 15.8 (point 1) : synonymes de la recherche « Je cherche… ». */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-3" data-testid="search-settings">
                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <Search className="h-4 w-4" />{t('company_admin.settings.search_title', 'Recherche « Je cherche… »')}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('company_admin.settings.search_hint', 'Synonymes : un groupe par ligne, expressions séparées par « = ». Chercher l’une trouve aussi les autres (exemple : community manager = réseaux sociaux = social media). Vide : la liste par défaut.')}
                </p>
                <textarea className={`${fieldClass(false, false)} min-h-40 font-mono text-[13px]`} value={form.searchSynonyms ?? ''} disabled={!isAdmin}
                    aria-label={t('company_admin.settings.search_synonyms', 'Synonymes de la recherche')} data-testid="search-synonyms"
                    onChange={(e) => setForm({ ...form, searchSynonyms: e.target.value })} />
                {isAdmin && (
                    <button type="button" disabled={save.isPending} onClick={() => save.mutate({ searchSynonyms: form.searchSynonyms ?? '' })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                    </button>
                )}
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4" data-testid="directory-settings">
                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><LayoutGrid className="h-4 w-4" />{t('company_admin.settings.directory_title', 'Annuaire')}</h2>
                <label className="flex items-start gap-3 text-sm text-slate-800 dark:text-slate-100">
                    <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#3f74ff]" checked={form.hideEmptyPrograms} disabled={!isAdmin}
                        onChange={(e) => setForm({ ...form, hideEmptyPrograms: e.target.checked })} />
                    <span>
                        <span className="block font-semibold">{t('company_admin.settings.hide_empty', 'Masquer les formations sans CV')}</span>
                        <span className="block text-xs text-slate-500 dark:text-[#9aa0a6]">
                            {t('company_admin.settings.hide_empty_hint', 'Une formation sans aucun CV visible sort de l’annuaire et revient dès qu’un CV apparaît. Un domaine ou un niveau vide disparaît aussi. Son lien direct reste valable. L’œil de l’onglet « Formations » masque une formation même avec des CV.')}
                        </span>
                    </span>
                </label>
                <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_admin.settings.level_colors', 'Couleur de chaque niveau')}</legend>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {COLOR_FIELDS.map((c) => (
                            <div key={c.key} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                                <input type="color" aria-label={LEVEL_LABEL[c.level]} className="h-9 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer disabled:cursor-default"
                                    value={isHexColor(form[c.key]) ? form[c.key] : '#000000'} disabled={!isAdmin}
                                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })} />
                                <span className="font-semibold">{LEVEL_LABEL[c.level]}</span>
                                <span className="w-28 shrink-0">
                                    <input className={`${fieldClass(!isHexColor(form[c.key]), false)} font-mono text-xs`} value={form[c.key] ?? ''} disabled={!isAdmin}
                                        aria-label={t('company_admin.settings.level_color_code', 'Code de la couleur {{level}}', { level: LEVEL_LABEL[c.level] })}
                                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value.trim() })} />
                                </span>
                            </div>
                        ))}
                    </div>
                    <span className="block text-xs text-slate-400">{t('company_admin.settings.level_colors_hint', 'Format #rrggbb. Par défaut : BTS cyan, Bachelor bleu, Mastère violet.')}</span>
                </fieldset>
                {isAdmin ? (
                    <button type="button" disabled={save.isPending || COLOR_FIELDS.some((c) => !isHexColor(form[c.key]))} data-testid="save-directory"
                        onClick={() => save.mutate({
                            hideEmptyPrograms: form.hideEmptyPrograms, levelColorBts: form.levelColorBts,
                            levelColorBachelor: form.levelColorBachelor, levelColorMastere: form.levelColorMastere,
                        })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                    </button>
                ) : <p className="text-xs text-slate-400">{t('company_admin.settings.admin_only', 'Modification réservée aux administrateurs.')}</p>}
            </section>

            {/* Lot 15.2 : lien d'accès envoyé aux entreprises après le formulaire. */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4" data-testid="access-settings">
                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><Link2 className="h-4 w-4" />{t('company_admin.settings.access_title', 'Accès des entreprises aux profils')}</h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                    {t('company_admin.settings.access_text', 'Sans rien remplir, une entreprise voit des profils anonymes. Après un formulaire court, elle reçoit par e-mail un lien qui ouvre les noms et les CV, sans compte ni mot de passe. Les liens déjà envoyés gardent leur date de fin.')}
                </p>
                <label className="block space-y-1.5 max-w-xs">
                    <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_admin.settings.access_days', 'Durée du lien d’accès (jours)')}</span>
                    <input type="number" min={1} max={365} className={fieldClass(!validDays, false)} value={Number.isNaN(form.accessLinkDays) ? '' : form.accessLinkDays} disabled={!isAdmin}
                        onChange={(e) => setForm({ ...form, accessLinkDays: e.target.valueAsNumber })} />
                    <span className="block text-xs text-slate-400">{t('company_admin.settings.access_days_hint', 'De 1 à 365 jours. Par défaut : 30.')}</span>
                </label>
                {/* Lot 15.4 : nouvelles demandes accordées automatiquement ou après validation par ITIC. */}
                <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_admin.settings.approval_title', 'Nouvelles demandes d’accès')}</legend>
                    {[false, true].map((required) => (
                        <label key={String(required)} className="flex items-start gap-3 text-sm text-slate-800 dark:text-slate-100">
                            <input type="radio" name="access-approval" className="mt-0.5 h-4 w-4 accent-[#3f74ff]" disabled={!isAdmin}
                                checked={(form.accessApprovalRequired ?? false) === required}
                                onChange={() => setForm({ ...form, accessApprovalRequired: required })} />
                            <span>
                                <span className="block font-semibold">
                                    {required
                                        ? t('company_admin.settings.approval_on', 'Après validation par ITIC')
                                        : t('company_admin.settings.approval_off', 'Accordées automatiquement (par défaut)')}
                                </span>
                                <span className="block text-xs text-slate-500 dark:text-[#9aa0a6]">
                                    {required
                                        ? t('company_admin.settings.approval_on_hint', 'Une entreprise qui n’a jamais eu d’accès reçoit d’abord « Demande bien reçue » ; la demande attend dans l’onglet « Entreprises » et le lien ne part qu’après « Accorder ». Une entreprise déjà accordée reçoit son lien directement.')
                                        : t('company_admin.settings.approval_off_hint', 'Le lien d’accès part tout de suite après le formulaire.')}
                                </span>
                            </span>
                        </label>
                    ))}
                </fieldset>
                <label className="block space-y-1.5 max-w-xs">
                    <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t('company_admin.settings.retention', 'Effacer les entreprises sans visite après (mois)')}</span>
                    <input type="number" min={1} max={36} className={fieldClass(!validRetention, false)} value={Number.isNaN(retention) ? '' : retention} disabled={!isAdmin}
                        onChange={(e) => setForm({ ...form, companyRetentionMonths: e.target.valueAsNumber })} />
                    <span className="block text-xs text-slate-400">{t('company_admin.settings.retention_hint', 'De 1 à 36 mois. Par défaut : 12. Annoncé dans le formulaire d’accès. Une entreprise bloquée garde sa fiche.')}</span>
                </label>
                {isAdmin ? (
                    <button type="button" disabled={save.isPending || !validDays || !validRetention} data-testid="save-access"
                        onClick={() => save.mutate({
                            accessLinkDays: form.accessLinkDays, accessApprovalRequired: form.accessApprovalRequired ?? false,
                            companyRetentionMonths: retention,
                        })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                    </button>
                ) : <p className="text-xs text-slate-400">{t('company_admin.settings.admin_only', 'Modification réservée aux administrateurs.')}</p>}
            </section>

            {/* Lot 15.4 : critère de contrat des candidats visibles. */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4" data-testid="candidate-settings">
                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><Users className="h-4 w-4" />{t('company_admin.settings.candidates_title', 'Candidats visibles')}</h2>
                <fieldset className="space-y-2">
                    <legend className="sr-only">{t('company_admin.settings.candidates_title', 'Candidats visibles')}</legend>
                    {contractRules.map((r) => (
                        <label key={r.value} className="flex items-start gap-3 text-sm text-slate-800 dark:text-slate-100">
                            <input type="radio" name="contract-rule" className="mt-0.5 h-4 w-4 accent-[#3f74ff]" disabled={!isAdmin}
                                checked={contractRule === r.value} onChange={() => setForm({ ...form, candidateContractRule: r.value })} />
                            <span>
                                <span className="block font-semibold">{r.label}</span>
                                <span className="block text-xs text-slate-500 dark:text-[#9aa0a6]">{r.hint}</span>
                            </span>
                        </label>
                    ))}
                </fieldset>
                {isAdmin ? (
                    <button type="button" disabled={save.isPending} data-testid="save-candidates"
                        onClick={() => save.mutate({ candidateContractRule: contractRule })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 cursor-pointer">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('company_admin.form.save', 'Enregistrer')}
                    </button>
                ) : <p className="text-xs text-slate-400">{t('company_admin.settings.admin_only', 'Modification réservée aux administrateurs.')}</p>}
            </section>

            {/* Lot 15.3 : valideurs des offres déposées par les entreprises et plafond par jour. */}
            <OfferValidationSection isAdmin={isAdmin} />

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 space-y-4">
                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><KeyRound className="h-4 w-4" />{t('company_admin.settings.private_title', 'Accès par lien privé')}</h2>
                <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                    {t('company_admin.settings.private_text', 'Désactivé : l’Espace entreprise est ouvert à toute personne qui a l’adresse (jamais référencé par les moteurs de recherche). Activé : seules les personnes qui ont le lien avec la clé y accèdent.')}
                </p>
                <label className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    <input type="checkbox" role="switch" className="h-5 w-5 accent-[#3f74ff]" checked={initial.privateAccess} disabled={!isAdmin || save.isPending}
                        onChange={(e) => save.mutate({ privateAccess: e.target.checked })} />
                    {initial.privateAccess ? t('company_admin.settings.private_on', 'Activé') : t('company_admin.settings.private_off', 'Désactivé')}
                </label>
                {initial.privateAccess && (
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <input readOnly className={`${fieldClass(false, false)} font-mono text-xs`} value={privateLink} onFocus={(e) => e.target.select()} />
                            <button type="button" title={t('company_admin.programs.copy', 'Copier le lien')}
                                onClick={() => navigator.clipboard.writeText(privateLink).then(() => toast.success(t('company_admin.link_copied', 'Lien copié')))}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#3f74ff] cursor-pointer"><Copy className="h-4 w-4" /></button>
                        </div>
                        {isAdmin && (
                            <button type="button" onClick={() => setConfirmKey(true)} className="text-sm font-semibold text-red-600 hover:text-red-700 cursor-pointer">
                                {t('company_admin.settings.regenerate', 'Générer une nouvelle clé')}
                            </button>
                        )}
                    </div>
                )}
            </section>
            <ConfirmDialog isOpen={confirmKey} title={t('company_admin.settings.regenerate_title', 'Générer une nouvelle clé ?')}
                message={t('company_admin.settings.regenerate_message', 'Les liens déjà envoyés aux entreprises cesseront de fonctionner.')}
                confirmLabel={t('company_admin.settings.regenerate', 'Générer une nouvelle clé')} loading={regenerate.isPending}
                onConfirm={() => regenerate.mutate()} onClose={() => setConfirmKey(false)} />
        </div>
    );
}
