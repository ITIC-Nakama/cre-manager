/** Lot 14 : mêmes règles que le serveur (PortfolioUrl) pour le lien du portfolio. */
import { describe, expect, it } from 'vitest';
import { displayPortfolioUrl, normalizePortfolioUrl } from './StudentPortfolioRequest';

describe('Lien du portfolio', () => {
    it('vide : pas de portfolio ; https ajouté s’il manque ; http et https gardés', () => {
        expect(normalizePortfolioUrl('   ')).toBe('');
        expect(normalizePortfolioUrl('behance.net/nina')).toBe('https://behance.net/nina');
        expect(normalizePortfolioUrl(' http://www.nina-portfolio.fr ')).toBe('http://www.nina-portfolio.fr');
        expect(normalizePortfolioUrl('https://nina.design/projets?x=1#top')).toBe('https://nina.design/projets?x=1#top');
    });

    it('refusés : autres protocoles, sans vrai domaine, espaces, identifiants, plus de 300 caractères', () => {
        for (const invalid of ['javascript:alert(1)', 'data:text/html,x', 'mailto:nina@itic.fr', 'ftp://nina.fr', 'https://localhost',
            'nina', 'https://nina .fr', 'https://user:pass@nina.fr', 'https://', '//nina.fr', `https://nina.fr/${'a'.repeat(300)}`]) {
            expect(normalizePortfolioUrl(invalid), invalid).toBeNull();
        }
    });

    it('affichage court : sans protocole, « www. » ni barre finale', () => {
        expect(displayPortfolioUrl('https://www.behance.net/nina/')).toBe('behance.net/nina');
    });
});
