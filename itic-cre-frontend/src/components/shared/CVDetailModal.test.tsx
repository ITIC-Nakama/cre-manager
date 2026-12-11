/**
 * Fiche d'un CV (équipe) : le retour sur le CV part dans la messagerie de l'étudiant (« Retour sur ton CV »), avec la
 * section choisie pour un CV de l'assistant ; plus de liste de commentaires ni de suppression ; lien vers le fil.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CVDetailModal from './CVDetailModal';
import type { CVRow, CVStatut } from '../../types/models/CV';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const statut: CVStatut = { id: 'st1', nom: 'En attente', ordre: 1, couleur: '#3B71FF', actif: true, gainXP: 0, code: null };

function cv(overrides: Partial<CVRow> = {}): CVRow {
  return {
    id: 'cv1', statut, uploadedAt: '2026-12-01T09:00:00Z', updatedAt: null, url: 'https://example.com/cv.pdf',
    studentId: 's1', source: 'BUILDER', templateCode: 'MODERNE',
    student: { id: 's1', firstName: 'Inès', lastName: 'Martin', email: 'ines.martin@example.com', accountActive: true, promotion: null },
    ...overrides,
  };
}

async function open(row: CVRow) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><CVDetailModal cv={row} statuts={[statut]} onClose={() => {}} /></MemoryRouter>
    </QueryClientProvider>,
  );
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}

beforeEach(() => {
  localStorage.clear();
  api.get.mockReset();
  api.post.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  api.post.mockResolvedValue({ data: { data: { id: 99, kind: 'CV_FEEDBACK', body: 'ok' } } });
});

describe('Fiche CV : retour dans la messagerie', () => {
  it('CV de l’assistant : section au choix, envoi dans la messagerie (texte + section), zone vidée, aucune liste à charger', async () => {
    await open(cv());

    expect(screen.queryByText(/Commentaires/)).toBeNull();
    const select = screen.getByLabelText('Section concernée (facultatif)') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Tout le CV', 'Identité et contact', 'Accroche', 'Expériences', 'Formation', 'Projets', 'Compétences', 'Langues',
      'Certifications', 'Centres d’intérêt',
    ]);
    fireEvent.change(select, { target: { value: 'experiences' } });
    const textarea = screen.getByLabelText('Votre retour') as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(4000);
    fireEvent.change(textarea, { target: { value: '  Ajoute un résultat chiffré.  ' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Envoyer dans la messagerie/ })); });

    expect(api.post).toHaveBeenCalledWith('/cv/cv1/comments', { contenu: 'Ajoute un résultat chiffré.', section: 'experiences' });
    expect(toast.success).toHaveBeenCalledWith('Retour envoyé dans la messagerie de l’étudiant.');
    expect(textarea.value).toBe('');
    expect(select.value).toBe('');
    expect(api.get).not.toHaveBeenCalledWith('/cv/cv1/comments');
  });

  it('CV déposé en PDF : pas de choix de section, le retour vise le CV entier', async () => {
    await open(cv({ source: 'UPLOAD', templateCode: null }));

    expect(screen.queryByLabelText('Section concernée (facultatif)')).toBeNull();
    fireEvent.change(screen.getByLabelText('Votre retour'), { target: { value: 'Mets ton e-mail en haut.' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Envoyer dans la messagerie/ })); });
    expect(api.post).toHaveBeenCalledWith('/cv/cv1/comments', { contenu: 'Mets ton e-mail en haut.', section: null });
  });

  it('lien « Ouvrir le fil de l’étudiant » vers sa conversation ; refus du serveur affiché', async () => {
    api.post.mockRejectedValue({ response: { status: 409, data: { message: 'Ce compte étudiant est désactivé : il ne peut plus recevoir de message.' } } });
    await open(cv());

    expect(screen.getByRole('link', { name: /Ouvrir le fil de l’étudiant/ }).getAttribute('href')).toBe('/supervisor/conversations/s1');
    fireEvent.change(screen.getByLabelText('Votre retour'), { target: { value: 'Retour' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Envoyer dans la messagerie/ })); });
    expect(toast.error).toHaveBeenCalledWith('Ce compte étudiant est désactivé : il ne peut plus recevoir de message.');
  });

  it('limite en octets : 2 001 « é » (4 002 octets) bloquent l’envoi, compteur en rouge ; 2 000 passent', async () => {
    await open(cv());
    const textarea = screen.getByLabelText('Votre retour');
    const button = screen.getByRole('button', { name: /Envoyer dans la messagerie/ }) as HTMLButtonElement;
    fireEvent.change(textarea, { target: { value: 'é'.repeat(2001) } });
    expect(screen.getByTestId('cv-feedback-size').textContent).toBe('4002/4000');
    expect(screen.getByTestId('cv-feedback-size').className).toContain('text-rose-600');
    expect(button.disabled).toBe(true);

    fireEvent.change(textarea, { target: { value: 'é'.repeat(2000) } });
    expect(screen.getByTestId('cv-feedback-size').textContent).toBe('4000/4000');
    expect(button.disabled).toBe(false);
  });

  it('compte désactivé : pas de formulaire, explication affichée', async () => {
    await open(cv({ student: { id: 's1', firstName: 'Inès', lastName: 'Martin', email: 'ines.martin@example.com', accountActive: false, promotion: null } }));

    expect(screen.getByText('Compte désactivé : l’étudiant ne peut plus recevoir de message.')).toBeTruthy();
    expect(screen.queryByLabelText('Votre retour')).toBeNull();
    expect(screen.queryByRole('button', { name: /Envoyer dans la messagerie/ })).toBeNull();
  });
});
