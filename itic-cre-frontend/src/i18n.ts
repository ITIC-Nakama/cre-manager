import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import translationFR from './locales/fr.json';

// Lot 15.6 (étape 6) : seul le français part dans le bundle d'entrée. L'anglais (≈ 35 Ko gzip)
// arrive à la demande, dès que la langue détectée ou choisie commence par « en ».
const resources = {
  fr: { translation: translationFR },
};

function loadEnglish() {
  if (i18n.hasResourceBundle('en', 'translation')) return;
  import('./locales/en.json').then((m) => {
    if (!i18n.hasResourceBundle('en', 'translation')) {
      i18n.addResourceBundle('en', 'translation', m.default);
    }
  }).catch(() => {
    // Réseau en panne : l'interface reste en français ; nouvel essai au prochain changement de langue.
  });
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'fr',
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false,
    },
    react: {
      // « added » (événement du magasin) : re-rendu quand le paquet anglais arrive après coup.
      bindI18n: 'languageChanged',
      bindI18nStore: 'added',
    },
  });

if ((i18n.language || '').startsWith('en')) loadEnglish();
i18n.on('languageChanged', (lng) => {
  if (lng.startsWith('en')) loadEnglish();
});

export default i18n;
