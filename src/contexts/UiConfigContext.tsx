import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { laravelGet } from '@/integrations/laravel/client';

interface UiConfigValue {
  /** Whether the English content inputs are shown across the platform. */
  englishEnabled: boolean;
  /** Lets the settings screen update every open page without a reload. */
  setEnglishEnabled: (value: boolean) => void;
}

const STORAGE_KEY = 'ui.english_fields_enabled';

/**
 * Defaulting to `true` rather than throwing keeps a component rendered outside
 * the provider (a test, an isolated harness) working as it does today.
 */
export const UiConfigContext = createContext<UiConfigValue>({
  englishEnabled: true,
  setEnglishEnabled: () => {},
});

function readCached(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

/**
 * Holds platform-wide UI config. The flag is read from `/public/site-config`
 * because that endpoint needs no auth — manager and teacher screens carry
 * bilingual inputs too, and the admin settings endpoint is admin-only.
 *
 * State is seeded from localStorage so forms don't render their English inputs
 * for one frame and then reflow to a single column once the fetch resolves.
 */
export function UiConfigProvider({ children }: { children: ReactNode }) {
  const [englishEnabled, setEnglishEnabledState] = useState<boolean>(readCached);

  const setEnglishEnabled = useCallback((value: boolean) => {
    setEnglishEnabledState(value);
    try { localStorage.setItem(STORAGE_KEY, String(value)); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    laravelGet<{ english_fields_enabled?: boolean }>('/public/site-config')
      .then(config => {
        if (typeof config?.english_fields_enabled === 'boolean') {
          setEnglishEnabled(config.english_fields_enabled);
        }
      })
      // A failed load leaves the cached value in place; a display setting is not
      // worth a toast on every page that can't reach the API.
      .catch(err => console.error(err));
  }, [setEnglishEnabled]);

  return (
    <UiConfigContext.Provider value={{ englishEnabled, setEnglishEnabled }}>
      {children}
    </UiConfigContext.Provider>
  );
}

export function useUiConfig() {
  return useContext(UiConfigContext);
}
