import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, Camera, Loader2, Sparkles } from 'lucide-react';
import { fieldClass } from '../../basics/fieldStyles';
import { fetchMyCompanySpace, updateMyCompanyPhoto, updateMyCompanySpace, updateMyKeySkills, type MyCompanySpace } from '../../../api-s/requests/CompanySpaceRequest';
import { getApiErrorMessage } from '../../../utils/errorHelper';

const KEY = ['me', 'company-space'] as const;
const MAX_LENGTH = 40;

/**
 * Profil étudiant (tutoiement) : « Apparaître dans l'Espace entreprise » (activé par défaut) et, lot 15.2, les
 * 3 compétences clés montrées sur ta carte anonyme quand ton CV n'a pas été fait sur la plateforme.
 */
export default function CompanySpaceCard() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: KEY, queryFn: fetchMyCompanySpace });
    const update = useMutation({
        mutationFn: (visible: boolean) => updateMyCompanySpace(visible),
        onSuccess: (pref) => {
            queryClient.setQueryData(KEY, pref);
            toast.success(t('student.company_space.saved', 'Préférence enregistrée.'));
        },
        onError: () => toast.error(t('student.company_space.error', 'La préférence n’a pas pu être enregistrée.')),
    });
    const checked = data ? data.visible : true;

    return (
        <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('student.company_space.title', 'Espace entreprise')}</h2>
            <label className="flex items-center justify-between gap-4 p-5 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
                <span className="flex items-center gap-4">
                    <span className="bg-slate-100 dark:bg-slate-800 p-2.5 rounded-xl text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                        <Building2 className="h-5 w-5" />
                    </span>
                    <span className="space-y-0.5">
                        <span className="block text-sm font-bold text-slate-900 dark:text-white">
                            {t('student.company_space.toggle', 'Apparaître dans l’Espace entreprise')}
                        </span>
                        <span className="block text-xs text-slate-400 dark:text-slate-500 font-medium">
                            {t('student.company_space.explanation_v3', 'Quand ton CV est validé et tant que tu n’es pas en alternance ou en contrat (un stage en cours ne te masque pas, sauf choix de l’école), les entreprises partenaires voient ta carte : ton prénom et l’initiale de ton nom, ta formation, ton département, 3 compétences et, si tu le choisis, ta photo. Ton nom complet et ton CV ne s’affichent qu’aux entreprises qui ont demandé un accès à l’école, et chaque consultation est enregistrée. Jamais ton e-mail ni ton téléphone : elles passent par le Pôle Entreprises.')}
                        </span>
                    </span>
                </span>
                <input type="checkbox" role="switch" className="h-5 w-5 accent-[#3f74ff] shrink-0 cursor-pointer" checked={checked}
                    disabled={!data || update.isPending} onChange={(e) => update.mutate(e.target.checked)} />
            </label>
            {data?.photoVisible !== undefined && <PhotoToggle pref={data} />}
            {data && <KeySkillsForm key={data.keySkills.join('\n')} initial={data} />}
        </div>
    );
}

/** Réunion du 22/12 (n° 20) : la photo ne dépend plus d'une case cachée du créateur de CV, l'étudiant choisit ici. */
export function PhotoToggle({ pref }: { pref: MyCompanySpace }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const update = useMutation({
        mutationFn: updateMyCompanyPhoto,
        onSuccess: (next) => {
            queryClient.setQueryData(KEY, next);
            toast.success(t('student.company_space.saved', 'Préférence enregistrée.'));
        },
        onError: () => toast.error(t('student.company_space.error', 'La préférence n’a pas pu être enregistrée.')),
    });
    return (
        <label className="flex items-center justify-between gap-4 p-5 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm" data-testid="company-photo">
            <span className="flex items-center gap-4">
                <span className="bg-slate-100 dark:bg-slate-800 p-2.5 rounded-xl text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                    <Camera className="h-5 w-5" />
                </span>
                <span className="space-y-0.5">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">
                        {t('student.company_space.photo_toggle', 'Montrer ma photo aux entreprises')}
                    </span>
                    <span className="block text-xs text-slate-400 dark:text-slate-500 font-medium">
                        {pref.hasPhoto
                            ? t('student.company_space.photo_hint', 'Elle reste floutée tant que l’entreprise n’a pas proposé d’offre à l’école.')
                            : t('student.company_space.photo_missing', 'Tu n’as pas encore de photo : ajoute-la dans ton profil ou dans le créateur de CV.')}
                    </span>
                </span>
            </span>
            <input type="checkbox" role="switch" className="h-5 w-5 accent-[#3f74ff] shrink-0 cursor-pointer" checked={!!pref.photoVisible}
                disabled={update.isPending} onChange={(e) => update.mutate(e.target.checked)} />
        </label>
    );
}

export function KeySkillsForm({ initial }: { initial: MyCompanySpace }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [skills, setSkills] = useState<string[]>([0, 1, 2].map((i) => initial.keySkills[i] ?? ''));
    const save = useMutation({
        mutationFn: () => updateMyKeySkills(skills.map((s) => s.trim()).filter(Boolean)),
        onSuccess: (pref) => {
            queryClient.setQueryData(KEY, pref);
            toast.success(t('student.company_space.skills_saved', 'Compétences enregistrées.'));
        },
        onError: (err) => toast.error(getApiErrorMessage(err, t('student.company_space.error', 'La préférence n’a pas pu être enregistrée.'))),
    });
    const changed = skills.map((s) => s.trim()).filter(Boolean).join('\n') !== initial.keySkills.join('\n');

    return (
        <div className="p-5 space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm" data-testid="key-skills">
            <div className="flex items-start gap-4">
                <span className="bg-slate-100 dark:bg-slate-800 p-2.5 rounded-xl text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                    <Sparkles className="h-5 w-5" />
                </span>
                <span className="space-y-0.5">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">{t('student.company_space.skills_title', 'Tes 3 compétences clés')}</span>
                    <span className="block text-xs text-slate-400 dark:text-slate-500 font-medium">
                        {t('student.company_space.skills_hint', 'Affichées sur ta carte si ton CV a été déposé en PDF. Si tu as fait ton CV sur la plateforme, ce sont ses 3 premières compétences techniques.')}
                    </span>
                </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
                {skills.map((value, i) => (
                    <input key={i} className={fieldClass(false, false)} value={value} maxLength={MAX_LENGTH}
                        aria-label={t('student.company_space.skill_label', 'Compétence {{n}}', { n: i + 1 })}
                        placeholder={t('student.company_space.skill_placeholder', 'Compétence {{n}}', { n: i + 1 })}
                        onChange={(e) => setSkills(skills.map((s, j) => (j === i ? e.target.value : s)))} />
                ))}
            </div>
            <button type="button" disabled={!changed || save.isPending} onClick={() => save.mutate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3f74ff] text-white text-sm font-semibold hover:bg-[#2f63ee] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('student.company_space.skills_save', 'Enregistrer mes compétences')}
            </button>
        </div>
    );
}
