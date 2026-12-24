import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './i18n'
import i18n from './i18n'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { toast } from 'sonner'
import { queryClient } from './queryClient'
import { startVersionWatcher } from './pwa/versionWatcher'

// Identifiant du build (commit), aussi publié dans /version.json : sert à repérer qu'une autre version est en ligne.
document.documentElement.dataset.build = __APP_BUILD_ID__;

// Lot 15.6 (étape 6) : préchauffage de l'Espace entreprise. Sans lui, la vitrine se charge en cascade
// (garde → coquille → page → photo, un aller-retour chacun) ; ici tout part en parallèle dès le démarrage,
// et la photo du héros (élément LCP de l'accueil) est préchargée avant même le rendu React.
if (window.location.pathname.startsWith('/entreprise')) {
  void import('./pages/public/entreprise/CompanySpaceGate');
  void import('./pages/public/entreprise/CompanyLayout');
  import('./hooks/usePublicConfig').then(async ({ PUBLIC_CONFIG_KEY }) => {
    const { fetchPublicConfig } = await import('./api-s/requests/PublicConfigRequest');
    void queryClient.prefetchQuery({ queryKey: PUBLIC_CONFIG_KEY, queryFn: fetchPublicConfig, staleTime: Infinity });
  });
  if (/^\/entreprise\/?$/.test(window.location.pathname)) {
    void import('./pages/public/entreprise/CompanyHomePage');
    import('./api-s/requests/CompanySpaceRequest').then(async ({ rememberCompanySpaceKey, fetchCompanyDirectory }) => {
      rememberCompanySpaceKey(new URLSearchParams(window.location.search).get('cle'));
      const { COMPANY_DIRECTORY_KEY } = await import('./pages/public/entreprise/useCompanyDirectory');
      void queryClient.prefetchQuery({ queryKey: COMPANY_DIRECTORY_KEY, queryFn: fetchCompanyDirectory, staleTime: 60_000 });
    });
    import('./components/company/photos').then(({ photo }) => {
      const lien = document.createElement('link');
      lien.rel = 'preload';
      lien.as = 'image';
      lien.type = 'image/avif'; // sans AVIF, le navigateur ignore le preload au lieu de telecharger pour rien
      lien.setAttribute('fetchpriority', 'high');
      lien.imageSrcset = photo('accueil-etudiants').avifSrcSet;
      lien.imageSizes = '(min-width: 1024px) 50vw, (min-width: 640px) 62vw, 100vw';
      document.head.appendChild(lien);
    });
  }
}
let swRegistration: ServiceWorkerRegistration | undefined;

// Auto-update du Service Worker en arrière-plan avec alerte Toast
registerSW({
  immediate: true,
  onNeedRefresh() {
    toast.info(i18n.t('pwa.update_available'));
  },
  // La recherche de mise à jour est pilotée par startVersionWatcher (ci-dessous) : toutes les 5 minutes, au retour sur
  // l'onglet et quand un morceau de l'application ne se charge plus, jamais pendant une saisie.
  onRegisteredSW(_swUrl, registration) {
    swRegistration = registration;
  },
});

// Rechargement automatique quand une autre version est en ligne (incident du 19/11 : un poste resté sur l'ancienne
// version en cache). Inactif en développement (pas de /version.json).
if (import.meta.env.PROD) {
  startVersionWatcher({ currentBuildId: __APP_BUILD_ID__, getRegistration: () => swRegistration });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)

// Dissolution fluide de l'écran d'accueil après chargement de React
requestAnimationFrame(() => {
  const splash = document.getElementById('pwa-splash');
  if (splash) {
    splash.classList.add('splash-fade-out');
    setTimeout(() => splash.remove(), 400);
  }
});
