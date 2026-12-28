// Author: EuMuno (@eumuno)

import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../contexts/ThemeContext';

export function ThemeToggle() {
  const { t } = useTranslation('common');
  const { theme, setTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div
      role="group"
      aria-label={t('theme.toggleGroupAriaLabel')}
      className="relative inline-grid h-9 grid-cols-2 items-center rounded-full border border-border bg-surface p-0.5"
    >
      {/* Sliding active pill */}
      <span
        aria-hidden="true"
        className={`lk-theme-thumb pointer-events-none absolute top-1/2 left-0.5 h-7 w-7 -translate-y-1/2 rounded-full shadow-xs ${
          isDark
            ? 'translate-x-full bg-accent'
            : 'translate-x-0 bg-ink'
        }`}
      />

      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-label={t('theme.switchToLight')}
        aria-pressed={!isDark}
        title={t('theme.light')}
        className={`relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full ${
          !isDark ? 'text-paper' : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Sun
          className={`lk-theme-icon h-3.5 w-3.5 shrink-0 ${
            !isDark ? 'scale-100 rotate-0' : 'scale-90 -rotate-45'
          }`}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-label={t('theme.switchToDark')}
        aria-pressed={isDark}
        title={t('theme.dark')}
        className={`relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full ${
          isDark ? 'text-accent-fg' : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Moon
          className={`lk-theme-icon h-3.5 w-3.5 shrink-0 ${
            isDark ? 'scale-100 rotate-0' : 'scale-90 rotate-25'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
