/**
 * Retours sur le CV dans la messagerie : étiquette « Retour sur ton CV » de couleur distincte, avec la section visée,
 * lien « Voir la section » vers l'assistant (…#cv-section-<clé>) ou « Voir mon CV » (vers le CV actuel : fichier
 * déposé ou assistant) ; messages ordinaires inchangés. Retour supprimé : « Retour supprimé par le conseiller » (ou
 * « … par l'équipe ITIC ») à sa place ; « Supprimer » côté équipe seulement, pour son auteur ou un admin. Fil trié par
 * date : charger des messages plus anciens garde la position de lecture même si leur identifiant est plus grand.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

interface Extra {
  canDelete?: (m: ConversationMessage) => boolean;
  onDelete?: (m: ConversationMessage) => void;
}

function listElement(messages: ConversationMessage[], audience: 'staff' | 'student', extra: Extra, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MessageList messages={messages} audience={audience} firstUnreadId={null} hasMore={false} loadingMore={false}
          onLoadMore={() => {}} empty={<p>Vide</p>} canDelete={extra.canDelete} onDelete={extra.onDelete} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function renderList(messages: ConversationMessage[], audience: 'staff' | 'student' = 'student', extra: Extra = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(listElement(messages, audience, extra, client));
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
    // Le lien suit le CV chargé (GET /cv/me) : on attend la réponse plutôt qu'un délai fixe.
    await waitFor(() => expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv/depot'));
    expect(api.get).toHaveBeenCalledWith('/cv/me');
  });

  it('retour sans section, CV de l’assistant : lien vers l’assistant', async () => {
    myCv('BUILDER');
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null }]);
    await waitFor(() => expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv/assistant'));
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

describe('Messagerie : retour sur le CV supprimé', () => {
  it('supprimé par son auteur : « Retour supprimé par le conseiller » à sa place, sans texte ni lien', async () => {
    const list = renderList([
      base,
      { ...base, id: 2, kind: 'CV_FEEDBACK', cvSection: null, body: '', deletion: 'AUTHOR' },
    ]);
    await settle();
    expect(within(list).getByTestId('cv-feedback-deleted').textContent).toBe('Retour supprimé par le conseiller');
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur ton CV');
    expect(within(list).queryByRole('link')).toBeNull();
    expect(list.querySelector('[data-deleted="true"]')?.className).toContain('border-dashed');
    expect(api.get).not.toHaveBeenCalled();
  });

  it('supprimé par un admin : « Retour supprimé par l’équipe ITIC »', () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null, body: '', deletion: 'TEAM' }], 'staff');
    expect(within(list).getByTestId('cv-feedback-deleted').textContent).toBe('Retour supprimé par l’équipe ITIC');
  });

  it('« Supprimer » côté équipe : seulement sur un retour non supprimé que la personne peut supprimer', () => {
    const onDelete = vi.fn();
    const own = { ...base, id: 1, mine: true, kind: 'CV_FEEDBACK' as const, cvSection: null, body: 'Mon retour' };
    const colleague = { ...base, id: 2, kind: 'CV_FEEDBACK' as const, cvSection: null, body: 'Retour d’un collègue' };
    const deleted = { ...base, id: 3, mine: true, kind: 'CV_FEEDBACK' as const, cvSection: null, body: '', deletion: 'AUTHOR' as const };
    const ordinary = { ...base, id: 4, mine: true, body: 'Message ordinaire' };
    const list = renderList([own, colleague, deleted, ordinary], 'staff', { canDelete: (m) => m.mine, onDelete });

    const buttons = within(list).getAllByRole('button', { name: 'Supprimer ce retour sur le CV' });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onDelete).toHaveBeenCalledWith(own);
  });

  it('côté étudiant : jamais de « Supprimer »', () => {
    const list = renderList([{ ...base, mine: false, kind: 'CV_FEEDBACK', cvSection: null }], 'student',
      { canDelete: () => true, onDelete: vi.fn() });
    expect(within(list).queryByRole('button', { name: /Supprimer/ })).toBeNull();
  });
});

describe('Messagerie : fil trié par date', () => {
  // jsdom ne calcule pas de mise en page : 100 px par message, défilement mémorisé.
  const scrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
  const scrollHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
  beforeEach(() => {
    const store = new WeakMap<Element, number>();
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true, get() { return store.get(this) ?? 0; }, set(v: number) { store.set(this, v); },
    });
    Object.defineProperty(Element.prototype, 'scrollHeight', {
      configurable: true, get() { return this.querySelectorAll('li').length * 100; },
    });
  });
  afterEach(() => {
    if (scrollTop) Object.defineProperty(Element.prototype, 'scrollTop', scrollTop);
    if (scrollHeight) Object.defineProperty(Element.prototype, 'scrollHeight', scrollHeight);
  });

  it('« Afficher les messages précédents » ajoute un ancien retour repris (date ancienne, identifiant récent) : '
    + 'la position de lecture est gardée', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const novembre = { ...base, id: 10, body: 'Novembre', createdAt: '2026-11-03T14:00:00Z' };
    const decembre = { ...base, id: 11, body: 'Décembre', createdAt: '2026-12-01T09:00:00Z' };
    const { rerender } = render(listElement([novembre, decembre], 'staff', {}, client));
    const list = screen.getByTestId('message-list');
    list.scrollTop = 0; // remonté tout en haut pour lire l'historique

    const retourOctobre = { ...base, id: 250, kind: 'CV_FEEDBACK' as const, cvSection: null, body: 'Retour d’octobre',
      createdAt: '2026-10-26T09:30:00Z' };
    rerender(listElement([retourOctobre, novembre, decembre], 'staff', {}, client));

    expect(list.textContent?.indexOf('Retour d’octobre')).toBeLessThan(list.textContent?.indexOf('Novembre') ?? 0);
    expect(list.scrollTop).toBe(100); // le message « Novembre » reste sous les yeux
  });
});
