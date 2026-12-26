// Author: EuMuno (@eumuno)

export type SupportedLanguage = 'en' | 'pt-BR';

export interface LanguageOption {
  code: SupportedLanguage;
  shortLabel: string;
  endonym: string;
}

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

export const LANGUAGE_STORAGE_KEY = 'lorekeeper:language';

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en',
    shortLabel: 'EN',
    endonym: 'English',
  },
  {
    code: 'pt-BR',
    shortLabel: 'PT-BR',
    endonym: 'Português (Brasil)',
  },
] as const;

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return (
    typeof value === 'string' &&
    SUPPORTED_LANGUAGES.some((language) => language.code === value)
  );
}

export function getStoredLanguage(): SupportedLanguage {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return DEFAULT_LANGUAGE;
}

export function saveStoredLanguage(language: SupportedLanguage): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage write errors in restricted environments
  }
}
