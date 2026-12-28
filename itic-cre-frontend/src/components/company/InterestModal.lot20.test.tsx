/** Lot 20 (retour du 28/12) : message direct d'une entreprise, avec de quoi être jointe et des créneaux. Données fictives. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import InterestModal from './InterestModal';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const access = { active: true, companyName: 'Acme Fictive', contactName: 'Paul Durand', email: 'paul@acme-fictive.test', phone: '01 02 03 04 05', expiresAt: null };
const candidate = { id: 's1', name: 'Inès B.', formation: 'Commerce international · 1re année' };
const day = (() => { const d = new Date(); d.setDate(d.getDate() + 3); return d.toISOString().slice(0, 10); })();

async function openStudentTab() {
    api.get.mockResolvedValue({ data: { data: access } });
    api.post.mockResolvedValue({ data: { data: null } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <InterestModal slug="bts-ci1a" candidate={candidate} onClose={() => {}} />
    </QueryClientProvider>);
    await settle();
    fireEvent.click(screen.getByRole('tab', { name: 'Contacter l’étudiant' }));
    await settle();
}
const sentForm = () => api.post.mock.calls.find((c) => c[0] === '/public/entreprise/messages-etudiant')?.[1];

beforeEach(() => vi.clearAllMocks());

describe('InterestModal, onglet « Contacter l’étudiant »', () => {
    it('e-mail et téléphone repris de l’accès, annoncés comme visibles par l’étudiant, puis envoyés', async () => {
        await openStudentTab();
        expect(screen.getByTestId('interest-msg-contact').textContent).toContain('Inès verra ces coordonnées');
        expect((screen.getByLabelText(/Votre e-mail/) as HTMLInputElement).value).toBe('paul@acme-fictive.test');
        expect((screen.getByLabelText(/Téléphone/) as HTMLInputElement).value).toBe('01 02 03 04 05');
        fireEvent.click(screen.getByTestId('interest-send-student'));
        await settle();
        expect(sentForm()).toMatchObject({ studentId: 's1', replyTo: 'paul@acme-fictive.test', phone: '01 02 03 04 05' });
        expect(sentForm()).not.toHaveProperty('slots');
        expect(sentForm()).not.toHaveProperty('format');
        expect(screen.getByTestId('interest-sent').textContent).toContain('voit vos coordonnées');
    });

    it('sans e-mail valable, rien ne part : c’est le seul moyen de recevoir la réponse', async () => {
        await openStudentTab();
        fireEvent.change(screen.getByLabelText(/Votre e-mail/), { target: { value: 'pas-un-mail' } });
        fireEvent.click(screen.getByTestId('interest-send-student'));
        await settle();
        expect(sentForm()).toBeUndefined();
        expect(screen.getByText('Indiquez l’adresse e-mail où recevoir la réponse')).toBeTruthy();
    });

    it('un créneau proposé demande un format et des heures complètes ; complet, il part avec le message', async () => {
        await openStudentTab();
        expect(screen.queryByTestId('interest-msg-slots')).toBeNull();
        fireEvent.click(screen.getByTestId('interest-msg-add-slot'));
        fireEvent.click(screen.getByTestId('interest-send-student'));
        await settle();
        expect(sentForm()).toBeUndefined();
        expect(screen.getByText('Choisissez le format du rendez-vous')).toBeTruthy();
        expect(screen.getByText('Indiquez le jour, l’heure de début et l’heure de fin de chaque créneau')).toBeTruthy();

        fireEvent.click(screen.getByLabelText(/Visio/));
        fireEvent.change(screen.getByLabelText('Jour du créneau 1'), { target: { value: day } });
        fireEvent.change(screen.getByLabelText('Début du créneau 1'), { target: { value: '10:00' } });
        fireEvent.change(screen.getByLabelText('Fin du créneau 1'), { target: { value: '11:00' } });
        fireEvent.click(screen.getByTestId('interest-send-student'));
        await settle();
        expect(sentForm()).toMatchObject({ format: 'VISIO', slots: [{ date: day, from: '10:00', to: '11:00' }] });
    });

    it('retirer le créneau revient à un message simple, sans format exigé', async () => {
        await openStudentTab();
        fireEvent.click(screen.getByTestId('interest-msg-add-slot'));
        fireEvent.click(screen.getByRole('button', { name: 'Retirer le créneau 1' }));
        fireEvent.click(screen.getByTestId('interest-send-student'));
        await settle();
        expect(sentForm()).toBeTruthy();
        expect(sentForm()).not.toHaveProperty('slots');
    });

    it('trois créneaux au plus', async () => {
        await openStudentTab();
        for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId('interest-msg-add-slot'));
        expect(screen.getByTestId('interest-msg-slots').querySelectorAll('li')).toHaveLength(3);
        expect(screen.queryByTestId('interest-msg-add-slot')).toBeNull();
    });
});
