/**
 * Mise en place commune des tests du front : ce que jsdom ne fournit pas et que l'application utilise
 * (ResizeObserver pour l'aperçu du CV, matchMedia pour « réduire les animations », scrollIntoView,
 * URL.createObjectURL pour la photo du CV).
 */
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import i18n from '../i18n';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (!('ResizeObserver' in globalThis)) {
  (globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver = ResizeObserverStub;
}

// Apparitions à l'entrée dans l'écran (Espace entreprise, motion) : jsdom ne fournit pas IntersectionObserver.
// L'observateur signale tout de suite « visible » : les éléments animés sont rendus comme à l'écran.
class IntersectionObserverStub {
  root = null;
  rootMargin = '';
  thresholds = [] as number[];
  private callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }
  observe(target: Element) {
    // Jamais en synchrone : motion pose ses abonnements après l'appel à observe().
    queueMicrotask(() =>
      this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
  }
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] as IntersectionObserverEntry[]; }
}

if (!('IntersectionObserver' in globalThis)) {
  (globalThis as unknown as { IntersectionObserver: typeof IntersectionObserverStub }).IntersectionObserver = IntersectionObserverStub;
}

if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;
}

// Vignette de la photo du CV et recadrage : adresses locales d'images (absentes de jsdom).
if (!URL.createObjectURL) {
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
}

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? function scrollIntoView() {};
window.scrollTo = (() => {}) as typeof window.scrollTo;

// Interface en français, comme pour un étudiant (jsdom annonce un navigateur en anglais).
void i18n.changeLanguage('fr');

afterEach(() => {
  cleanup();
  localStorage.clear();
});
