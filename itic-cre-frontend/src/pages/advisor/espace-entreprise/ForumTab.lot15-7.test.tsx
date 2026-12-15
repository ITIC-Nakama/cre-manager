/**
 * Lot 15.7 : onglet « Forum alternance » du back-office — liste des inscriptions (date, entreprise, contact,
 * e-mail, personnes), export CSV, suppression (admin seulement) et réglages (admin). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ForumTab from './ForumTab';
import { forumCsv } from './forumCsv';
import type { AdminForumRegistration } from '../../../api-s/requests/CompanySpaceRequest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

const registrations: AdminForumRegistration[] = [
    {
        id: 'r1', forumDate: '2027-04-21', company: 'Banque Hémisphère', contactName: 'Iris Lebrun',
        jobTitle: 'Chargée RH', email: 'rh@banque-hemisphere.test', phone: '0100000000', attendees: 2,
        sectors: 'développement', message: 'Nous cherchons deux alternants.', createdAt: '2026-12-10T09:00:00Z',
    },
    {
        id: 'r2', forumDate: '2027-04-21', company: 'Atelier Boréal', contactName: 'Jean Némo',
        jobTitle: null, email: 'contact@atelier-boreal.test', phone: null, attendees: 1,
        sectors: null, message: null, createdAt: '2026-12-11T10:00:00Z',
    },
];

const forum = {
    enabled: true, date: '2027-04-21', title: null, intro: null, place: null,
    defaultTitle: 'Forum alternance ITIC Paris', defaultIntro: 'Texte par défaut.',
    defaultPlace: 'ITIC Paris, 190 bis boulevard de Charonne, 75020 Paris', registrations,
};

function mount(isAdmin = true) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <ForumTab isAdmin={isAdmin} />
        </QueryClientProvider>,
    );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });

beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: forum } });
});

describe('Lot 15.7 : liste des inscriptions et export CSV', () => {
    it('affiche chaque inscription : entreprise, contact, e-mail, nombre de personnes et date du forum', async () => {
        mount();
        await settle();
        const items = screen.getAllByTestId('forum-registration');
        expect(items).toHaveLength(2);
        expect(items[0].textContent).toContain('Banque Hémisphère');
        expect(items[0].textContent).toContain('Iris Lebrun');
        expect(items[0].textContent).toContain('rh@banque-hemisphere.test');
        expect(items[0].textContent).toContain('2 pers.');
        expect(items[0].textContent).toMatch(/21 avr/);
    });

    it('l’export CSV reprend la liste (en-têtes et lignes, « ; » et BOM pour Excel)', async () => {
        const csv = forumCsv(registrations);
        expect(csv.startsWith('﻿')).toBe(true);
        const lines = csv.trim().split('\r\n');
        expect(lines[0]).toContain('"Entreprise";"Contact"');
        expect(lines[1]).toContain('Banque Hémisphère');
        expect(lines[1]).toContain('2');
        expect(lines).toHaveLength(3);

        // Le bouton télécharge bien un fichier construit avec ce contenu.
        const urls: Blob[] = [];
        const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { urls.push(b as Blob); return 'blob:csv'; });
        try {
            mount();
            await settle();
            fireEvent.click(screen.getByTestId('forum-export'));
            expect(createUrl).toHaveBeenCalledTimes(1);
            expect(await urls[0].text()).toContain('Banque Hémisphère');
        } finally {
            createUrl.mockRestore();
        }
    });
});

describe('Lot 15.7 : suppression (admin) et réglages', () => {
    it('la suppression est proposée à l’admin, confirmée avant l’appel au serveur', async () => {
        api.delete.mockResolvedValue({});
        mount(true);
        await settle();
        fireEvent.click(screen.getAllByTestId('forum-delete')[0]);
        await settle();
        fireEvent.click(screen.getByText('Supprimer', { selector: 'button:not([data-testid])' }));
        await settle();
        expect(api.delete).toHaveBeenCalledWith('/company-space/forum/registrations/r1');
    });

    it('un conseiller (non admin) voit la liste mais ni suppression ni enregistrement des réglages', async () => {
        mount(false);
        await settle();
        expect(screen.getAllByTestId('forum-registration')).toHaveLength(2);
        expect(screen.queryAllByTestId('forum-delete')).toHaveLength(0);
        expect(screen.queryByTestId('forum-save')).toBeNull();
        expect((screen.getByTestId('forum-enabled') as HTMLInputElement).disabled).toBe(true);
    });

    it('l’admin enregistre les réglages (date, titre, activation) via PUT /company-space/forum/settings', async () => {
        api.put.mockResolvedValue({ data: { data: { ...forum, date: '2027-06-02' } } });
        mount(true);
        await settle();
        fireEvent.change(screen.getByTestId('forum-date-input'), { target: { value: '2027-06-02' } });
        fireEvent.click(screen.getByTestId('forum-save'));
        await settle();
        expect(api.put).toHaveBeenCalledWith('/company-space/forum/settings', expect.objectContaining({
            enabled: true, date: '2027-06-02',
        }));
    });
});
