// Author: EuMuno (@eumuno)

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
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
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeCode = getActiveLanguage();
  const activeIndex = Math.max(
    0,
    SUPPORTED_LANGUAGES.findIndex((item) => item.code === activeCode)
  );
  const activeOption = SUPPORTED_LANGUAGES[activeIndex] ?? SUPPORTED_LANGUAGES[0];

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

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      itemRefs.current[focusedIndex]?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, focusedIndex]);

  function openMenu(initialIndex: number) {
    setFocusedIndex(initialIndex);
    setOpen(true);
  }

  function closeMenu(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) {
      buttonRef.current?.focus();
    }
  }

  async function handleSelect(code: SupportedLanguage) {
    setOpen(false);
    await changeLanguage(code);
    buttonRef.current?.focus();
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(activeIndex);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(SUPPORTED_LANGUAGES.length - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      openMenu(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      openMenu(SUPPORTED_LANGUAGES.length - 1);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeMenu(true);
    }
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const count = SUPPORTED_LANGUAGES.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + count) % count);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setFocusedIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setFocusedIndex(count - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === 'Tab') {
      closeMenu(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu(activeIndex);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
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
          onKeyDown={handleMenuKeyDown}
          className="lk-menu-anim absolute right-0 z-50 mt-1.5 min-w-[11.5rem] rounded-xl border border-border bg-surface p-1 shadow-lg"
        >
          {SUPPORTED_LANGUAGES.map((option, index) => {
            const selected = option.code === activeCode;
            return (
              <button
                key={option.code}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={index === focusedIndex ? 0 : -1}
                onMouseEnter={() => setFocusedIndex(index)}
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
