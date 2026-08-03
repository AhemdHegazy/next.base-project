import { act, create } from 'react-test-renderer';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { UiConfigContext } from '@/contexts/UiConfigContext';
import { useEnglishFields } from './useEnglishFields';

/** Renders the hook under a fixed context value and returns what it produced. */
function readHook(englishEnabled: boolean) {
  let captured: ReturnType<typeof useEnglishFields> | undefined;

  function Probe() {
    captured = useEnglishFields();
    return null;
  }

  act(() => {
    create(
      createElement(
        UiConfigContext.Provider,
        { value: { englishEnabled, setEnglishEnabled: () => {} } },
        createElement(Probe),
      ),
    );
  });

  return captured!;
}

describe('useEnglishFields', () => {
  it('keeps the (عربي) qualifier and a two-column grid when English is on', () => {
    const { enabled, arLabel, pairGrid } = readHook(true);

    expect(enabled).toBe(true);
    expect(arLabel('العنوان')).toBe('العنوان (عربي)');
    expect(pairGrid).toContain('grid-cols-2');
  });

  it('drops the qualifier and collapses to one column when English is off', () => {
    const { enabled, arLabel, pairGrid } = readHook(false);

    expect(enabled).toBe(false);
    expect(arLabel('العنوان')).toBe('العنوان');
    expect(pairGrid).toContain('grid-cols-1');
    expect(pairGrid).not.toContain('grid-cols-2');
  });

  it('falls back to showing English when no provider is mounted', () => {
    let captured: ReturnType<typeof useEnglishFields> | undefined;

    function Probe() {
      captured = useEnglishFields();
      return null;
    }

    act(() => { create(createElement(Probe)); });

    expect(captured!.enabled).toBe(true);
  });
});
