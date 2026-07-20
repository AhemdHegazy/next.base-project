import { useEffect, useRef, useState } from 'react';

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Debounced draft autosave.
 *
 * Serialises `value`; when it changes, calls `save` after `delay` ms of quiet, so
 * the last edit in a burst wins and a rapid typer produces one save, not many.
 * The initial value is never saved — only genuine edits are. Disable it (via
 * `enabled: false`) once a step is read-only so a submitted/approved answer is
 * never re-drafted.
 */
export function useAutosaveDraft<V>(
  value: V,
  save: (value: V) => Promise<void>,
  { enabled, delay = 2000 }: { enabled: boolean; delay?: number },
): AutosaveState {
  const [state, setState] = useState<AutosaveState>('idle');

  const serialized = JSON.stringify(value);
  const isFirst = useRef(true);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (!enabled) return;

    // Skip the value the component mounted with — only edits should autosave.
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setState('saving');
        await save(latest.current);
        setState('saved');
      } catch {
        setState('error');
      }
    }, delay);

    return () => clearTimeout(timer);
    // `save` is intentionally excluded — callers pass a fresh closure each render;
    // depending on it would reset the debounce on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized, enabled, delay]);

  return state;
}
