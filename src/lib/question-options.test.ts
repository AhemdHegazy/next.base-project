import { describe, it, expect } from 'vitest';
import {
  DEFAULT_BLANK_OPTIONS,
  inheritedToFormOptions,
  initialOwnOptions,
  type InheritedOption,
} from './question-options';

/** The ten rows DefaultAssessmentOptions seeds, deliberately out of order. */
const scale: InheritedOption[] = [
  { id: 6, text_ar: 'دائمًا', text_en: 'Always', weight: 1, type: 'negative', order: 1 },
  { id: 2, text_ar: 'غالبًا', text_en: 'Often', weight: 4, type: 'positive', order: 2 },
  { id: 1, text_ar: 'دائمًا', text_en: 'Always', weight: 5, type: 'positive', order: 1 },
  { id: 7, text_ar: 'غالبًا', text_en: 'Often', weight: 2, type: 'negative', order: 2 },
  { id: 3, text_ar: 'أحيانًا', text_en: 'Sometimes', weight: 3, type: 'positive', order: 3 },
];

describe('inheritedToFormOptions', () => {
  it('groups positive before negative, each by order', () => {
    const result = inheritedToFormOptions(scale);

    expect(result.map((o) => `${o.type}:${o.text_ar}`)).toEqual([
      'positive:دائمًا',
      'positive:غالبًا',
      'positive:أحيانًا',
      'negative:دائمًا',
      'negative:غالبًا',
    ]);
  });

  it('carries the text, weight and type across', () => {
    const [first] = inheritedToFormOptions(scale);

    expect(first).toEqual({
      text_ar: 'دائمًا', text_en: 'Always', weight: 5, type: 'positive',
    });
  });

  it('substitutes an empty string for a missing english label', () => {
    const [only] = inheritedToFormOptions([
      { id: 1, text_ar: 'دائمًا', weight: 5, type: 'positive', order: 1 },
    ]);

    // The editor binds text_en to a controlled <Input>; undefined would make it
    // uncontrolled and React would warn on the first keystroke.
    expect(only.text_en).toBe('');
  });

  it('returns an empty list for an empty scale', () => {
    expect(inheritedToFormOptions([])).toEqual([]);
  });

  it('does not alias the source rows', () => {
    const result = inheritedToFormOptions(scale);
    result[0].text_ar = 'مُعدّل';

    expect(scale.find((o) => o.id === 1)?.text_ar).toBe('دائمًا');
  });
});

describe('DEFAULT_BLANK_OPTIONS', () => {
  it('is five positive rows weighted 5 down to 1', () => {
    expect(DEFAULT_BLANK_OPTIONS()).toEqual([
      { text_ar: '', text_en: '', weight: 5, type: 'positive' },
      { text_ar: '', text_en: '', weight: 4, type: 'positive' },
      { text_ar: '', text_en: '', weight: 3, type: 'positive' },
      { text_ar: '', text_en: '', weight: 2, type: 'positive' },
      { text_ar: '', text_en: '', weight: 1, type: 'positive' },
    ]);
  });

  it('hands out a fresh array each call', () => {
    // A shared module-level array would let one dialog's edits leak into the
    // next one opened.
    const first = DEFAULT_BLANK_OPTIONS();
    first[0].text_ar = 'مُعدّل';

    expect(DEFAULT_BLANK_OPTIONS()[0].text_ar).toBe('');
  });
});

describe('initialOwnOptions', () => {
  it('is off when creating against an inherited scale', () => {
    expect(initialOwnOptions(0, 10)).toBe(false);
  });

  it('is on when creating with nothing to inherit', () => {
    // Nothing to fall back to, so the question must carry its own options.
    expect(initialOwnOptions(0, 0)).toBe(true);
  });

  it('is on when editing a question that has its own options', () => {
    expect(initialOwnOptions(5, 10)).toBe(true);
  });

  it('is off when editing a question that inherits', () => {
    expect(initialOwnOptions(0, 10)).toBe(false);
  });
});
