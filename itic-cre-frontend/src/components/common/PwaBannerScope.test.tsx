/**
 * Demande de Jules (08/12/2026) : le bandeau « Installer votre espace alternance » recouvrait le CV pendant la
 * consultation. Il ne s'affiche que dans l'espace étudiant, jamais dans l'Espace entreprise, le back-office, les pages
 * de connexion, ni sur une visionneuse de CV (fiche CV, dépôt et assistant de l'étudiant). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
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
    '/student/messages',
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
    '/admin/conseillers',
    // Pages communes à tous les profils.
    '/login',
    '/signup',
    // Visionneuses de CV de l'étudiant : fiche CV, dépôt, assistant (aperçu collé à l'écran).
    '/student/cv',
    '/student/cv/depot',
    '/student/cv/assistant',
    '/student/cv/',
    '/Student/CV',
  ])('%s : jamais affiché', async (path) => {
    at(path);
    // Laisse passer le premier rendu et les effets : le bandeau apparaît d'ordinaire tout de suite.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(installButton()).toBeNull();
    expect(document.querySelector('[data-pwa-banner]')).toBeNull();
  });
});

describe('Installation native conservée d’une page à l’autre', () => {
  // Relecture : Chrome et Edge n'envoient « beforeinstallprompt » qu'une fois par chargement, souvent sur /login.
  // Le bandeau doit le garder jusqu'à l'espace étudiant, même après un passage par une page CV.
  it('événement reçu sur /login, bouton « Installer » du tableau de bord : fenêtre native du navigateur', async () => {
    let navigate: NavigateFunction = () => {};
    function Nav() { navigate = useNavigate(); return null; }
    render(<MemoryRouter initialEntries={['/login']}><Nav /><PwaBannerScope /></MemoryRouter>);

    const prompt = vi.fn(() => Promise.resolve());
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt, userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    act(() => { window.dispatchEvent(event); });
    expect(installButton()).toBeNull();

    act(() => { navigate('/student/cv/assistant'); });
    expect(installButton()).toBeNull();
    act(() => { navigate('/student/dashboard'); });
    await waitFor(() => expect(installButton()).not.toBeNull());
    fireEvent.click(installButton()!);
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Installer sur Ordinateur|Installer sur Android/)).toBeNull();
  });
});
