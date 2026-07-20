import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveActivity, type ActivityComponentProps } from '@/components/journey/activityRegistry';
import ReflectionStep from './ReflectionStep';
import ReflectionSpaceStep from './ReflectionSpaceStep';
import type { ReflectionValue } from './reflectionTypes';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

function props(over: Partial<ActivityComponentProps<ReflectionValue>> = {}): ActivityComponentProps<ReflectionValue> {
  return {
    config: {},
    value: { text: '' },
    status: 'not_started',
    readOnly: false,
    onSave: vi.fn(async () => {}),
    ...over,
  };
}

async function tick(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
  });
}

function textareas(renderer: ReactTestRenderer) {
  return renderer.root.findAllByType('textarea');
}

function buttons(renderer: ReactTestRenderer) {
  return renderer.root.findAllByType('button');
}

describe('Wave B reflection registry entries', () => {
  it('resolve all three activity types and preserve the empty text payload', () => {
    for (const type of ['reflection', 'reflection_ambassador', 'reflection_space']) {
      const def = resolveActivity(type)!;

      expect(def).not.toBeNull();
      expect(def.emptyValue({})).toEqual({ text: '' });
      expect(def.emptyValue({})).not.toBe(def.emptyValue({}));
    }
  });

  it('keeps reflection subtype=space on the markdown reflection-space UI', () => {
    const def = resolveActivity('reflection')!;
    const html = renderToStaticMarkup(
      createElement(def.component, props({
        config: { subtype: 'space', prompt_ar: 'مساحة خاصة' },
        value: { text: '### عنوان' },
      })),
    );

    expect(html).toContain('نتائج القياس المهاري القبلي');
    expect(html).toContain('يمكنك استخدام');
  });

  it('uses explicit ambassador registration while preserving the same text contract', () => {
    const html = renderToStaticMarkup(
      createElement(resolveActivity('reflection_ambassador')!.component, props({
        config: { subtype: 'ambassador', prompt_ar: 'مجالس السفراء' },
      })),
    );

    expect(html).toContain('مجالس السفراء');
    expect(resolveActivity('reflection_ambassador')!.emptyValue({})).toEqual({ text: '' });
  });
});

describe('ReflectionStep autosave and submit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('autosaves edited text as a draft without saving the initial value', async () => {
    const onSave = vi.fn(async () => {});
    const renderer = create(<ReflectionStep {...props({ value: { text: 'loaded' }, onSave })} />);

    await tick(2500);
    expect(onSave).not.toHaveBeenCalled();

    act(() => {
      textareas(renderer)[0].props.onChange({ target: { value: 'updated draft text' } });
    });
    await tick(2000);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ text: 'updated draft text' }, { mode: 'draft' });
  });

  it('submits the latest value and cancels a pending draft debounce', async () => {
    const onSave = vi.fn(async () => {});
    const renderer = create(<ReflectionStep {...props({ onSave })} />);

    act(() => {
      textareas(renderer)[0].props.onChange({ target: { value: 'ready for final submit' } });
    });

    const submit = buttons(renderer).find((button) => button.props.children === 'إرسال للمراجعة')!;
    await act(async () => {
      await submit.props.onClick();
    });
    await tick(2500);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ text: 'ready for final submit' }, { mode: 'submit' });
  });

  it('keeps submitted and approved states read-only inside the component', () => {
    for (const status of ['submitted', 'approved'] as const) {
      const html = renderToStaticMarkup(
        createElement(ReflectionStep, props({
          status,
          readOnly: true,
          value: { text: 'submitted answer' },
        })),
      );

      expect(html).toContain('disabled=""');
      expect(html).not.toContain('تم الإرسال');
      expect(html).not.toContain('تم اعتماد النشاط');
      expect(html).not.toContain('درجتك');
    }
  });

  it('shows retry after autosave failure and retries the same payload', async () => {
    const onSave = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    const renderer = create(<ReflectionStep {...props({ onSave })} />);

    act(() => {
      textareas(renderer)[0].props.onChange({ target: { value: 'retryable draft text' } });
    });
    await tick(2000);

    expect(renderer.toJSON()).toMatchObject(expect.objectContaining({ type: 'div' }));
    const retry = buttons(renderer).find((button) => button.props.children === 'إعادة المحاولة')!;
    await act(async () => {
      await retry.props.onClick();
    });

    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith({ text: 'retryable draft text' }, { mode: 'draft' });
  });
});

describe('ReflectionSpaceStep markdown contract', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('preserves markdown text when autosaving and submitting', async () => {
    const onSave = vi.fn(async () => {});
    const renderer = create(<ReflectionSpaceStep {...props({ onSave })} />);
    const markdown = '## هدف\n- أثر واضح في المجتمع';

    act(() => {
      textareas(renderer)[0].props.onChange({ target: { value: markdown } });
    });
    await tick(2000);

    expect(onSave).toHaveBeenCalledWith({ text: markdown }, { mode: 'draft' });

    const submit = buttons(renderer).find((button) => button.props.children === 'إرسال للمراجعة')!;
    await act(async () => {
      await submit.props.onClick();
    });

    expect(onSave).toHaveBeenLastCalledWith({ text: markdown }, { mode: 'submit' });
  });

  it('renders approved markdown read-only without local status or grade chrome', () => {
    const html = renderToStaticMarkup(
      createElement(ReflectionSpaceStep, props({
        status: 'approved',
        readOnly: true,
        value: { text: '## رؤية' },
      })),
    );

    expect(html).toContain('رؤية');
    expect(html).not.toContain('إرسال للمراجعة');
    expect(html).not.toContain('تم اعتماد النشاط');
    expect(html).not.toContain('درجتك');
  });
});
