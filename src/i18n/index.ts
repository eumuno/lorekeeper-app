// Author: EuMuno (@eumuno)

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  DEFAULT_LANGUAGE,
  getStoredLanguage,
  isSupportedLanguage,
  saveStoredLanguage,
  type SupportedLanguage,
} from './languages';

import enCommon from './locales/en/common.json';
import enAuth from './locales/en/auth.json';
import enDashboard from './locales/en/dashboard.json';
import enDocuments from './locales/en/documents.json';
import enCharacters from './locales/en/characters.json';
import enEditor from './locales/en/editor.json';
import enExport from './locales/en/export.json';
import enSettings from './locales/en/settings.json';
import enErrors from './locales/en/errors.json';
import enLegal from './locales/en/legal.json';
import enGuide from './locales/en/guide.json';
import enContact from './locales/en/contact.json';
import enUpdates from './locales/en/updates.json';

import ptCommon from './locales/pt-BR/common.json';
import ptAuth from './locales/pt-BR/auth.json';
import ptDashboard from './locales/pt-BR/dashboard.json';
import ptDocuments from './locales/pt-BR/documents.json';
import ptCharacters from './locales/pt-BR/characters.json';
import ptEditor from './locales/pt-BR/editor.json';
import ptExport from './locales/pt-BR/export.json';
import ptSettings from './locales/pt-BR/settings.json';
import ptErrors from './locales/pt-BR/errors.json';
import ptLegal from './locales/pt-BR/legal.json';
import ptGuide from './locales/pt-BR/guide.json';
import ptContact from './locales/pt-BR/contact.json';
import ptUpdates from './locales/pt-BR/updates.json';

export const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    dashboard: enDashboard,
    documents: enDocuments,
    characters: enCharacters,
    editor: enEditor,
    export: enExport,
    settings: enSettings,
    errors: enErrors,
    legal: enLegal,
    guide: enGuide,
    contact: enContact,
    updates: enUpdates,
  },
  'pt-BR': {
    common: ptCommon,
    auth: ptAuth,
    dashboard: ptDashboard,
    documents: ptDocuments,
    characters: ptCharacters,
    editor: ptEditor,
    export: ptExport,
    settings: ptSettings,
    errors: ptErrors,
    legal: ptLegal,
    guide: ptGuide,
    contact: ptContact,
    updates: ptUpdates,
  },
} as const;

export const defaultNS = 'common';

function applyDocumentLocale(language: SupportedLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  const title = i18n.t('pageTitle', { ns: 'common', lng: language });
  if (title) {
    document.title = title;
  }
}

const initialLanguage = getStoredLanguage();

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS,
  ns: [
    'common',
    'auth',
    'dashboard',
    'documents',
    'characters',
    'editor',
    'export',
    'settings',
    'errors',
    'legal',
    'guide',
    'contact',
    'updates',
  ],
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
});

applyDocumentLocale(initialLanguage);

i18n.on('languageChanged', (lng) => {
  const normalized: SupportedLanguage = isSupportedLanguage(lng)
    ? lng
    : DEFAULT_LANGUAGE;
  saveStoredLanguage(normalized);
  applyDocumentLocale(normalized);
});

export function getActiveLanguage(): SupportedLanguage {
  return isSupportedLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

export async function setActiveLanguage(language: SupportedLanguage): Promise<void> {
  saveStoredLanguage(language);
  await i18n.changeLanguage(language);
}

export default i18n;
