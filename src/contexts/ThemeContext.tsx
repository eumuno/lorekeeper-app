// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type Theme = 'light' | 'dark';
export type FontSizeScale = 'sm' | 'md' | 'lg' | 'xl';

const THEME_STORAGE_KEY = 'lorekeeper:theme';
const CONTRAST_STORAGE_KEY = 'lorekeeper:contrast';
const FONT_SIZE_STORAGE_KEY = 'lorekeeper:font-size';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  toggleHighContrast: () => void;
  fontSize: FontSizeScale;
  setFontSize: (scale: FontSizeScale) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getInitialTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Fallback to light mode by default
  }
  return 'light';
}

function getInitialHighContrast(): boolean {
  try {
    return window.localStorage.getItem(CONTRAST_STORAGE_KEY) === 'high';
  } catch {
    return false;
  }
}

function getInitialFontSize(): FontSizeScale {
  try {
    const stored = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (
      stored === 'sm' ||
      stored === 'md' ||
      stored === 'lg' ||
      stored === 'xl'
    ) {
      return stored;
    }
  } catch {
    // Fallback to default scale
  }
  return 'md';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [highContrast, setHighContrastState] = useState<boolean>(
    getInitialHighContrast
  );
  const [fontSize, setFontSizeState] = useState<FontSizeScale>(
    getInitialFontSize
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) {
      root.setAttribute('data-contrast', 'high');
    } else {
      root.removeAttribute('data-contrast');
    }
    try {
      window.localStorage.setItem(
        CONTRAST_STORAGE_KEY,
        highContrast ? 'high' : 'normal'
      );
    } catch {
      // Ignore storage errors
    }
  }, [highContrast]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-font-size', fontSize);
    try {
      window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, fontSize);
    } catch {
      // Ignore storage errors
    }
  }, [fontSize]);

  const themeSwitchTimerRef = useRef<number | null>(null);

  const triggerThemeTransition = useCallback(() => {
    const root = document.documentElement;
    if (themeSwitchTimerRef.current !== null) {
      window.clearTimeout(themeSwitchTimerRef.current);
    }
    root.classList.add('lk-theme-switching');
    themeSwitchTimerRef.current = window.setTimeout(() => {
      root.classList.remove('lk-theme-switching');
      themeSwitchTimerRef.current = null;
    }, 420);
  }, []);

  useEffect(() => {
    return () => {
      if (themeSwitchTimerRef.current !== null) {
        window.clearTimeout(themeSwitchTimerRef.current);
      }
      document.documentElement.classList.remove('lk-theme-switching');
    };
  }, []);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState((prev) => {
        if (prev !== next) {
          triggerThemeTransition();
        }
        return next;
      });
    },
    [triggerThemeTransition]
  );

  const toggleTheme = useCallback(() => {
    triggerThemeTransition();
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, [triggerThemeTransition]);

  const setHighContrast = useCallback((enabled: boolean) => {
    setHighContrastState(enabled);
  }, []);

  const toggleHighContrast = useCallback(() => {
    setHighContrastState((prev) => !prev);
  }, []);

  const setFontSize = useCallback((scale: FontSizeScale) => {
    setFontSizeState(scale);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      highContrast,
      setHighContrast,
      toggleHighContrast,
      fontSize,
      setFontSize,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      highContrast,
      setHighContrast,
      toggleHighContrast,
      fontSize,
      setFontSize,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
