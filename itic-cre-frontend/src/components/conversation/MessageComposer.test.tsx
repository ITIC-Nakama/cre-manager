/**
 * Zone de réponse de la messagerie : la place se compte comme le serveur (octets UTF-8 : une lettre accentuée en prend
 * 2, un emoji 4 ; base de production en SQL_ASCII). Au-delà de 4 000 : envoi bloqué, explication affichée.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MessageComposer from './MessageComposer';

function renderComposer() {
  const onSend = vi.fn().mockResolvedValue(undefined);
  render(<MessageComposer placeholder="Votre message" sending={false} onSend={onSend} />);
  return { onSend, area: screen.getByLabelText('Votre message') as HTMLTextAreaElement, button: screen.getByRole('button', { name: 'Envoyer' }) };
}

describe('MessageComposer : limite en octets', () => {
  it('2 000 « é » (4 000 octets) : envoi possible, compteur 4000/4000', () => {
    const { area, button, onSend } = renderComposer();
    fireEvent.change(area, { target: { value: 'é'.repeat(2000) } });

    expect(screen.getByTestId('message-size').textContent).toBe('4000/4000');
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(onSend).toHaveBeenCalledWith('é'.repeat(2000));
  });

  it('2 001 « é » (2 001 caractères mais 4 002 octets) : envoi bloqué, explication et compteur en rouge', () => {
    const { area, button, onSend } = renderComposer();
    fireEvent.change(area, { target: { value: 'é'.repeat(2001) } });

    const size = screen.getByTestId('message-size');
    expect(size.textContent).toContain('4002/4000');
    expect(size.textContent).toContain('les lettres accentuées et les emojis comptent pour plusieurs signes');
    expect(size.className).toContain('text-rose-600');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('texte court sans accent : pas de compteur', () => {
    const { area } = renderComposer();
    fireEvent.change(area, { target: { value: 'Bonjour' } });
    expect(screen.queryByTestId('message-size')).toBeNull();
  });
});
