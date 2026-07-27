/**
 * Docs language context.
 *
 * Holds the active docs language (`ar` default with RTL, toggle to `en`
 * LTR) and persists the choice to `localStorage`. This is docs-only UI
 * state (cross-page, not server-derived), so a small dedicated context is
 * the right shape — it intentionally does **not** touch the app's global
 * `react-i18next` setup, which stays English-first for the management
 * chrome.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { DocsLang } from '@/docs/lib/types';

const STORAGE_KEY = 'regd-docs-lang';
const DEFAULT_LANG: DocsLang = 'ar';

interface DocsLangContextValue {
  lang: DocsLang;
  dir: 'rtl' | 'ltr';
  setLang: (lang: DocsLang) => void;
  toggleLang: () => void;
}

const DocsLangContext = createContext<DocsLangContextValue | null>(null);

function readStoredLang(): DocsLang {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'ar' || raw === 'en') return raw;
  } catch {
    // localStorage unavailable — fall back to the default.
  }
  return DEFAULT_LANG;
}

export function DocsLangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<DocsLang>(readStoredLang);

  const setLang = useCallback((next: DocsLang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Silently ignore — non-critical.
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  // Keep the value stable across renders.
  const value = useMemo<DocsLangContextValue>(
    () => ({ lang, dir, setLang, toggleLang }),
    [lang, dir, setLang, toggleLang],
  );

  return <DocsLangContext.Provider value={value}>{children}</DocsLangContext.Provider>;
}

export function useDocsLang(): DocsLangContextValue {
  const ctx = useContext(DocsLangContext);
  if (!ctx) {
    throw new Error('useDocsLang must be used within a DocsLangProvider');
  }
  return ctx;
}
