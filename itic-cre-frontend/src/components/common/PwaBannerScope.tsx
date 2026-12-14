import { useLocation } from 'react-router-dom';
import PwaInstallBanner from './PwaInstallBanner';

/**
 * Demande de Jules (08/12/2026) : « Installer votre espace alternance » ne concerne que les étudiants. Le bandeau ne
 * s'affiche donc que dans l'espace étudiant : jamais dans l'Espace entreprise, le back-office ou les pages de
 * connexion, ni sur une visionneuse de CV (/student/cv : fiche CV, dépôt et assistant, dont l'aperçu reste collé à
 * l'écran et serait recouvert). Ailleurs dans l'espace étudiant, il réserve sa hauteur en bas de page
 * (StudentLayout) et s'efface devant toute fenêtre ouverte.
 */
function pwaBannerAllowed(pathname: string): boolean {
  const path = pathname.toLowerCase();
  const inStudentSpace = path === '/student' || path.startsWith('/student/');
  const onCvViewer = path === '/student/cv' || path.startsWith('/student/cv/');
  return inStudentSpace && !onCvViewer;
}

export default function PwaBannerScope() {
  const { pathname } = useLocation();
  // Toujours monté : l'événement d'installation du navigateur, reçu sur une autre page, sert sur le tableau de bord.
  return <PwaInstallBanner allowed={pwaBannerAllowed(pathname)} />;
}
