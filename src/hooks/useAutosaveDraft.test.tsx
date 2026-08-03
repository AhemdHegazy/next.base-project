import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { createElement, useEffect } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAutosaveDraft, type AutosaveResult } from './useAutosaveDraft';
import KnowledgeMapStep from '@/components/journey/steps/KnowledgeMapStep';
import type { KnowledgeMapContent } from '@/components/journey/steps/KnowledgeMapContentView';

interface Deferred<T = void> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface HarnessProps<T> {
  value: T;
  save: (value: T) => Promise<void>;
  enabled?: boolean;
  delay?: number;
  serializer?: (value: T) => string;
  onResult: (result: AutosaveResult) => void;
}

function Harness<T>({
  value,
  save,
  enabled = true,
  delay = 1000,
  serializer,
  onResult,
}: HarnessProps<T>) {
  const result = useAutosaveDraft(value, save, { enabled, delay, serializer });

  useEffect(() => {
    onResult(result);
  }, [onResult, result]);

  return null;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function tick(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
  });
}

describe('useAutosaveDraft', () => {
  let renderer: ReactTestRenderer | null;
  let latest: AutosaveResult;
  let save: Mock<(value: { text: string }) => Promise<void>>;

  const render = (props: Partial<HarnessProps<{ text: string }>> & { value: { text: string } }) => {
    const allProps: HarnessProps<{ text: string }> = {
      save,
      enabled: true,
      delay: 1000,
      onResult: (result) => { latest = result; },
      ...props,
    };

    act(() => {
      if (renderer) renderer.update(<Harness {...allProps} />);
      else renderer = create(<Harness {...allProps} />);
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-20T12:00:00Z'));
    renderer = null;
    latest = undefined as unknown as AutosaveResult;
    save = vi.fn(async () => {});
  });

  afterEach(() => {
    if (renderer) {
      act(() => renderer?.unmount());
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not save the initial value', async () => {
    render({ value: { text: 'loaded' } });
    await tick(1500);

    expect(save).not.toHaveBeenCalled();
    expect(latest.status).toBe('idle');
  });

  it('saves a changed value after the debounce', async () => {
    render({ value: { text: 'loaded' } });
    render({ value: { text: 'edited' } });

    expect(latest.status).toBe('dirty');
    await tick(1000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ text: 'edited' });
    expect(latest.status).toBe('saved');
    expect(latest.lastSavedAt).toEqual(new Date('2026-07-20T12:00:01Z'));
  });

  it('does not save the same successfully saved value again', async () => {
    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);

    render({ value: { text: 'b' } });
    await tick(1000);

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('rapid edits save the latest value only', async () => {
    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(500);
    render({ value: { text: 'c' } });
    await tick(500);

    expect(save).not.toHaveBeenCalled();
    await tick(500);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ text: 'c' });
  });

  it('queues the latest edit while a save is active', async () => {
    const first = deferred();
    const second = deferred();
    save = vi.fn()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);
    render({ value: { text: 'c' } });

    expect(save).toHaveBeenCalledTimes(1);
    expect(latest.isSaving).toBe(true);
    expect(latest.hasPendingSave).toBe(true);

    await act(async () => {
      first.resolve();
      await first.promise;
      await Promise.resolve();
    });

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ text: 'c' });
  });

  it('does not let a stale request mark newer content as saved', async () => {
    const first = deferred();
    const second = deferred();
    save = vi.fn()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);
    render({ value: { text: 'c' } });

    await act(async () => {
      first.resolve();
      await first.promise;
      await Promise.resolve();
    });

    expect(latest.status).toBe('saving');
    expect(latest.isDirty).toBe(true);
    expect(save).toHaveBeenLastCalledWith({ text: 'c' });

    await act(async () => {
      second.resolve();
      await second.promise;
      await Promise.resolve();
    });
  });

  it('saveNow flushes immediately', async () => {
    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });

    await act(async () => {
      await latest.saveNow();
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ text: 'b' });
    expect(latest.status).toBe('saved');
  });

  it('retry saves the latest failed value', async () => {
    save = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);

    expect(latest.status).toBe('error');

    await act(async () => {
      await latest.retry();
    });

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ text: 'b' });
    expect(latest.status).toBe('saved');
  });

  it('tracks the first error without retrying forever', async () => {
    save = vi.fn().mockRejectedValue(new Error('offline'));

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);
    await tick(5000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(latest.status).toBe('error');
    expect(latest.consecutiveFailures).toBe(1);
    expect(latest.error).toBeInstanceOf(Error);
  });

  it('exposes a second consecutive failure', async () => {
    save = vi.fn().mockRejectedValue(new Error('offline'));

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);

    await act(async () => {
      await latest.retry();
    });

    expect(save).toHaveBeenCalledTimes(2);
    expect(latest.consecutiveFailures).toBe(2);
    expect(latest.status).toBe('error');
  });

  it('resets failures after a successful save', async () => {
    save = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);
    await act(async () => {
      await latest.retry();
    });

    expect(latest.consecutiveFailures).toBe(0);
    expect(latest.error).toBeNull();
    expect(latest.status).toBe('saved');
  });

  it('disabling cancels a pending timer', async () => {
    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    render({ value: { text: 'b' }, enabled: false });
    await tick(1000);

    expect(save).not.toHaveBeenCalled();
    expect(latest.hasPendingSave).toBe(false);
  });

  it('a submitted/read-only transition prevents a late draft', async () => {
    render({ value: { text: 'draft' } });
    render({ value: { text: 'ready' } });
    latest.cancel();
    render({ value: { text: 'ready' }, enabled: false });
    await tick(1000);

    expect(save).not.toHaveBeenCalled();
    expect(latest.isDirty).toBe(false);
  });

  it('adds beforeunload only while dirty', async () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    vi.stubGlobal('window', { addEventListener, removeEventListener });

    render({ value: { text: 'a' } });
    expect(addEventListener).not.toHaveBeenCalledWith('beforeunload', expect.any(Function));

    render({ value: { text: 'b' } });
    await flush();
    expect(addEventListener).toHaveBeenCalledWith('beforeunload', expect.any(Function));
  });

  it('removes beforeunload after save', async () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    vi.stubGlobal('window', { addEventListener, removeEventListener });

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);

    expect(removeEventListener).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    expect(latest.isDirty).toBe(false);
  });

  it('does not update state after unmount', async () => {
    const first = deferred();
    save = vi.fn(() => first.promise);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render({ value: { text: 'a' } });
    render({ value: { text: 'b' } });
    await tick(1000);

    act(() => renderer?.unmount());
    renderer = null;

    await act(async () => {
      first.resolve();
      await first.promise;
      await Promise.resolve();
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('uses deterministic serialization for JSON-compatible objects', async () => {
    const objectSave = vi.fn(async (_value: { nested: Record<string, number> }) => {});
    let objectResult!: AutosaveResult;

    act(() => {
      renderer = create(
        <Harness
          value={{ nested: { a: 1, b: 2 } }}
          save={objectSave}
          onResult={(result) => { objectResult = result; }}
        />,
      );
    });
    act(() => {
      renderer?.update(
        <Harness
          value={{ nested: { b: 2, a: 1 } }}
          save={objectSave}
          onResult={(result) => { objectResult = result; }}
        />,
      );
    });
    await tick(1000);

    expect(objectSave).not.toHaveBeenCalled();
    expect(objectResult.status).toBe('idle');
  });

  it('keeps KnowledgeMap compatible with the autosave contract during render', () => {
    const onSave = vi.fn(async () => {});
    const emptyValue: KnowledgeMapContent = {
      expectations: '',
      skill_id: null,
      definition_and_goal: '',
      related_value_id: null,
      governing_principles: '',
      mature_behaviors: '',
      applied_contexts: [],
      improvement_after_applying: '',
    };

    const html = renderToStaticMarkup(
      createElement(KnowledgeMapStep, {
        config: {
          skills: [{ id: 1, name_ar: 'التواصل' }],
          related_values: [],
          applied_contexts: ['اجتماعية'],
        },
        value: emptyValue,
        status: 'not_started',
        readOnly: false,
        onSave,
      }),
    );

    expect(html).toContain('يُحفظ تلقائياً أثناء الكتابة');
    // The sheet opens on its first slide, so submitting is a slide away.
    expect(html).toContain('التالي');
    expect(onSave).not.toHaveBeenCalled();
  });
});
