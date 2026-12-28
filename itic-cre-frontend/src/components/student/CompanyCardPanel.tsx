import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { fetchMyCompanySpace } from '../../api-s/requests/CompanySpaceRequest';
import { KeySkillsForm, PhotoToggle } from '../dashboard/parametres/CompanySpaceCard';

const KEY = ['me', 'company-space'] as const;

/**
 * « Ma carte vue par les entreprises » sur le tableau de bord (retour de Jules du 28/12). Les 3 compétences clés et
 * l'option « Montrer ma photo aux entreprises » n'existaient que dans les paramètres : trop loin, peu d'étudiants les
 * remplissaient. Mêmes réglages, mêmes appels, posés là où l'étudiant arrive. La photo reste éteinte tant qu'il n'a pas
 * dit oui (droit à l'image). Tant que la question « Montrer ta photo ? » est affichée au-dessus, on ne la double pas.
 */
export default function CompanyCardPanel() {
    const { t } = useTranslation();
    const { data } = useQuery({ queryKey: KEY, queryFn: fetchMyCompanySpace, retry: false });
    if (!data?.visible) return null;
    const asking = data.hasPhoto === true && data.photoAsked === false;

    return (
        <section aria-labelledby="company-card-panel" data-testid="company-card-panel" className="space-y-3">
            <div>
                <h2 id="company-card-panel" className="text-base font-bold text-slate-900 dark:text-white">
                    {t('student.company_space.panel_title', 'Ta carte vue par les entreprises')}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    {t('student.company_space.panel_hint', 'Ce que les entreprises partenaires voient de toi en premier.')}
                </p>
            </div>
            <KeySkillsForm key={data.keySkills.join('\n')} initial={data} />
            {data.photoVisible !== undefined && !asking && <PhotoToggle pref={data} />}
        </section>
    );
}
