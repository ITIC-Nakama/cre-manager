/**
 * Demande de Jules (08/12/2026) : le bandeau « Installer votre espace alternance » recouvrait le CV pendant la
 * consultation. Il ne s'affiche que dans l'espace étudiant, jamais dans l'Espace entreprise, le back-office, les pages
 * de connexion, ni sur une visionneuse de CV (fiche CV, dépôt et assistant de l'étudiant). Données fictives.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PwaBannerScope from './PwaBannerScope';
import { CookieConsentStorageKey, PwaBannerDismissedUntilStorageKey, PwaInstalledStorageKey } from '../../types/storage-keys';

const installButton = () => screen.queryByRole('button', { name: 'Installer' });

function at(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><PwaBannerScope /></MemoryRouter>);
}

beforeEach(() => {
  localStorage.setItem(CookieConsentStorageKey, 'true');
  localStorage.removeItem(PwaBannerDismissedUntilStorageKey);
  localStorage.removeItem(PwaInstalledStorageKey);
});

describe('Bandeau « Installer l’application » : espace étudiant seulement', () => {
  it.each([
    '/student/dashboard',
    '/student/offres',
    '/student/candidatures',
  ])('espace étudiant (%s) : affiché', async (path) => {
    at(path);
    await waitFor(() => expect(installButton()).not.toBeNull());
  });

  it.each([
    // Espace entreprise : l'entreprise consulte les CV, le bandeau ne la concerne pas.
    '/entreprise',
    '/entreprise/candidats',
    '/entreprise/candidats/bts-sio1a',
    // Back-office (aperçu de l'Espace entreprise, validation des CV) et administration.
    '/supervisor/espace-entreprise',
    '/supervisor/cv',
    '/admin/dashboard',
    // Pages communes à tous les profils.
    '/login',
    '/signup',
    // Visionneuses de CV de l'étudiant : fiche CV, dépôt, assistant (aperçu collé à l'écran).
    '/student/cv',
    '/student/cv/depot',
    '/student/cv/assistant',
  ])('%s : jamais affiché', async (path) => {
    at(path);
    // Laisse passer le premier rendu et les effets : le bandeau apparaît d'ordinaire tout de suite.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(installButton()).toBeNull();
    expect(document.querySelector('[data-pwa-banner]')).toBeNull();
  });
});
