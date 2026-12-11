import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText } from 'lucide-react';
import type { ConversationMessage } from '../../types/models/Conversation';
import { CV_FORM_SECTION_LABELS, cvSectionAnchor, isCvFormSectionKey } from '../../types/models/CVBuilder';
import { useMyCV } from '../../hooks/useCV';

/** Assistant de CV de l'étudiant : un lien …#cv-section-<clé> y ouvre la section visée. */
const CV_BUILDER_PATH = '/student/cv/assistant';
/** CV déposé en PDF : onglet « Déposer un fichier » (/student/cv ouvre l'assistant par défaut). */
const CV_UPLOAD_PATH = '/student/cv/depot';
const CV_PAGE_PATH = '/student/cv';

const LINK_CLASS = 'self-start inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded';

interface Props {
  message: ConversationMessage;
  /** L'étudiant (tutoiement, lien vers son CV) ou l'équipe (nom de la section, sans lien). */
  audience: 'staff' | 'student';
}

/**
 * Contenu d'un message « Retour sur ton CV » : l'étiquette (avec la section visée s'il y en a une), le texte, et pour
 * l'étudiant un lien vers la section dans l'assistant de CV, ou vers son CV entier (CV déposé en PDF, pas de section).
 * Retour supprimé : l'étiquette et « Retour supprimé par le conseiller » (ou « … par l'équipe ITIC »), sans lien.
 */
export default function CvFeedbackContent({ message, audience }: Props) {
  const { t } = useTranslation();
  if (message.deletion) {
    return (
      <>
        <FeedbackTag label={audience === 'student'
          ? t('conversation.cv_feedback.tag_student', 'Retour sur ton CV')
          : t('conversation.cv_feedback.tag_staff', 'Retour sur le CV')} />
        <p data-testid="cv-feedback-deleted" className="italic text-slate-500 dark:text-slate-400">
          {message.deletion === 'TEAM'
            ? t('conversation.cv_feedback.deleted_by_team', 'Retour supprimé par l’équipe ITIC')
            : t('conversation.cv_feedback.deleted_by_author', 'Retour supprimé par le conseiller')}
        </p>
      </>
    );
  }
  return <FeedbackBody message={message} audience={audience} />;
}

function FeedbackTag({ label }: { label: string }) {
  return (
    <span data-testid="cv-feedback-tag"
      className="self-start inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-100">
      <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}

function FeedbackBody({ message, audience }: Props) {
  const { t } = useTranslation();
  const section = isCvFormSectionKey(message.cvSection) ? message.cvSection : null;
  const sectionLabel = section ? t(`studentCvBuilder.sections.${section}.title`, CV_FORM_SECTION_LABELS[section]) : null;
  const tag = audience === 'student'
    ? t('conversation.cv_feedback.tag_student', 'Retour sur ton CV')
    : t('conversation.cv_feedback.tag_staff', 'Retour sur le CV');

  return (
    <>
      <FeedbackTag label={sectionLabel ? `${tag} · ${sectionLabel}` : tag} />
      <p className="whitespace-pre-wrap">{message.body}</p>
      {audience === 'student' && (section ? (
        <Link to={`${CV_BUILDER_PATH}#${cvSectionAnchor(section)}`} className={LINK_CLASS}>
          {t('conversation.cv_feedback.see_section', 'Voir la section')}
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      ) : <MyCvLink />)}
    </>
  );
}

/**
 * « Voir mon CV » (retour sans section : anciens retours repris, CV déposé en PDF) : vers le CV actuel de l'étudiant,
 * le fichier déposé ou l'assistant ; inconnu (pas de CV, chargement) : la page CV.
 */
function MyCvLink() {
  const { t } = useTranslation();
  const { data: cv } = useMyCV();
  const to = cv?.source === 'UPLOAD' ? CV_UPLOAD_PATH : cv?.source === 'BUILDER' ? CV_BUILDER_PATH : CV_PAGE_PATH;
  return (
    <Link to={to} className={LINK_CLASS}>
      {t('conversation.cv_feedback.see_cv', 'Voir mon CV')}
      <ArrowRight className="h-3 w-3" aria-hidden="true" />
    </Link>
  );
}
