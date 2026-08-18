import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  activityRegistry,
  isMigratedActivityType,
  resolveActivity,
  type ActivityComponentProps,
} from './activityRegistry';

/**
 * Wave A (T11): the six display-only activity types on the unified contract.
 *
 * The render assertions use `renderToStaticMarkup` rather than a DOM testing
 * stack — the project has none, and installing one was out of scope. It suits
 * the question being asked exactly: it runs the component body but not its
 * effects, which is precisely "during render", and it keeps these components'
 * `useEffect` fetches from firing in a unit test.
 */

const WAVE_A = [
  'attendance',
  'attendance_workshop',
  'passport',
  'badge',
  'progress_report',
  'nominations_view',
  'final_report',
] as const;

const WAVE_B = [
  'reflection',
  'reflection_ambassador',
  'reflection_space',
] as const;

/** Types deliberately left on the legacy switch after Wave B. */
const STILL_LEGACY = [
  'guided_reading',
  'community_forum',
  'compass',
  'skill_plan',
  'assessment',
  'assessment_pre',
  'assessment_post',
];

function props(over: Partial<ActivityComponentProps> = {}): ActivityComponentProps {
  return {
    config: {},
    value: {},
    status: 'not_started',
    readOnly: false,
    onSave: vi.fn(async () => {}),
    ...over,
  };
}

describe('the Wave A registry entries', () => {
  it('resolves every Wave A type to a component', () => {
    for (const type of WAVE_A) {
      const def = resolveActivity(type);
      expect(def, type).not.toBeNull();
      expect(typeof def!.component, type).toBe('function');
      expect(typeof def!.emptyValue, type).toBe('function');
    }
  });

  it('gives passport and badge the same component — they differ by config alone', () => {
    expect(resolveActivity('passport')!.component).toBe(resolveActivity('badge')!.component);
  });

  it('resolves every Wave B reflection type to a component', () => {
    for (const type of WAVE_B) {
      const def = resolveActivity(type);
      expect(def, type).not.toBeNull();
      expect(typeof def!.component, type).toBe('function');
      expect(def!.emptyValue({}), type).toEqual({ text: '' });
    }
  });

  it('leaves every type outside the completed waves unregistered', () => {
    for (const type of STILL_LEGACY) {
      expect(resolveActivity(type), type).toBeNull();
    }
  });

  it('resolves an unknown type to null, so the renderer can fall back', () => {
    expect(resolveActivity('a_type_that_does_not_exist')).toBeNull();
    expect(resolveActivity('')).toBeNull();
  });
});

describe('emptyValue', () => {
  it('is stable: the same config always yields a deeply equal answer', () => {
    for (const type of WAVE_A) {
      const { emptyValue } = resolveActivity(type)!;
      expect(emptyValue({}), type).toEqual(emptyValue({}));
      expect(emptyValue({ document_kind: 'passport' }), type).toEqual(emptyValue({}));
    }
  });

  it('is an empty object for the display-only types — never invented content', () => {
    for (const type of WAVE_A) {
      expect(resolveActivity(type)!.emptyValue({}), type).toEqual({});
    }
  });

  it('hands out a fresh object each call, so two activities cannot share one', () => {
    for (const type of WAVE_A) {
      const { emptyValue } = resolveActivity(type)!;
      const a = emptyValue({});
      const b = emptyValue({});

      expect(a, type).not.toBe(b);

      (a as Record<string, unknown>).touched = true;
      expect(b, type).toEqual({});
    }
  });

  it('does not mutate the config it is given', () => {
    const config = Object.freeze({ document_kind: 'passport', facilitator_options_ar: ['حضر'] });

    for (const type of WAVE_A) {
      expect(() => resolveActivity(type)!.emptyValue(config), type).not.toThrow();
      expect(config, type).toEqual({ document_kind: 'passport', facilitator_options_ar: ['حضر'] });
    }
  });
});

describe('display-only components', () => {
  it('never call onSave while rendering', () => {
    for (const type of WAVE_A) {
      const { component, emptyValue } = resolveActivity(type)!;
      const onSave = vi.fn(async () => {});

      // Both sides of every status branch these components switch on.
      for (const status of ['not_started', 'in_progress', 'submitted', 'approved'] as const) {
        renderToStaticMarkup(
          createElement(component, props({
            config: type === 'passport' ? { document_kind: 'passport' } : { document_kind: 'badge' },
            value: emptyValue({}),
            status,
            readOnly: status === 'submitted' || status === 'approved',
            onSave,
          })),
        );
      }

      expect(onSave, type).not.toHaveBeenCalled();
    }
  });

  it('render no save or submit control', () => {
    for (const type of WAVE_A) {
      const { component } = resolveActivity(type)!;
      const html = renderToStaticMarkup(
        createElement(component, props({ config: { document_kind: 'badge' }, status: 'approved' })),
      );

      expect(html, type).not.toMatch(/إرسال للمراجعة|حفظ كمسودة|<button[^>]*type="submit"/);
    }
  });
});

describe('passport vs badge presentation', () => {
  const render = (document_kind: string, status: ActivityComponentProps['status']) =>
    renderToStaticMarkup(
      createElement(resolveActivity(document_kind === 'passport' ? 'passport' : 'badge')!.component,
        props({ config: { document_kind }, status })),
    );

  it('titles each document from config, not from its activity type', () => {
    expect(render('badge', 'not_started')).toContain('شارة التحفيز');
    expect(render('badge', 'not_started')).not.toContain('جواز المعرفة المهاري');
  });

  it('shows the badge as pending until it is approved, then as issued', () => {
    expect(render('badge', 'not_started')).toContain('سيتم الإصدار تلقائياً عند اكتمال الأنشطة');
    expect(render('badge', 'approved')).toContain('تم الإصدار');
  });

  it('shows the passport as pending with its own wording', () => {
    const html = render('passport', 'not_started');

    expect(html).toContain('جواز المعرفة المهاري');
    expect(html).toContain('سيتم إصدار جوازك تلقائياً عند اكتمال الرحلة');
  });

  it('never shows the badge card for an unissued passport', () => {
    expect(render('passport', 'not_started')).not.toContain('شارة التحفيز');
  });
});

describe('isMigratedActivityType', () => {
  it('routes every Wave A type through ActivityRenderer', () => {
    for (const type of WAVE_A) {
      expect(isMigratedActivityType(type), type).toBe(true);
    }
  });

  it('keeps knowledge_map, migrated before this wave, on the same path', () => {
    expect(isMigratedActivityType('knowledge_map')).toBe(true);
  });

  it('leaves every other type on the legacy switch', () => {
    for (const type of STILL_LEGACY) {
      expect(isMigratedActivityType(type), type).toBe(false);
    }
  });

  it('agrees with the registry exactly — there is no second list', () => {
    expect(Object.keys(activityRegistry).every(isMigratedActivityType)).toBe(true);
    expect(isMigratedActivityType('not_a_type')).toBe(false);
  });
});
