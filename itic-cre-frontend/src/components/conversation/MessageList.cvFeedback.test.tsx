/**
 * Retours sur le CV dans la messagerie : étiquette « Retour sur ton CV » de couleur distincte, avec la section visée,
 * lien « Voir la section » vers l'assistant (…#cv-section-<clé>) ou « Voir mon CV » (vers le CV actuel : fichier
 * déposé ou assistant) ; messages ordinaires inchangés.
 */
import { act, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import MessageList from './MessageList';
import type { ConversationMessage } from '../../types/models/Conversation';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

/** CV de l'étudiant (GET /cv/me) : null = pas encore de CV (204). */
function myCv(source: 'UPLOAD' | 'BUILDER' | null) {
  api.get.mockImplementation((url: string) => url === '/cv/me'
    ? Promise.resolve({ data: source ? { data: { id: 'cv1', source } } : '' })
    : Promise.reject(new Error(`appel inattendu ${url}`)));
}

beforeEach(() => {
  api.get.mockReset();
  myCv(null);
});

const base: ConversationMessage = {
  id: 1, body: 'Bonjour Inès', createdAt: '2026-12-01T09:00:00Z', fromStudent: false, mine: false,
  authorId: 'a1', authorFirstName: 'Romain', authorLastName: 'Référent', authorRole: 'ADVISOR', formerStaff: false,
};

function renderList(messages: ConversationMessage[], audience: 'staff' | 'student' = 'student') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MessageList messages={messages} audience={audience} firstUnreadId={null} hasMore={false} loadingMore={false}
          onLoadMore={() => {}} empty={<p>Vide</p>} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.getByTestId('message-list');
}

async function settle() {
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}

describe('Messagerie : retours sur le CV', () => {
  it('retour avec section : étiquette « Retour sur ton CV · Expériences », couleur distincte, lien vers la section', () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: 'experiences', body: 'Ajoute un résultat chiffré.' }]);

    const tag = within(list).getByTestId('cv-feedback-tag');
    expect(tag.textContent).toBe('Retour sur ton CV · Expériences');
    expect(within(list).getByText('Ajoute un résultat chiffré.')).toBeTruthy();
    const bubble = list.querySelector('[data-kind="cv-feedback"]') as HTMLElement;
    expect(bubble.className).toContain('bg-amber-50');
    expect(bubble.className).toContain('dark:bg-amber-950/40');
    const link = within(list).getByRole('link', { name: /Voir la section/ });
    expect(link.getAttribute('href')).toBe('/student/cv/assistant#cv-section-experiences');
  });

  it('retour sans section, pas encore de CV : lien vers la page CV', async () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null }]);
    await settle();
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur ton CV');
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv');
  });

  it('retour sans section, CV déposé en PDF : lien vers le fichier déposé (pas vers l’assistant)', async () => {
    myCv('UPLOAD');
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null }]);
    await settle();
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv/depot');
    expect(api.get).toHaveBeenCalledWith('/cv/me');
  });

  it('retour sans section, CV de l’assistant : lien vers l’assistant', async () => {
    myCv('BUILDER');
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null }]);
    await settle();
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv/assistant');
  });

  it('section inconnue : traitée comme le CV entier (aucun lien cassé)', async () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: 'salaire' }]);
    await settle();
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur ton CV');
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv');
  });

  it('vue équipe : « Retour sur le CV · Langues », sans lien vers l’assistant de l’étudiant', () => {
    const list = renderList([{ ...base, mine: true, kind: 'CV_FEEDBACK', cvSection: null }, { ...base, id: 2, mine: true, kind: 'CV_FEEDBACK', cvSection: 'langues' }], 'staff');
    expect(within(list).getAllByTestId('cv-feedback-tag').map((tag) => tag.textContent)).toEqual(['Retour sur le CV', 'Retour sur le CV · Langues']);
    expect(within(list).queryByRole('link')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('ancien retour dont l’auteur n’existe plus : signé « Équipe ITIC » ; un message ordinaire reste « Compte supprimé »', () => {
    const orphan = { ...base, authorId: null, authorFirstName: null, authorLastName: null, authorRole: null, formerStaff: true };
    const list = renderList([
      { ...orphan, id: 1, kind: 'CV_FEEDBACK', cvSection: null, body: 'Ancien retour' },
      { ...orphan, id: 2, kind: 'MESSAGE', body: 'Ancien message', createdAt: '2026-12-02T09:00:00Z' },
    ]);
    expect(within(list).getByText(/Équipe ITIC/)).toBeTruthy();
    expect(within(list).getByText('Compte supprimé')).toBeTruthy();
  });

  it('message ordinaire (ou ancienne API sans « kind ») : apparence inchangée, ni étiquette ni lien', () => {
    const list = renderList([base, { ...base, id: 2, kind: 'MESSAGE', body: 'Deuxième' }]);
    expect(within(list).queryByTestId('cv-feedback-tag')).toBeNull();
    expect(within(list).queryByRole('link')).toBeNull();
    expect(list.querySelector('[data-kind="cv-feedback"]')).toBeNull();
    expect(within(list).getByText('Bonjour Inès').className).toContain('bg-white');
  });
});
