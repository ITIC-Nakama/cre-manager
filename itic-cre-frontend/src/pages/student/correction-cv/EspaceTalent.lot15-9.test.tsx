/**
 * Lot 15.9 (Espace talent, demandes de Jules du 16/12) : fiche formation visible, badge et bandeau de correction,
 * onglet « Correction CV » (un message, deux endroits), frise qui suit le vrai statut, « Mes liens ». Données fictives.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import CorrectionCvPage from './CorrectionCvPage';
import CvCorrectionBanner from '../../../components/student/CvCorrectionBanner';
import { MyFormationBlock, MyFormationStat } from '../../../components/student/MyFormationButton';
import MessageList from '../../../components/conversation/MessageList';
import Sidebar from '../../../components/head/Sidebar';
import MyLinksCard from '../cv/components/MyLinksCard';
import { cvCycleStep } from '../cv/components/cvCycle';
import { parseCorrection } from '../../../api-s/requests/CvCorrectionRequest';
import { normalizeHttps } from '../../../api-s/requests/StudentLinksRequest';
import type { ConversationMessage } from '../../../types/models/Conversation';
import type { CVResponse } from '../../../types/models/CV';
import { FileText } from 'lucide-react';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('../../../api-s/AxiosApiClient', () => ({ apiClient: api, registerForceLogoutHandler: () => {}, resetSessionState: () => {} }));

function serve(routes: Record<string, unknown>) {
    api.get.mockImplementation((url: string) => (url in routes
        ? Promise.resolve({ data: { data: routes[url] } })
        : Promise.reject({ response: { status: 404 } })));
}

function wrap(node: ReactNode) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

const CORRECTION = 'Bonjour Inès,\nSection : Profil\nProblème : titre trop vague.\nCorrection : « Stage développeur web, BTS SIO option SLAM ».\n'
    + 'Section : Expériences\nProblème : missions sans résultat.\nCorrection : ajoute un chiffre par mission.\n'
    + 'Section : Orthographe\nProblème : 3 fautes.\nCorrection : relis la partie Compétences.';

function message(over: Partial<ConversationMessage> = {}): ConversationMessage {
    return { id: 1, body: CORRECTION, createdAt: '2026-12-16T10:12:00Z', fromStudent: false, mine: false, authorId: 'a1',
        authorFirstName: 'Alex', authorLastName: 'Martin', authorRole: 'ADVISOR', formerStaff: false, cvCorrection: true, ...over };
}

beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    api.put.mockReset();
});

describe('Lot 15.9 — fiche formation', () => {
    it('bloc du tableau de bord et pastille du Profil : nom complet + niveau, nouvel onglet ; rien sans fiche', async () => {
        serve({ '/me/formation': { formation: 'BTS SIO', pedagogyUrl: 'https://formations.example.test/bts-sio', fullName: 'Services informatiques aux organisations', levelName: 'BTS · Bac+2', badge: 'BTS SIO · Bac+2' } });
        wrap(<><MyFormationBlock /><MyFormationStat /></>);
        const block = await screen.findByTestId('my-formation-block');
        expect(block.getAttribute('href')).toBe('https://formations.example.test/bts-sio');
        expect(block.getAttribute('target')).toBe('_blank');
        expect(block.textContent).toContain('Services informatiques aux organisations · BTS · Bac+2');
        expect(screen.getByTestId('my-formation-stat').textContent).toContain('BTS SIO · Bac+2');
    });

    it('compte sans fiche : ni bloc ni pastille, pas d’erreur', async () => {
        serve({ '/me/formation': { formation: null, pedagogyUrl: null } });
        wrap(<><MyFormationBlock /><MyFormationStat /></>);
        await settle();
        expect(screen.queryByTestId('my-formation-block')).toBeNull();
        expect(screen.queryByTestId('my-formation-stat')).toBeNull();
    });
});

describe('Lot 15.9 — badge et bandeau', () => {
    it('bandeau : correction non lue › « N points à corriger » + « Voir les corrections »', async () => {
        serve({ '/cv/me/corrections/resume': { unread: 1, points: 3, toCorrect: true, total: 1 } });
        wrap(<CvCorrectionBanner />);
        const banner = await screen.findByTestId('cv-correction-banner');
        expect(banner.textContent).toContain('Ton conseiller a relu ton CV : 3 points à corriger.');
        expect(within(banner).getByRole('link', { name: 'Voir les corrections' }).getAttribute('href')).toBe('/student/cv/corrections');
    });

    it('bandeau : lue mais CV « À corriger » › « Pense à déposer ton CV corrigé » ; corrigé › plus de bandeau', async () => {
        serve({ '/cv/me/corrections/resume': { unread: 0, points: 0, toCorrect: true, total: 1 } });
        const first = wrap(<CvCorrectionBanner />);
        const banner = await screen.findByTestId('cv-correction-banner');
        expect(banner.textContent).toContain('Pense à déposer ton CV corrigé.');
        expect(within(banner).getByRole('link', { name: 'Déposer mon CV corrigé' }).getAttribute('href')).toBe('/student/cv/depot');
        first.unmount();

        serve({ '/cv/me/corrections/resume': { unread: 0, points: 0, toCorrect: false, total: 1 } });
        wrap(<CvCorrectionBanner />);
        await settle();
        expect(screen.queryByTestId('cv-correction-banner')).toBeNull();
    });

    it('menu : badge « 9+ » au-delà de 9 sur « Correction CV », pastille sur le menu mobile', () => {
        serve({});
        wrap(<Sidebar navItems={[{ label: 'Correction CV', icon: FileText, to: '/student/cv/corrections', badge: 12, badgeMax: 9 }]} />);
        expect(screen.getAllByText('9+').length).toBeGreaterThan(0);
        expect(screen.getByTestId('menu-badge')).toBeTruthy();
    });
});

describe('Lot 15.9 — onglet « Correction CV »', () => {
    it('fil : points numérotés, événements, carte du CV ; ouvrir l’onglet marque lu ; le talent répond', async () => {
        serve({
            '/cv/me/corrections': {
                cv: { id: 'cv1', fileName: 'CV_BERNARD_Ines_BTS-SIO.pdf', uploadedAt: '2026-12-14T09:00:00Z', version: 1,
                    statusName: 'À corriger', statusCode: 'A_CORRIGER', statusColor: '#F59E0B' },
                items: [
                    { type: 'EVENT', createdAt: '2026-12-14T09:00:00Z', message: null, read: true, label: 'CV version 1 déposé' },
                    { type: 'MESSAGE', createdAt: '2026-12-16T10:12:00Z', message: message(), read: false, label: null },
                ],
                unread: 1,
            },
        });
        api.post.mockImplementation((url: string) => Promise.resolve({ data: { data: url.endsWith('/reponses') ? message({ id: 2, fromStudent: true, mine: true, body: 'Merci !' }) : null } }));
        wrap(<CorrectionCvPage />);
        const points = await screen.findByTestId('correction-points');
        expect(points.querySelectorAll(':scope > li')).toHaveLength(3);
        expect(points.textContent).toContain('Profil');
        expect(screen.getByTestId('correction-event').textContent).toContain('CV version 1 déposé');
        expect(screen.getByTestId('correction-cv-status').textContent).toBe('À corriger');
        await settle();
        expect(api.post).toHaveBeenCalledWith('/cv/me/corrections/lu');

        fireEvent.change(screen.getByLabelText('Écris à ton conseiller'), { target: { value: '  Merci ! Pour le titre…  ' } });
        fireEvent.click(screen.getByRole('button', { name: /Envoyer/ }));
        await settle();
        expect(api.post).toHaveBeenCalledWith('/cv/me/corrections/reponses', { body: 'Merci ! Pour le titre…' });
    });

    it('fil vide : message d’attente, pas de marquage', async () => {
        serve({ '/cv/me/corrections': { cv: null, items: [], unread: 0 } });
        wrap(<CorrectionCvPage />);
        expect(await screen.findByTestId('correction-empty')).toBeTruthy();
        await settle();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('Messages : même message avec l’étiquette « Correction CV » et « Ouvrir dans Correction CV » (côté talent seulement)', () => {
        const props = { firstUnreadId: null, hasMore: false, loadingMore: false, onLoadMore: () => {}, empty: null };
        const first = wrap(<MessageList {...props} audience="student" messages={[message({ body: 'Ton conseiller a relu ton CV : 3 points.' })]} />);
        expect(screen.getByTestId('cv-correction-label').textContent).toBe('Correction CV');
        expect(screen.getByTestId('open-cv-correction').getAttribute('href')).toBe('/student/cv/corrections');
        expect(screen.getByTestId('team-label')).toBeTruthy();
        first.unmount();

        wrap(<MessageList {...props} audience="staff" messages={[message({ id: 3, fromStudent: true, body: 'Merci !' })]} />);
        expect(screen.getByTestId('cv-correction-label')).toBeTruthy();
        expect(screen.queryByTestId('open-cv-correction')).toBeNull();
    });

    it('format « Section / Problème / Correction » reconnu ; texte libre laissé tel quel', () => {
        const parsed = parseCorrection(CORRECTION)!;
        expect(parsed.intro).toBe('Bonjour Inès,');
        expect(parsed.points.map((p) => p.section)).toEqual(['Profil', 'Expériences', 'Orthographe']);
        expect(parsed.points[1].fix).toBe('ajoute un chiffre par mission.');
        expect(parseCorrection('Très bon CV, rien à changer.')).toBeNull();
    });
});

describe('Lot 15.9 — frise du CV', () => {
    const cv = (code: 'A_CORRIGER' | 'VALIDE' | null, ordre: number, xpAwarded: boolean) =>
        ({ statut: { id: 's', nom: 'x', ordre, couleur: '#000', actif: true, gainXP: code === 'VALIDE' ? 30 : 0, code }, xpAwarded }) as unknown as CVResponse;

    it('suit le vrai statut : en relecture, à corriger (même après une validation), validé', () => {
        expect(cvCycleStep(null)).toEqual({ step: -1, toCorrect: false });
        expect(cvCycleStep(cv(null, 1, false))).toEqual({ step: 1, toCorrect: false });
        // Bug relevé par Jules : un CV validé (XP gagnés) puis corrigé restait tout coché.
        expect(cvCycleStep(cv('A_CORRIGER', 3, true))).toEqual({ step: 2, toCorrect: true });
        expect(cvCycleStep(cv('VALIDE', 2, true))).toEqual({ step: 3, toCorrect: false });
        expect(cvCycleStep(cv('VALIDE', 2, false))).toEqual({ step: 2, toCorrect: false });
    });
});

describe('Lot 15.9 — « Mes liens »', () => {
    it('https obligatoire, GitHub sur github.com ; « https:// » ajouté s’il manque', async () => {
        expect(normalizeHttps('github.com/ines')).toBe('https://github.com/ines');
        expect(normalizeHttps('http://exemple.test')).toBeNull();
        expect(normalizeHttps('javascript:alert(1)')).toBeNull();
        expect(normalizeHttps('')).toBe('');

        serve({ '/me/liens': { githubUrl: null, portfolioUrl: null, portfolioFile: false } });
        api.put.mockResolvedValue({ data: { data: { githubUrl: 'https://github.com/ines-fictive', portfolioUrl: 'https://portfolio.example.test', portfolioFile: false } } });
        wrap(<MyLinksCard />);
        await screen.findByTestId('my-links-card');
        fireEvent.change(screen.getByPlaceholderText('https://github.com/ton-pseudo'), { target: { value: 'https://gitlab.com/ines' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mes liens' }));
        expect(screen.getByRole('alert').textContent).toContain('https://github.com/');
        expect(api.put).not.toHaveBeenCalled();

        fireEvent.change(screen.getByPlaceholderText('https://github.com/ton-pseudo'), { target: { value: 'github.com/ines-fictive' } });
        fireEvent.change(screen.getByPlaceholderText('https://…'), { target: { value: 'portfolio.example.test' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mes liens' }));
        await settle();
        expect(api.put).toHaveBeenCalledWith('/me/liens', { githubUrl: 'https://github.com/ines-fictive', portfolioUrl: 'https://portfolio.example.test' });
    });

    it('portfolio PDF : plus de 10 Mo refusé sans envoi', async () => {
        serve({ '/me/liens': { githubUrl: null, portfolioUrl: null, portfolioFile: false } });
        wrap(<MyLinksCard />);
        await screen.findByTestId('my-links-card');
        const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'portfolio.pdf', { type: 'application/pdf' });
        fireEvent.change(screen.getByTestId('portfolio-pdf-input'), { target: { files: [big] } });
        await settle();
        expect(api.post).not.toHaveBeenCalled();
    });
});
