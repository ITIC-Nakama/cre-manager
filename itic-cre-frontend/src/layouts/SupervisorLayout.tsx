import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { pageWidthFor, PAGE_WIDTH_CLASS } from './pageWidth';
import { useUserStore } from '../store/UserStore';
import { Role } from '../types/models/Auth';
import RequireAuthMiddleware from '../middleware/RequireAuthMiddleware';
import Sidebar from '../components/head/Sidebar';
import {
  LayoutDashboard, Users, Briefcase, Building2, FileCheck,
  BookOpenCheck, Trophy, UserCog, GraduationCap,
  ScrollText, User, Settings, Contact, MessagesSquare, Store, Map as MapIcon
} from 'lucide-react';
import { useNewCompanyRequestCount } from '../pages/advisor/espace-entreprise/useNewCompanyRequestCount';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useTranslation } from 'react-i18next';
import type { NavItem } from '../components/head/Sidebar';
import { useResetScrollOnNavigate } from '../hooks/useResetScrollOnNavigate';
import { useConversationUnreadCounts } from '../hooks/useConversations';
import { useCvPendingCount, useContractPendingCount } from '../hooks/useDashboard';

export default function SupervisorLayout() {
  const { t } = useTranslation();
  const { user } = useUserStore();
  const mainRef = useRef<HTMLElement>(null);
  // Largeur du contenu selon la page (lot 11) : pleine largeur pour les pages à tableau.
  const pageWidth = pageWidthFor(useLocation().pathname);
  useResetScrollOnNavigate(mainRef);
  // Messagerie : fils non lus de mes étudiants et des étudiants sans référent (une requête par minute).
  const { data: conversationCounts } = useConversationUnreadCounts();
  const { data: cvPendingCount } = useCvPendingCount();
  const { data: contractPendingCount } = useContractPendingCount();
  // Espace entreprise : masqué par défaut (lot 10) ; affiché, badge des demandes nouvelles et, pour un valideur,
  // des offres à valider (lot 15.3) ; une requête par minute.
  const { companySpaceEnabled } = usePublicConfig();
  const { data: companyBadges } = useNewCompanyRequestCount(companySpaceEnabled);
  const newCompanyRequests = companyBadges
    ? companyBadges.count + companyBadges.offersToValidate + (companyBadges.accessToApprove ?? 0) : undefined;

  const isAdmin = user?.role === Role.ADMIN;

  const commonItems: NavItem[] = [
    { label: t('dashboard.sidebar.accueil'),            icon: LayoutDashboard, to: '/supervisor/dashboard' },
    { label: t('dashboard.sidebar.etudiants'),          icon: Users,           to: '/supervisor/etudiants' },
    { label: t('dashboard.sidebar.maps', 'Cartes'), icon: MapIcon, to: '/supervisor/carte' },
    { label: t('dashboard.sidebar.candidatures_suivi'), icon: Briefcase,       to: '/supervisor/candidatures', badge: contractPendingCount },
    { label: t('dashboard.sidebar.offres'),             icon: Building2,       to: '/supervisor/offres' },
    { label: t('dashboard.sidebar.cv_validation'),      icon: FileCheck,       to: '/supervisor/cv', badge: cvPendingCount },
    { label: t('dashboard.sidebar.conversations', 'Conversations'), icon: MessagesSquare, to: '/supervisor/conversations', badge: conversationCounts?.badge },
    { label: t('dashboard.sidebar.alumni', 'Alumni'),   icon: Contact,         to: '/supervisor/alumni' },
    ...(companySpaceEnabled
      ? [{ label: t('dashboard.sidebar.company_space', 'Espace entreprise'), icon: Store, to: '/supervisor/espace-entreprise', badge: newCompanyRequests }]
      : []),
    { label: t('dashboard.sidebar.contenu'),            icon: BookOpenCheck,   to: '/supervisor/contenu' },
    { label: t('dashboard.sidebar.gamification'),       icon: Trophy,          to: '/supervisor/gamification' },
  ];

  const adminItems: NavItem[] = [
    { label: t('dashboard.sidebar.conseillers'),  icon: UserCog,       to: '/admin/conseillers' },
    { label: t('dashboard.sidebar.promotions'),   icon: GraduationCap, to: '/admin/promotions' },
    { label: t('dashboard.sidebar.audit'),        icon: ScrollText,    to: '/admin/audit' },
  ];

  const navItems: NavItem[] = [
    ...commonItems,
    ...(isAdmin ? adminItems : []),
    {
      label: isAdmin
        ? t('dashboard.sidebar.parametres', 'Paramètres')
        : t('dashboard.sidebar.profil', 'Profil'),
      icon: isAdmin ? Settings : User,
      to: '/supervisor/parametres',
    },
  ];

  return (
    <RequireAuthMiddleware allowedRoles={[Role.ADVISOR, Role.ADMIN]} redirectTo="/student/dashboard">
      <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-[#020203]">
        <Sidebar navItems={navItems} />
        <main ref={mainRef} className="flex-1 overflow-y-auto h-full pt-14 lg:pt-0">
          <div data-page-width={pageWidth} className={`${PAGE_WIDTH_CLASS[pageWidth]} mx-auto px-4 pt-3 pb-8 sm:px-6 sm:pb-6 lg:px-8 lg:pt-10 lg:pb-8`}>
            <Outlet />
          </div>
          {/* Place de la bannière « Installer l'application » : le bas de la page reste au-dessus d'elle. */}
          <div aria-hidden="true" style={{ height: 'var(--pwa-banner-space, 0px)' }} />
        </main>
      </div>
    </RequireAuthMiddleware>
  );
}
