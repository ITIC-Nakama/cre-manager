/** Lot 20 (retour du 28/12) : côté étudiant, où joindre l'entreprise et les créneaux qu'elle propose. Données fictives. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CompanyThreadView from './CompanyThreadView';
import type { CompanyThread } from '../../../api-s/requests/StudentCompanyMessagesRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const base: CompanyThread = {
    id: 't1', companyName: 'Acme Fictive', contactName: 'Paul Durand', lastMessageAt: '2026-12-28T10:00:00Z', unread: false,
    contactEmail: 'paul@acme-fictive.test', contactPhone: '01 02 03 04 05',
    messages: [{
        id: 'm1', author: 'COMPANY', subject: 'Votre profil nous intéresse', body: 'Bonjour Inès, voici mes disponibilités.',
        createdAt: '2026-12-28T10:00:00Z', meetingFormat: 'VISIO',
        meetingSlots: [{ label: 'mer. 06/01/2027, 10:00 – 11:00', past: false }, { label: 'ven. 08/01/2027, 14:00 – 15:00', past: false }],
    }],
};
const mount = (thread: CompanyThread) => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompanyThreadView thread={thread} /></QueryClientProvider>);

beforeEach(() => vi.clearAllMocks());

describe('CompanyThreadView', () => {
    it('montre où joindre l’entreprise : e-mail et téléphone cliquables', () => {
        mount(base);
        const contact = screen.getByTestId('company-contact');
        expect(contact.textContent).toContain('Joindre Paul Durand');
        expect(contact.querySelector('a[href="mailto:paul@acme-fictive.test"]')).toBeTruthy();
        expect(contact.querySelector('a[href="tel:0102030405"]')).toBeTruthy();
    });

    it('sans téléphone, seul l’e-mail s’affiche ; une ancienne conversation sans coordonnées reste comme avant', () => {
        const { unmount } = mount({ ...base, contactPhone: null });
        expect(screen.getByTestId('company-contact').querySelector('a[href^="tel:"]')).toBeNull();
        unmount();
        mount({ ...base, contactEmail: undefined, contactPhone: undefined });
        expect(screen.queryByTestId('company-contact')).toBeNull();
    });

    it('choisir un créneau prépare la réponse sans l’envoyer ; l’étudiant l’envoie lui-même', async () => {
        api.post.mockResolvedValue({ data: { data: { id: 'm2', author: 'STUDENT', subject: null, body: 'x', createdAt: '2026-12-28T10:05:00Z' } } });
        mount(base);
        expect(screen.getByTestId('company-slots').textContent).toContain('en visio');
        fireEvent.click(screen.getByRole('button', { name: 'ven. 08/01/2027, 14:00 – 15:00' }));
        const reply = screen.getByLabelText('Ta réponse') as HTMLTextAreaElement;
        expect(reply.value).toBe('Bonjour, je suis disponible le ven. 08/01/2027, 14:00 – 15:00.');
        expect(api.post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
        await settle();
        expect(api.post).toHaveBeenCalledWith('/me/messages-entreprises/t1/reponses', { body: 'Bonjour, je suis disponible le ven. 08/01/2027, 14:00 – 15:00.' });
    });

    it('un créneau passé ne se choisit plus ; tous passés : on invite à proposer une autre date', () => {
        const [first, second] = base.messages[0].meetingSlots!;
        const { unmount } = mount({ ...base, messages: [{ ...base.messages[0], meetingSlots: [{ ...first, past: true }, second] }] });
        expect((screen.getByRole('button', { name: first.label }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole('button', { name: second.label }) as HTMLButtonElement).disabled).toBe(false);
        unmount();
        mount({ ...base, messages: [{ ...base.messages[0], meetingSlots: [{ ...first, past: true }, { ...second, past: true }] }] });
        expect(screen.getByTestId('company-slots').textContent).toContain('Propose une autre date');
    });

    it('un message sans rendez-vous n’affiche aucun créneau', () => {
        mount({ ...base, messages: [{ ...base.messages[0], meetingFormat: null, meetingSlots: [] }] });
        expect(screen.queryByTestId('company-slots')).toBeNull();
    });
});
