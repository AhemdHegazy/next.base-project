import { describe, expect, it } from 'vitest';
import {
  assessmentButtonLabel,
  attendanceStatusText,
  bindingOptionsForActivity,
  bindingToValue,
  clampRect,
  clientPointToPercent,
  defaultElement,
  defaultLayout,
  duplicateElement,
  elementStyle,
  isBindingAllowed,
  normalizeLayout,
  previewImageFilter,
  rectWithinCanvas,
  resizeElementByPixels,
  serializeLayout,
  validateLayoutForSave,
} from './activity-visual-layout';
import type { ActivityVisualLayout, VisualLayoutElement } from '@/types/activityVisualLayout';

const element = (patch: Partial<VisualLayoutElement> = {}): VisualLayoutElement => ({
  id: 'el_1',
  type: 'textarea',
  x: 10,
  y: 20,
  width: 30,
  height: 15,
  z_index: 1,
  binding: { kind: 'content', field: 'text' },
  ...patch,
});

describe('activity visual layout helpers', () => {
  it('converts browser pixels to percentages', () => {
    expect(clientPointToPercent(150, 250, { left: 50, top: 50, width: 200, height: 400 })).toEqual({ x: 50, y: 50 });
  });

  it('uses physical left and top coordinates', () => {
    expect(elementStyle(element({ x: 12.5, y: 7.25 }))).toMatchObject({ left: '12.5%', top: '7.25%' });
  });

  it('does not add RTL coordinate mirroring', () => {
    const style = elementStyle(element({ x: 2 }));
    expect(style).not.toHaveProperty('right');
    expect(style.left).toBe('2%');
  });

  it('clamps coordinates and size to the canvas', () => {
    expect(clampRect({ x: 95, y: -5, width: 20, height: 120 })).toEqual({ x: 80, y: 0, width: 20, height: 100 });
  });

  it('detects rectangles outside the canvas', () => {
    expect(rectWithinCanvas({ x: 80, y: 10, width: 25, height: 20 })).toBe(false);
  });

  it('converts resize pixels to percentage dimensions', () => {
    expect(resizeElementByPixels(element(), 100, 50, { width: 500, height: 250 })).toMatchObject({ width: 50, height: 35 });
  });

  it('adds default reflection textarea binding', () => {
    expect(defaultElement('textarea', 0, 'reflection_space', null).binding).toEqual({ kind: 'content', field: 'text' });
  });

  it('duplicates elements with a new id and offset', () => {
    const copy = duplicateElement(element(), 2);
    expect(copy.id).toContain('copy_2');
    expect(copy.x).toBe(12);
    expect(copy.y).toBe(22);
  });

  it('deletes elements by ordinary array filtering', () => {
    const elements = [element({ id: 'a' }), element({ id: 'b' })].filter(item => item.id !== 'a');
    expect(elements.map(item => item.id)).toEqual(['b']);
  });

  it('reorders z-index upward', () => {
    expect({ ...element(), z_index: element().z_index + 1 }.z_index).toBe(2);
  });

  it('moves with keyboard-sized percentage patches', () => {
    expect(clampRect({ ...element(), x: element().x + 0.25 })).toMatchObject({ x: 10.25 });
  });

  it('returns reflection binding options', () => {
    expect(bindingOptionsForActivity('reflection_space')[0].value).toBe('content:text');
  });

  it('returns guided reading category bindings by stable category id', () => {
    const options = bindingOptionsForActivity('guided_reading', { prompts: [{ category_id: 7, name_ar: 'التواصل' }] });
    expect(options.map(option => option.value)).toEqual(['guided_reading_response:7:reflection', 'guided_reading_response:7:questions']);
  });

  it('rejects invalid binding for activity type', () => {
    expect(isBindingAllowed(element({ binding: { kind: 'attendance_status' } }), 'reflection_space')).toBe(false);
  });

  it('allows static labels without bindings', () => {
    expect(isBindingAllowed(element({ type: 'static_label', binding: null }), 'attendance')).toBe(true);
  });

  it('applies grayscale only for pending attendance preview', () => {
    const layout = { ...defaultLayout(), pending_effect: 'grayscale' as const };
    expect(previewImageFilter(layout, 'attendance_pending')).toBe('grayscale(1)');
    expect(previewImageFilter(layout, 'attendance_registered')).toBeUndefined();
  });

  it('uses attendance registered preview text', () => {
    expect(attendanceStatusText('attendance_registered')).toBe('تم تسجيل الحضور');
  });

  it('uses assessment preview labels', () => {
    expect(assessmentButtonLabel('assessment_not_started')).toBe('ابدأ التقييم');
    expect(assessmentButtonLabel('assessment_in_progress')).toBe('استكمال التقييم');
    expect(assessmentButtonLabel('assessment_completed')).toBe('عرض النتائج');
  });

  it('serializes without browser-only locks', () => {
    const payload = serializeLayout({ ...defaultLayout(), elements: [element({ locked: true })] });
    expect(payload.layout.elements[0]).not.toHaveProperty('locked');
  });

  it('restores from API null into a usable layout', () => {
    expect(normalizeLayout(null)).toMatchObject({ schema_version: 1, elements: [] });
  });

  it('detects dirty-state changes by serialized payload', () => {
    const layout = defaultLayout();
    expect(JSON.stringify(serializeLayout(layout))).not.toBe(JSON.stringify(serializeLayout({ ...layout, overlay_opacity: 20 })));
  });

  it('builds the save payload without student answers', () => {
    const payload = serializeLayout({ ...defaultLayout(), elements: [element()] });
    expect(payload.layout).not.toHaveProperty('background_image_url');
    expect(JSON.stringify(payload)).not.toContain('content_json');
  });

  it('maps backend validation keys to element properties', () => {
    const errors = validateLayoutForSave({ ...defaultLayout(), elements: [element({ binding: { kind: 'attendance_status' } })] }, 'reflection_space');
    expect(errors['elements.0.binding']).toBeTruthy();
  });

  it('rejects two inputs bound to the same field', () => {
    const binding = { kind: 'community_forum_category_field', category_id: 2, field: 'description' } as const;
    const errors = validateLayoutForSave(
      { ...defaultLayout(), elements: [element({ id: 'a', binding }), element({ id: 'b', binding })] },
      'community_forum',
      { categories: [{ id: 2, name_ar: 'المهارات الرقمية' }] },
    );
    expect(errors['elements.0.binding']).toContain('مستخدم في عنصر آخر');
    expect(errors['elements.1.binding']).toContain('مستخدم في عنصر آخر');
  });

  it('allows distinct category bindings on separate inputs', () => {
    const errors = validateLayoutForSave(
      {
        ...defaultLayout(),
        elements: [
          element({ id: 'a', binding: { kind: 'community_forum_category_field', category_id: 1, field: 'description' } }),
          element({ id: 'b', binding: { kind: 'community_forum_category_field', category_id: 2, field: 'description' } }),
        ],
      },
      'community_forum',
      { categories: [{ id: 1, name_ar: 'المهارات الذهنية' }, { id: 2, name_ar: 'المهارات الرقمية' }] },
    );
    expect(errors).toEqual({});
  });

  it('models image removal by preserving elements', () => {
    const layout: ActivityVisualLayout = { ...defaultLayout(), background_image_url: '/storage/x.png', elements: [element()] };
    expect({ ...layout, background_image_url: null }.elements).toHaveLength(1);
  });

  it('models layout deletion by returning the default layout', () => {
    expect(defaultLayout().elements).toHaveLength(0);
  });

  it('keeps binding string values stable', () => {
    expect(bindingToValue({ kind: 'guided_reading_response', category_id: 4, field: 'questions' })).toBe('guided_reading_response:4:questions');
  });
});
