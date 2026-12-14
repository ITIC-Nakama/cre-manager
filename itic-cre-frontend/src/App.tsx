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
import StudentDashboard from './pages/student/dashboard/StudentDashboard'
import StudentCVPage from './pages/student/cv/StudentCVPage'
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
const CompanyHowPage = lazy(() => import('./pages/public/entreprise/CompanyHowPage'))
const CompanyWhyPage = lazy(() => import('./pages/public/entreprise/CompanyWhyPage'))
const CompanyFaqPage = lazy(() => import('./pages/public/entreprise/CompanyFaqPage'))
const CompanyThanksPage = lazy(() => import('./pages/public/entreprise/CompanyThanksPage'))
const CompanyDepositPage = lazy(() => import('./pages/public/entreprise/CompanyDepositPage'))
const CompanyOffersPage = lazy(() => import('./pages/public/entreprise/CompanyOffersPage'))
const CompanySpacePage = lazy(() => import('./pages/advisor/espace-entreprise/CompanySpacePage'))
const CartePage = lazy(() => import('./pages/advisor/carte/CartePage'))
const SkillTreePage = lazy(() => import('./pages/student/connaissances/SkillTreePage'))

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

/** « Installer l'application » ne concerne pas les entreprises de l'Espace entreprise. */
function PwaBannerOutsideCompanySpace() {
  const { pathname } = useLocation()
  return pathname.startsWith('/entreprise') ? null : <PwaInstallBanner />
}

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="h-6 w-6 text-slate-400 animate-spin" /></div>}>
      {children}
    </Suspense>
  )
}
import StudentOffresPage from './pages/student/offres/OffresPage'
import CandidaturesListPage from './pages/student/candidatures/CandidaturesListPage'
import CandidatureDetailPage from './pages/student/candidatures/CandidatureDetailPage'
import CategoryArticlesPage from './pages/student/connaissances/CategoryArticlesPage'
import ArticleReaderPage from './pages/student/connaissances/ArticleReaderPage'
import QuizPage from './pages/student/connaissances/QuizPage'
import ConseillersPage from './pages/student/conseillers/ConseillersPage'
import StudentMessagesPage from './pages/student/messages/StudentMessagesPage'
import AdvisorDashboard from './pages/advisor/dashboard/AdvisorDashboard'
import EtudiantsPage from './pages/advisor/etudiants/EtudiantsPage'
import CandidaturesPage from './pages/advisor/candidatures/CandidaturesPage'
import SupervisorOffresPage from './pages/advisor/offres/OffresPage'
import OffresCategoriesPage from './pages/advisor/offres/CategoriesPage'
import ExternalSyncPage from './pages/advisor/offres/ExternalSyncPage'
import ParametresPage from './pages/dashboard/parametres'
import CVValidationPage from './pages/advisor/cv-validation/CVValidationPage'
import GamificationPage from './pages/advisor/gamification/GamificationPage'
import ConversationsPage from './pages/advisor/conversations/ConversationsPage'
import AlumniPage from './pages/advisor/alumni/AlumniPage'
import UnsubscribePage from './pages/public/UnsubscribePage'
import AlumniFormPage from './pages/public/AlumniFormPage'
import AdvisorPage from './pages/admin/AdvisorPage'
import AuditLogsPage from './pages/admin/AuditLogsPage'
import PromotionsPage from './pages/admin/PromotionsPage'
import PromotionDetailPage from './pages/admin/PromotionDetailPage'
import ChangePasswordRequiredPage from './pages/auth/ChangePasswordRequiredPage'


import PrivacyPolicyPage from './pages/legal/PrivacyPolicyPage'
import TermsPage from './pages/legal/TermsPage'
import CookieBanner from './components/common/CookieBanner'
import PwaInstallBanner from './components/common/PwaInstallBanner'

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
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        {/* Public alumni contact form — hors AuthLayout : reste accessible même connecté */}
        <Route path="/alumni" element={<AlumniFormPage />} />
        {/* Lien « Ne plus recevoir ces e-mails » des e-mails d'offres (sans connexion) */}
        <Route path="/email/desinscription" element={<UnsubscribePage />} />
        {/* Espace entreprise : annuaire public des CV (sans connexion, jamais indexé). Masqué (lot 10) : « Page non disponible ». */}
        <Route element={<LazyPage><CompanySpaceGate><CompanyLayout /></CompanySpaceGate></LazyPage>}>
          <Route path="/entreprise" element={<CompanyHomePage />} />
          <Route path="/entreprise/candidats" element={<CompanyDirectoryPage />} />
          <Route path="/entreprise/candidats/:slug" element={<CompanyProgramPage />} />
          <Route path="/entreprise/comment-ca-marche" element={<CompanyHowPage />} />
          <Route path="/entreprise/pourquoi-itic" element={<CompanyWhyPage />} />
          <Route path="/entreprise/questions-frequentes" element={<CompanyFaqPage />} />
          {/* Lot 15.5 : confirmation après l'envoi de la demande d'accès. */}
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
          <Route path="/student/dashboard"     element={<StudentDashboard />} />
          <Route path="/student/candidatures"  element={<CandidaturesListPage />} />
          <Route path="/student/candidatures/:id" element={<CandidatureDetailPage />} />
          <Route path="/student/offres"        element={<StudentOffresPage />} />
          <Route path="/student/conseillers"   element={<ConseillersPage />} />
          <Route path="/student/messages"      element={<StudentMessagesPage />} />
          {legacyRoutes(STUDENT_LEGACY_REDIRECTS)}
          <Route path="/student/connaissances"                        element={<LazyPage><SkillTreePage /></LazyPage>} />
          <Route path="/student/connaissances/:categoryId"            element={<CategoryArticlesPage />} />
          <Route path="/student/connaissances/:categoryId/:articleId" element={<ArticleReaderPage />} />
          <Route path="/student/connaissances/:categoryId/:articleId/quiz" element={<QuizPage />} />
          <Route path="/student/cv"            element={<StudentCVPage />} />
          <Route path="/student/cv/assistant"  element={<StudentCVPage mode="builder" />} />
          <Route path="/student/cv/depot"      element={<StudentCVPage mode="upload" />} />
          <Route path="/student/parametres"    element={<ParametresPage />} />
        </Route>

        {/* Advisor / Admin Routes */}
        <Route element={<SupervisorLayout />}>
          <Route path="/supervisor/dashboard"     element={<AdvisorDashboard />} />
          <Route path="/supervisor/etudiants"     element={<EtudiantsPage />} />
          <Route path="/supervisor/etudiants/:studentId" element={<EtudiantsPage />} />
          <Route path="/supervisor/candidatures"  element={<CandidaturesPage />} />
          <Route path="/supervisor/offres"        element={<SupervisorOffresPage />} />
          <Route path="/supervisor/offres/categories" element={<OffresCategoriesPage />} />
          <Route path="/supervisor/cv"            element={<CVValidationPage />} />
          <Route path="/supervisor/contenu"       element={<LazyPage><ContenuPage /></LazyPage>} />
          <Route path="/supervisor/gamification"  element={<GamificationPage />} />
          {/* Lot 10 : les « Demandes d'aide » sont remplacées par la messagerie ; les anciens liens y mènent. */}
          {legacyRoutes(STAFF_LEGACY_REDIRECTS)}
          <Route path="/supervisor/conversations" element={<ConversationsPage />} />
          <Route path="/supervisor/conversations/:studentId" element={<ConversationsPage />} />
          <Route path="/supervisor/alumni"        element={<AlumniPage />} />
          <Route path="/supervisor/espace-entreprise" element={<LazyPage><CompanySpacePage /></LazyPage>} />
          <Route path="/supervisor/carte" element={<LazyPage><CartePage /></LazyPage>} />
          <Route path="/supervisor/parametres"    element={<ParametresPage />} />

          {/* Admin-only — advisors are redirected to their dashboard */}
          <Route element={<RequireAuthMiddleware allowedRoles={[Role.ADMIN]} redirectTo="/supervisor/dashboard"><Outlet /></RequireAuthMiddleware>}>
            <Route path="/admin/conseillers" element={<AdvisorPage />} />
            <Route path="/admin/promotions"  element={<PromotionsPage />} />
            <Route path="/admin/promotions/:id" element={<PromotionDetailPage />} />
            <Route path="/admin/audit"       element={<AuditLogsPage />} />
            <Route path="/supervisor/offres/synchronisation-externe" element={<ExternalSyncPage />} />
          </Route>

        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      
      <AppToaster />
      <CookieBanner />
      <PwaBannerOutsideCompanySpace />
    </BrowserRouter>
  )
}

export default App
