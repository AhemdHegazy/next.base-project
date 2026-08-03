import { useUiConfig } from '@/contexts/UiConfigContext';

/**
 * Everything a bilingual form needs to respond to the English-fields switch.
 *
 * When English is off there is only one language on screen, so the "(عربي)"
 * qualifier is noise — `arLabel` drops it — and the pair's grid collapses to a
 * single column, which is what gives the Arabic input its full width.
 */
export function useEnglishFields() {
  const { englishEnabled } = useUiConfig();

  return {
    enabled: englishEnabled,
    arLabel: (base: string) => (englishEnabled ? `${base} (عربي)` : base),
    pairGrid: englishEnabled ? 'grid grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4',
  };
}
