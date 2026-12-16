import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMyCV, useUploadMyCV } from '../../../hooks/useCV';
import CycleStrip from './components/CycleStrip';
import { cvCycleStep } from './components/cvCycle';
import MyLinksCard from './components/MyLinksCard';
import { CV_CORRECTION_SUMMARY_KEY, fetchCvCorrectionSummary } from '../../../api-s/requests/CvCorrectionRequest';
import CVSheet from './components/CVSheet';
import CVDropzone from './components/CVDropzone';
import CVReplaceModal from './components/CVReplaceModal';
import { AlertCircle, RefreshCw, FileText, FileUp, Loader2, MessageSquareText, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { renderTitleWithGradient } from '../../../utils/titleUtils';

// Assistant chargé à la demande (formulaire, aperçu, vignettes) : le bundle principal reste sous la limite PWA.
const CVBuilderPage = lazy(() => import('../cv-builder/CVBuilderPage'));
const CorrectionCvPage = lazy(() => import('../correction-cv/CorrectionCvPage'));

const CV_BUILDER_PATH = '/student/cv/assistant';
const CV_UPLOAD_PATH = '/student/cv/depot';
const CV_CORRECTIONS_PATH = '/student/cv/corrections';

/**
 * Onglet affiché : « Créer avec un modèle ITIC » par défaut, même si l'étudiant a déjà déposé un fichier (demande
 * ITIC du 13/11/2026) ; « Déposer un fichier » est à un clic, et /student/cv/depot l'ouvre directement.
 */
type CvPageMode = 'auto' | 'builder' | 'upload' | 'corrections';

export default function StudentCVPage({ mode = 'auto' }: { mode?: CvPageMode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // cv : null = pas encore de CV (404 côté API), ce n'est ni une erreur ni un chargement.
  // isPending : vrai seulement au tout premier chargement ; un rechargement en arrière-plan ne démonte jamais la page.
  const { data: cvData, isPending: cvLoading, isError, refetch } = useMyCV();
  const cv = cvData ?? null;
  // Lot 15.9 : les retours du conseiller sont dans l'onglet « Correction CV » ; ici, seulement leur nombre.
  const { data: corrections } = useQuery({
    queryKey: CV_CORRECTION_SUMMARY_KEY, queryFn: fetchCvCorrectionSummary, enabled: !!cv, staleTime: 30_000, retry: false,
  });
  const uploadMutation = useUploadMyCV();

  const [isReplaceOpen, setIsReplaceOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isReplaceModalOpen, setIsReplaceModalOpen] = useState(false);

  const handleUpload = async (file: File) => {
    try {
      await uploadMutation.mutateAsync(file);
      toast.success(t('studentCv.toast.sent', 'CV envoyé au conseiller.'));
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || t('studentCv.toast.errorSend', "Une erreur est survenue lors de l'envoi.");
      toast.error(errMsg);
    }
  };

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setIsReplaceModalOpen(true);
  };

  const handleConfirmReplace = async () => {
    if (!selectedFile) return;
    setIsReplaceModalOpen(false);
    try {
      await uploadMutation.mutateAsync(selectedFile);
      toast.success(t('studentCv.toast.replaced', 'CV remplacé — statut réinitialisé.'));
      setIsReplaceOpen(false);
      setSelectedFile(null);
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || t('studentCv.toast.errorReplace', "Une erreur est survenue lors du remplacement.");
      toast.error(errMsg);
    }
  };

  // Lot 15.9 : la frise suit le vrai statut (« À corriger » en orange).
  const cycle = cvCycleStep(cv);

  // État de chargement
  if (cvLoading) {
    return (
      <div className="flex flex-col gap-8 animate-fadeIn">
        {/* Titre skeleton */}
        <div className="flex flex-col gap-1">
          <div className="h-8 w-56 rounded-xl bg-slate-200 dark:bg-slate-700 animate-pulse" />
          <div className="h-4 w-80 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse mt-1" />
        </div>
        {/* CycleStrip skeleton */}
        <div className="h-14 w-full rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        {/* Grille skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            <div className="h-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          </div>
          <div className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  // Vraie erreur (réseau, 5xx…) sans aucune donnée : l'absence de CV n'en est pas une.
  if (isError && cvData === undefined) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4">
        <div className="h-12 w-12 rounded-full bg-red-100 dark:bg-red-950/40 flex items-center justify-center text-red-600 dark:text-red-400">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div className="text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t('studentCv.error.title', 'Impossible de charger votre CV')}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {t('studentCv.error.desc', 'Une erreur réseau est survenue. Veuillez réessayer.')}
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t('studentCv.error.retry', 'Réessayer')}
        </button>
      </div>
    );
  }

  const activeTab: 'builder' | 'upload' | 'corrections' = mode === 'upload' || mode === 'corrections' ? mode : 'builder';
  const unread = corrections?.unread ?? 0;
  const tabClass = (active: boolean) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3f74ff] ${active
      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm ring-1 ring-slate-200 dark:ring-slate-700'
      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`;

  return (
    <div className="flex flex-col gap-6 animate-fadeIn motion-reduce:animate-none">
      {/* Titre */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <FileText className="h-7 w-7 text-[#E2762F] shrink-0" />
          {renderTitleWithGradient(t('studentCv.title', 'Mon CV Professionnel'), 'itic-gradient-blue')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#9aa0a6] mt-1">
          {t('studentCv.subtitle', 'Gérez votre CV et suivez sa validation par votre conseiller.')}
        </p>
      </div>

      {/* Progression du Cycle Strip */}
      <CycleStrip currentStep={cycle.step} toCorrect={cycle.toCorrect} statusName={cv?.statut?.nom} />

      {/* Deux façons d'avoir un CV : le créer avec un modèle ITIC, ou déposer un fichier. */}
      <nav className="self-start flex flex-wrap gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        aria-label={t('studentCv.tabs.label', 'Comment veux-tu préparer ton CV ?')}>
        <button type="button" className={tabClass(activeTab === 'builder')} aria-current={activeTab === 'builder' ? 'page' : undefined}
          onClick={() => navigate(CV_BUILDER_PATH)}>
          <PenLine className="h-4 w-4" />
          {t('studentCv.tabs.builder', 'Créer avec un modèle ITIC')}
          <span className="px-1.5 py-0.5 rounded-md bg-[#3f74ff]/15 text-[#3f74ff] dark:text-[#8fb0ff] text-[10px] font-bold uppercase tracking-wide">
            {t('studentCv.tabs.new', 'Nouveau')}
          </span>
        </button>
        <button type="button" className={tabClass(activeTab === 'upload')} aria-current={activeTab === 'upload' ? 'page' : undefined}
          onClick={() => navigate(CV_UPLOAD_PATH)}>
          <FileUp className="h-4 w-4" />
          {t('studentCv.tabs.upload_v2', 'Déposer un CV / Portfolio / GitHub')}
        </button>
        {/* Lot 15.9 (réponse de Jules du 16/12) : « Correction CV » à côté du dépôt, avec une pastille dès 1 message. */}
        <button type="button" className={tabClass(activeTab === 'corrections')} aria-current={activeTab === 'corrections' ? 'page' : undefined}
          onClick={() => navigate(CV_CORRECTIONS_PATH)} data-testid="tab-corrections">
          <MessageSquareText className="h-4 w-4" />
          {t('studentCv.tabs.corrections', 'Correction CV')}
          {unread > 0 && (
            <span className="min-w-[1.25rem] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold leading-5 text-center" data-testid="tab-corrections-badge"
              aria-label={t('studentCv.tabs.unread', { count: unread, defaultValue: '{{count}} non lu(s)' })}>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </nav>

      {activeTab === 'corrections' ? (
        <Suspense fallback={
          <div className="flex items-center justify-center py-24 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" />
          </div>
        }>
          <CorrectionCvPage embedded />
        </Suspense>
      ) : activeTab === 'builder' ? (
        <Suspense fallback={
          <div className="flex items-center justify-center py-24 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" />
          </div>
        }>
          <CVBuilderPage />
        </Suspense>
      ) : !cv ? (
        /* Aucun CV encore déposé : la zone de dépôt habituelle, et « Mes liens » à côté (lot 15.9). */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <div className="lg:col-span-3 flex flex-col gap-4">
            <CVDropzone onFileSelect={handleUpload} isUploading={uploadMutation.isPending} />
          </div>
          <div className="lg:col-span-2">
            <MyLinksCard />
          </div>
        </div>
      ) : (
        /* État B : CV téléversé, mise en page sur 2 colonnes */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* Colonne de gauche - informations du CV & remplacement */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            <CVSheet
              cv={cv}
              onReplaceToggle={() => setIsReplaceOpen(!isReplaceOpen)}
              isReplaceOpen={isReplaceOpen}
              isUploading={uploadMutation.isPending}
              onEditInBuilder={() => navigate(CV_BUILDER_PATH)}
              corrections={corrections?.total ?? 0}
            />

            {isReplaceOpen && (
              <CVDropzone
                onFileSelect={handleFileSelect}
                isUploading={uploadMutation.isPending}
                warningText={t('studentCv.replaceModal.warning_v2', "Ton CV actuel sera remplacé et repassera en relecture ; les XP de validation seront de nouveau à gagner. Les retours de ton conseiller restent dans « Correction CV ».")}
              />
            )}
          </div>

          {/* Colonne de droite (lot 15.9) : « Mes liens ». Les retours du conseiller sont dans « Correction CV ». */}
          <div className="lg:col-span-2">
            <MyLinksCard />
          </div>
        </div>
      )}

      {/* Modale de confirmation de remplacement */}
      <CVReplaceModal
        isOpen={isReplaceModalOpen}
        fileName={selectedFile?.name || ''}
        isUploading={uploadMutation.isPending}
        onConfirm={handleConfirmReplace}
        onClose={() => {
          setIsReplaceModalOpen(false);
          setSelectedFile(null);
        }}
      />
    </div>
  );
}
