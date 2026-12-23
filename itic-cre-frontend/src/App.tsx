import './App.css'
import { lazy, Suspense, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { BrowserRouter, Route, Routes, Navigate, useLocation } from 'react-router-dom'
import { legacyRoutes, STAFF_LEGACY_REDIRECTS, STUDENT_LEGACY_REDIRECTS } from './routes/legacyRedirects'
import { Outlet } from 'react-router-dom'
import OfflineBanner from './components/common/OfflineBanner'
import StudentLayout from './layouts/StudentLayout'
import SupervisorLayout from './layouts/SupervisorLayout'
import AuthLayout from './layouts/AuthLayout'
import RequireAuthMiddleware from './middleware/RequireAuthMiddleware'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'
import { useUserStore } from './store/UserStore'
import { Role } from './types/models/Auth'

import { Toaster } from 'sonner'
// Pages chargées à la demande : leurs dépendances lourdes (éditeur Tiptap/ProseMirror, assistant de CV) restent
// hors du bundle principal, qui doit tenir sous la limite de précache de la PWA (workbox, 2 Mo).
const ContenuPage = lazy(() => import('./pages/advisor/formation/ContenuPage'))
// Espace entreprise (public) et son back-office : chargés à la demande.
const CompanyLayout = lazy(() => import('./pages/public/entreprise/CompanyLayout'))
const CompanySpaceGate = lazy(() => import('./pages/public/entreprise/CompanySpaceGate'))
const CompanyHomePage = lazy(() => import('./pages/public/entreprise/CompanyHomePage'))
const CompanyDirectoryPage = lazy(() => import('./pages/public/entreprise/CompanyDirectoryPage'))
const CompanyProgramPage = lazy(() => import('./pages/public/entreprise/CompanyProgramPage'))
const CompanyAccessPage = lazy(() => import('./pages/public/entreprise/CompanyAccessPage'))
const CompanyWhyPage = lazy(() => import('./pages/public/entreprise/CompanyWhyPage'))
const CompanyForumPage = lazy(() => import('./pages/public/entreprise/CompanyForumPage'))
const CompanyThanksPage = lazy(() => import('./pages/public/entreprise/CompanyThanksPage'))
const CompanyDepositPage = lazy(() => import('./pages/public/entreprise/CompanyDepositPage'))
const CompanyLegalPage = lazy(() => import('./pages/public/entreprise/CompanyLegalPage'))
const CompanyOffersPage = lazy(() => import('./pages/public/entreprise/CompanyOffersPage'))
const CompanySpacePage = lazy(() => import('./pages/advisor/espace-entreprise/CompanySpacePage'))
const CartePage = lazy(() => import('./pages/advisor/carte/CartePage'))
const SkillTreePage = lazy(() => import('./pages/student/connaissances/SkillTreePage'))
// Lot 15.6 (etape 6) : toutes les pages connectées passent en chargement différé pour alléger le
// bundle d'entrée — un visiteur de l'Espace entreprise ne télécharge plus l'application interne.
const StudentDashboard = lazy(() => import('./pages/student/dashboard/StudentDashboard'))
const StudentCVPage = lazy(() => import('./pages/student/cv/StudentCVPage'))
const StudentOffresPage = lazy(() => import('./pages/student/offres/OffresPage'))
const CandidaturesListPage = lazy(() => import('./pages/student/candidatures/CandidaturesListPage'))
const CandidatureDetailPage = lazy(() => import('./pages/student/candidatures/CandidatureDetailPage'))
const CategoryArticlesPage = lazy(() => import('./pages/student/connaissances/CategoryArticlesPage'))
const ArticleReaderPage = lazy(() => import('./pages/student/connaissances/ArticleReaderPage'))
const QuizPage = lazy(() => import('./pages/student/connaissances/QuizPage'))
const ConseillersPage = lazy(() => import('./pages/student/conseillers/ConseillersPage'))
const StudentMessagesPage = lazy(() => import('./pages/student/messages/StudentMessagesPage'))
const AdvisorDashboard = lazy(() => import('./pages/advisor/dashboard/AdvisorDashboard'))
const EtudiantsPage = lazy(() => import('./pages/advisor/etudiants/EtudiantsPage'))
const CandidaturesPage = lazy(() => import('./pages/advisor/candidatures/CandidaturesPage'))
const SupervisorOffresPage = lazy(() => import('./pages/advisor/offres/OffresPage'))
const OffresCategoriesPage = lazy(() => import('./pages/advisor/offres/CategoriesPage'))
const ExternalSyncPage = lazy(() => import('./pages/advisor/offres/ExternalSyncPage'))
const ParametresPage = lazy(() => import('./pages/dashboard/parametres'))
const CVValidationPage = lazy(() => import('./pages/advisor/cv-validation/CVValidationPage'))
const GamificationPage = lazy(() => import('./pages/advisor/gamification/GamificationPage'))
const ConversationsPage = lazy(() => import('./pages/advisor/conversations/ConversationsPage'))
const AlumniPage = lazy(() => import('./pages/advisor/alumni/AlumniPage'))
const UnsubscribePage = lazy(() => import('./pages/public/UnsubscribePage'))
const AlumniFormPage = lazy(() => import('./pages/public/AlumniFormPage'))
const AdvisorPage = lazy(() => import('./pages/admin/AdvisorPage'))
const AuditLogsPage = lazy(() => import('./pages/admin/AuditLogsPage'))
const PromotionsPage = lazy(() => import('./pages/admin/PromotionsPage'))
const PromotionDetailPage = lazy(() => import('./pages/admin/PromotionDetailPage'))
const PrivacyPolicyPage = lazy(() => import('./pages/legal/PrivacyPolicyPage'))
const TermsPage = lazy(() => import('./pages/legal/TermsPage'))

/**
 * Notifications : sur l'Espace entreprise, elles glissent depuis le bas (style iOS), empilées et refermables ;
 * partout ailleurs, l'affichage historique en haut à droite reste inchangé.
 */
function AppToaster() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/entreprise')) {
    return (
      <Toaster position="bottom-center" gap={10} closeButton duration={5000}
        toastOptions={{ className: 'ee-toast' }} />
    )
  }
  return <Toaster richColors position="top-right" />
}

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="h-6 w-6 text-slate-400 animate-spin" /></div>}>
      {children}
    </Suspense>
  )
}
import ChangePasswordRequiredPage from './pages/auth/ChangePasswordRequiredPage'


import CookieBanner from './components/common/CookieBanner'
import PwaBannerScope from './components/common/PwaBannerScope'

// Redirection component based on role
function DashboardRedirect() {
  return (
    <RequireAuthMiddleware>
      <RoleBasedRedirect />
    </RequireAuthMiddleware>
  );
}

function RoleBasedRedirect() {
  const user = useUserStore((state) => state.user);

  if (user?.role === Role.STUDENT) {
    return <Navigate to="/student/dashboard" replace />;
  }

  if (user?.role === Role.ADVISOR || user?.role === Role.ADMIN) {
    return <Navigate to="/supervisor/dashboard" replace />;
  }

  return <Navigate to="/login" replace />;
}

function App() {
  return ( 
    <BrowserRouter>
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/home" element={<Navigate to="/login" replace />} />

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<RegisterPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>

        {/* Public Legal Pages */}
        <Route path="/privacy" element={<LazyPage><PrivacyPolicyPage /></LazyPage>} />
        <Route path="/terms" element={<LazyPage><TermsPage /></LazyPage>} />

        {/* Public alumni contact form — hors AuthLayout : reste accessible même connecté */}
        <Route path="/alumni" element={<LazyPage><AlumniFormPage /></LazyPage>} />
        {/* Lien « Ne plus recevoir ces e-mails » des e-mails d'offres (sans connexion) */}
        <Route path="/email/desinscription" element={<LazyPage><UnsubscribePage /></LazyPage>} />
        {/* Espace entreprise : annuaire public des CV (sans connexion, jamais indexé). Masqué (lot 10) : « Page non disponible ». */}
        <Route element={<LazyPage><CompanySpaceGate><CompanyLayout /></CompanySpaceGate></LazyPage>}>
          <Route path="/entreprise" element={<CompanyHomePage />} />
          <Route path="/entreprise/candidats" element={<CompanyDirectoryPage />} />
          <Route path="/entreprise/candidats/:slug" element={<CompanyProgramPage />} />
          <Route path="/entreprise/pourquoi-itic" element={<CompanyWhyPage />} />
          {/* Lot 15.7 : page du Forum alternance (présentation + inscription). */}
          <Route path="/entreprise/forum-alternance" element={<CompanyForumPage />} />
          {/* Lot 15.7 : anciennes pages supprimées — les liens déjà envoyés retombent sur l'accueil, jamais en 404. */}
          <Route path="/entreprise/comment-ca-marche" element={<Navigate to="/entreprise" replace />} />
          <Route path="/entreprise/questions-frequentes" element={<Navigate to="/entreprise" replace />} />
          {/* Lot 15.5 : confirmation après l'envoi de la demande d'accès. */}
          <Route path="/entreprise/mentions" element={<CompanyLegalPage />} />
          <Route path="/entreprise/merci" element={<CompanyThanksPage />} />
          {/* Lot 15.6 : dépôt d'offre direct (avec un accès valable, sinon via la demande d'accès). */}
          <Route path="/entreprise/deposer-une-offre" element={<CompanyDepositPage />} />
          {/* Lot 15.6 (étape 3) : suivi des offres de l'entreprise (accès valable requis). */}
          <Route path="/entreprise/mes-offres" element={<CompanyOffersPage />} />
          {/* Lot 15.2 : lien d'accès reçu par e-mail (lien magique). */}
          <Route path="/entreprise/acces" element={<CompanyAccessPage />} />
        </Route>

        {/* Root dashboard redirection */}
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/change-password-required" element={<ChangePasswordRequiredPage />} />

        {/* Student Routes */}
        <Route element={<StudentLayout />}>
          <Route path="/student/dashboard"     element={<LazyPage><StudentDashboard /></LazyPage>} />
          <Route path="/student/candidatures"  element={<LazyPage><CandidaturesListPage /></LazyPage>} />
          <Route path="/student/candidatures/:id" element={<LazyPage><CandidatureDetailPage /></LazyPage>} />
          <Route path="/student/offres"        element={<LazyPage><StudentOffresPage /></LazyPage>} />
          <Route path="/student/conseillers"   element={<LazyPage><ConseillersPage /></LazyPage>} />
          <Route path="/student/messages"      element={<LazyPage><StudentMessagesPage /></LazyPage>} />
          {legacyRoutes(STUDENT_LEGACY_REDIRECTS)}
          <Route path="/student/connaissances"                        element={<LazyPage><SkillTreePage /></LazyPage>} />
          <Route path="/student/connaissances/:categoryId"            element={<LazyPage><CategoryArticlesPage /></LazyPage>} />
          <Route path="/student/connaissances/:categoryId/:articleId" element={<LazyPage><ArticleReaderPage /></LazyPage>} />
          <Route path="/student/connaissances/:categoryId/:articleId/quiz" element={<LazyPage><QuizPage /></LazyPage>} />
          <Route path="/student/cv"            element={<LazyPage><StudentCVPage /></LazyPage>} />
          <Route path="/student/cv/assistant"  element={<LazyPage><StudentCVPage mode="builder" /></LazyPage>} />
          <Route path="/student/cv/depot"      element={<LazyPage><StudentCVPage mode="upload" /></LazyPage>} />
          {/* Lot 15.9 (réponse de Jules du 16/12) : « Correction CV » est un onglet de Mon CV, à côté du dépôt. */}
          <Route path="/student/cv/corrections" element={<LazyPage><StudentCVPage mode="corrections" /></LazyPage>} />
          <Route path="/student/correction-cv" element={<Navigate to="/student/cv/corrections" replace />} />
          <Route path="/student/parametres"    element={<LazyPage><ParametresPage /></LazyPage>} />
        </Route>

        {/* Advisor / Admin Routes */}
        <Route element={<SupervisorLayout />}>
          <Route path="/supervisor/dashboard"     element={<LazyPage><AdvisorDashboard /></LazyPage>} />
          <Route path="/supervisor/etudiants"     element={<LazyPage><EtudiantsPage /></LazyPage>} />
          <Route path="/supervisor/etudiants/:studentId" element={<LazyPage><EtudiantsPage /></LazyPage>} />
          <Route path="/supervisor/candidatures"  element={<LazyPage><CandidaturesPage /></LazyPage>} />
          <Route path="/supervisor/offres"        element={<LazyPage><SupervisorOffresPage /></LazyPage>} />
          <Route path="/supervisor/offres/categories" element={<LazyPage><OffresCategoriesPage /></LazyPage>} />
          <Route path="/supervisor/cv"            element={<LazyPage><CVValidationPage /></LazyPage>} />
          <Route path="/supervisor/contenu"       element={<LazyPage><ContenuPage /></LazyPage>} />
          <Route path="/supervisor/gamification"  element={<LazyPage><GamificationPage /></LazyPage>} />
          {/* Lot 10 : les « Demandes d'aide » sont remplacées par la messagerie ; les anciens liens y mènent. */}
          {legacyRoutes(STAFF_LEGACY_REDIRECTS)}
          <Route path="/supervisor/conversations" element={<LazyPage><ConversationsPage /></LazyPage>} />
          <Route path="/supervisor/conversations/:studentId" element={<LazyPage><ConversationsPage /></LazyPage>} />
          <Route path="/supervisor/alumni"        element={<LazyPage><AlumniPage /></LazyPage>} />
          <Route path="/supervisor/espace-entreprise" element={<LazyPage><CompanySpacePage /></LazyPage>} />
          <Route path="/supervisor/carte" element={<LazyPage><CartePage /></LazyPage>} />
          <Route path="/supervisor/parametres"    element={<LazyPage><ParametresPage /></LazyPage>} />

          {/* Admin-only — advisors are redirected to their dashboard */}
          <Route element={<RequireAuthMiddleware allowedRoles={[Role.ADMIN]} redirectTo="/supervisor/dashboard"><Outlet /></RequireAuthMiddleware>}>
            <Route path="/admin/conseillers" element={<LazyPage><AdvisorPage /></LazyPage>} />
            <Route path="/admin/promotions"  element={<LazyPage><PromotionsPage /></LazyPage>} />
            <Route path="/admin/promotions/:id" element={<LazyPage><PromotionDetailPage /></LazyPage>} />
            <Route path="/admin/audit"       element={<LazyPage><AuditLogsPage /></LazyPage>} />
            <Route path="/supervisor/offres/synchronisation-externe" element={<LazyPage><ExternalSyncPage /></LazyPage>} />
          </Route>

        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      
      <AppToaster />
      <CookieBanner />
      <PwaBannerScope />
    </BrowserRouter>
  )
}

export default App
