/**
 * Retours sur le CV dans la messagerie : étiquette « Retour sur ton CV » de couleur distincte, avec la section visée,
 * lien « Voir la section » vers l'assistant (…#cv-section-<clé>) ou « Voir mon CV » ; messages ordinaires inchangés.
 */
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MessageList from './MessageList';
import type { ConversationMessage } from '../../types/models/Conversation';

const base: ConversationMessage = {
  id: 1, body: 'Bonjour Inès', createdAt: '2026-12-01T09:00:00Z', fromStudent: false, mine: false,
  authorId: 'a1', authorFirstName: 'Romain', authorLastName: 'Référent', authorRole: 'ADVISOR', formerStaff: false,
};

function renderList(messages: ConversationMessage[], audience: 'staff' | 'student' = 'student') {
  render(
    <MemoryRouter>
      <MessageList messages={messages} audience={audience} firstUnreadId={null} hasMore={false} loadingMore={false}
        onLoadMore={() => {}} empty={<p>Vide</p>} />
    </MemoryRouter>,
  );
  return screen.getByTestId('message-list');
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

  it('retour sans section (ou CV déposé en PDF) : lien vers le CV entier', () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: null }]);
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur ton CV');
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv');
  });

  it('section inconnue : traitée comme le CV entier (aucun lien cassé)', () => {
    const list = renderList([{ ...base, kind: 'CV_FEEDBACK', cvSection: 'salaire' }]);
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur ton CV');
    expect(within(list).getByRole('link', { name: /Voir mon CV/ }).getAttribute('href')).toBe('/student/cv');
  });

  it('vue équipe : « Retour sur le CV · Langues », sans lien vers l’assistant de l’étudiant', () => {
    const list = renderList([{ ...base, mine: true, kind: 'CV_FEEDBACK', cvSection: 'langues' }], 'staff');
    expect(within(list).getByTestId('cv-feedback-tag').textContent).toBe('Retour sur le CV · Langues');
    expect(within(list).queryByRole('link')).toBeNull();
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
