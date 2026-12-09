import { ArrowRight, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

/**
 * Rappel de la page « Mon CV » : les retours du conseiller sur le CV arrivent dans la messagerie (message « Retour sur
 * ton CV », avec un lien vers la section concernée), ils ne sont plus affichés ici.
 */
export default function CVFeedbackReminder() {
  const { t } = useTranslation();
  return (
    <div role="note" data-testid="cv-feedback-reminder"
      className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <MessageSquare className="h-5 w-5 mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {t('studentCv.feedbackReminder.title', 'Les retours de ton conseiller sont dans ta messagerie')}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {t('studentCv.feedbackReminder.desc', 'Chacun arrive avec l’étiquette « Retour sur ton CV » et un lien vers la partie du CV concernée.')}
          </p>
        </div>
      </div>
      <Link to="/student/messages"
        className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900">
        {t('studentCv.feedbackReminder.link', 'Ouvrir ma messagerie')}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
