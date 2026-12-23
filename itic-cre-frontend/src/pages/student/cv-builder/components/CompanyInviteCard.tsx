import { Camera, Wrench } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { CvBuilderFormValues, CvFormSectionKey } from '../../../../types/models/CVBuilder';
import { useCvPhoto } from './photo/cvPhotoContext';

/** Compétences affichées sur la carte de l'étudiant dans l'Espace entreprise. */
const SHOWN_SKILLS = 3;

/**
 * Réunion du 22/12 (n° 21) : beaucoup de cartes de l'Espace entreprise n'avaient ni photo ni compétences, parce que
 * rien ne le demandait. Cette invitation dit ce qui manque, ouvre la bonne section, et disparaît quand tout y est.
 */
export default function CompanyInviteCard({ onOpenSection }: { onOpenSection: (key: CvFormSectionKey) => void }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CvBuilderFormValues>();
  const source = useCvPhoto()?.info.source ?? 'NONE';
  const [shown, skills] = useWatch({ control, name: ['data.identite.afficherPhoto', 'data.competences.techniques'] });
  const needsPhoto = source === 'NONE' || !shown;
  const missingSkills = Math.max(0, SHOWN_SKILLS - (skills ?? []).filter((s) => s?.trim()).length);
  if (!needsPhoto && missingSkills === 0) return null;
  const button = 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3f74ff] hover:bg-[#2f63ee] text-white text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3f74ff] focus-visible:ring-offset-2';

  return (
    <section aria-labelledby="cv-company-invite" data-testid="company-invite"
      className="flex flex-col gap-3 p-4 rounded-2xl bg-[#3f74ff]/10 border border-[#3f74ff]/25">
      <div>
        <h3 id="cv-company-invite" className="text-base font-bold text-slate-900 dark:text-white">
          {t('studentCvBuilder.invite.title', 'Les entreprises voient ta carte avant ton CV')}
        </h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {t('studentCvBuilder.invite.body', 'Ta photo et tes 3 premières compétences techniques y sont affichées. Complète-les pour donner envie d’ouvrir ton profil.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {needsPhoto && (
          <button type="button" className={button} onClick={() => onOpenSection('identite')}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            {source === 'NONE' ? t('studentCvBuilder.invite.photo', 'Ajouter ma photo') : t('studentCvBuilder.invite.photo_show', 'Afficher ma photo')}
          </button>
        )}
        {missingSkills > 0 && (
          <button type="button" className={button} onClick={() => onOpenSection('competences')}>
            <Wrench className="h-4 w-4" aria-hidden="true" />
            {t('studentCvBuilder.invite.skills', 'Ajouter mes compétences')}
          </button>
        )}
      </div>
    </section>
  );
}
