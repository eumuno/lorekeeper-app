// Author: EuMuno (@eumuno)

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../i18n/languages';
import { getActiveLanguage } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation('common');
  const { changeLanguage } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const activeCode = getActiveLanguage();
  const activeOption =
    SUPPORTED_LANGUAGES.find((item) => item.code === activeCode) ??
    SUPPORTED_LANGUAGES[0];

  // Keep reactive to language changes
  void i18n.language;

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleSelect(code: SupportedLanguage) {
    setOpen(false);
    await changeLanguage(code);
    buttonRef.current?.focus();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('language.switcherAriaLabel')}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('language.current', { language: activeOption.endonym })}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
      >
        <Globe className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        <span>{activeOption.shortLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-ink-muted transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('language.switcherAriaLabel')}
          className="lk-menu-anim absolute right-0 z-50 mt-1.5 min-w-[11.5rem] rounded-xl border border-border bg-surface p-1 shadow-lg"
        >
          {SUPPORTED_LANGUAGES.map((option) => {
            const selected = option.code === activeCode;
            return (
              <button
                key={option.code}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => void handleSelect(option.code)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? 'bg-accent-soft font-medium text-ink'
                    : 'text-ink hover:bg-surface-muted'
                }`}
              >
                <span>{option.endonym}</span>
                {selected && (
                  <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
