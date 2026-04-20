/**
 * Theme context — manages light/dark mode and accent color.
 *
 * Three mode options: "light", "dark", "system" (follows OS).
 * Six accent presets: teal (brand default), blue, purple, green, amber, rose.
 *
 * State is persisted to `localStorage("regd-theme")` and applied to
 * `<html>` as a `.dark` class + `data-accent` attribute. The inline
 * script in `index.html` reads the same key synchronously on load so
 * there's no flash of the wrong theme before React mounts.
 *
 * All shadcn/ui components consume CSS variables from `src/index.css`
 * and react to the class/attribute changes automatically — no per-
 * component dark-mode wiring needed.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'teal' | 'blue' | 'brown' | 'green' | 'amber' | 'rose';

interface ThemeContextValue {
  mode: ThemeMode;
  accent: AccentColor;
  /** The mode actually in effect — 'system' is resolved to 'light' or 'dark'. */
  resolvedMode: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentColor) => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'regd-theme';

const THEME_COLOR_LIGHT = '#42637a';
const THEME_COLOR_DARK = '#0f1117';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getOsPreference(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStorage(): { mode: ThemeMode; accent: AccentColor } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode: (['light', 'dark', 'system'].includes(parsed.mode) ? parsed.mode : 'system') as ThemeMode,
        accent: (['teal', 'blue', 'brown', 'green', 'amber', 'rose'].includes(parsed.accent)
          ? parsed.accent
          : 'teal') as AccentColor,
      };
    }
  } catch {
    // localStorage unavailable (incognito, disabled, etc.)
  }
  return { mode: 'system', accent: 'teal' };
}

function writeStorage(mode: ThemeMode, accent: AccentColor) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, accent }));
  } catch {
    // Silently ignore — non-critical.
  }
}

function applyToDocument(resolved: 'light' | 'dark', accent: AccentColor) {
  const doc = document.documentElement;

  // Mode
  doc.classList.toggle('dark', resolved === 'dark');

  // Accent — 'teal' is the CSS default so we remove the attribute
  // entirely to let the base `:root` / `.dark` rules apply.
  if (accent === 'teal') {
    doc.removeAttribute('data-accent');
  } else {
    doc.setAttribute('data-accent', accent);
  }

  // Browser chrome color
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const stored = useMemo(readStorage, []);

  const [mode, setModeState] = useState<ThemeMode>(stored.mode);
  const [accent, setAccentState] = useState<AccentColor>(stored.accent);
  const [osPreference, setOsPreference] = useState<'light' | 'dark'>(getOsPreference);

  const resolvedMode: 'light' | 'dark' = mode === 'system' ? osPreference : mode;

  // Apply to DOM whenever resolved mode or accent changes.
  useEffect(() => {
    applyToDocument(resolvedMode, accent);
  }, [resolvedMode, accent]);

  // Listen for OS preference changes (only matters when mode === 'system').
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setOsPreference(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    writeStorage(next, accent);
  }, [accent]);

  const setAccent = useCallback((next: AccentColor) => {
    setAccentState(next);
    writeStorage(mode, next);
  }, [mode]);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, accent, resolvedMode, setMode, setAccent }),
    [mode, accent, resolvedMode, setMode, setAccent],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
