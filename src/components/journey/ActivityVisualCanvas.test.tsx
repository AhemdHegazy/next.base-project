import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActivityVisualCanvas } from './ActivityVisualCanvas';
import { shouldRenderVisualActivity } from '@/lib/activity-visual-layout';
import type { ActivityVisualLayout } from '@/types/activityVisualLayout';

const layout: ActivityVisualLayout = {
  schema_version: 1,
  background_image_url: '/storage/journey/activity-visuals/26/bg.png',
  aspect_ratio: 1.7778,
  image_fit: 'cover',
  pending_effect: 'grayscale',
  overlay_opacity: 0,
  settings: {},
  elements: [
    {
      id: 'status_1',
      type: 'attendance_status',
      x: 42.5,
      y: 80,
      width: 22,
      height: 8,
      z_index: 5,
      binding: { kind: 'attendance_status' },
      accessible_label_ar: 'حالة الحضور',
      text_align: 'center',
      font_size: 18,
      style: { background_color: '#ffffff', color: '#111827' },
    },
  ],
};

describe('ActivityVisualCanvas attendance runtime', () => {
  it('renders uploaded attendance artwork with grayscale before registration', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout,
      activityType: 'attendance',
      status: 'not_started',
    }));

    expect(html).toContain('/storage/journey/activity-visuals/26/bg.png');
    expect(html).toContain('grayscale(1)');
    expect(html).toContain('لم يتم تسجيل الحضور');
  });

  it('removes grayscale after attendance approval', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout,
      activityType: 'attendance',
      status: 'approved',
    }));

    expect(html).not.toContain('grayscale(1)');
    expect(html).toContain('تم تسجيل الحضور');
  });

  it('uses physical left and top percentage coordinates', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout,
      activityType: 'attendance',
      status: 'not_started',
    }));

    expect(html).toContain('left:42.5%');
    expect(html).toContain('top:80%');
    expect(html).not.toContain('right:42.5%');
  });

  it('only opts into runtime visuals for supported activity layouts', () => {
    expect(shouldRenderVisualActivity('attendance', layout)).toBe(true);
    expect(shouldRenderVisualActivity('assessment_pre', layout)).toBe(true);
    expect(shouldRenderVisualActivity('assessment_post', layout)).toBe(true);
    expect(shouldRenderVisualActivity('reflection_space', layout)).toBe(true);
    expect(shouldRenderVisualActivity('guided_reading', layout)).toBe(true);
    expect(shouldRenderVisualActivity('attendance', { ...layout, background_image_url: null })).toBe(false);
  });
});

describe('ActivityVisualCanvas assessment runtime', () => {
  const assessmentLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    elements: [
      {
        id: 'assessment_action_1',
        type: 'assessment_action',
        x: 40,
        y: 82,
        width: 24,
        height: 8,
        z_index: 3,
        binding: { kind: 'assessment_action' },
        accessible_label_ar: 'إجراء التقييم',
        text_align: 'center',
        font_size: 18,
        style: { background_color: '#2f8f89', color: '#ffffff' },
      },
    ],
  };

  it('renders the placed assessment button on the visual design page', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: assessmentLayout,
      activityType: 'assessment_pre',
      status: 'not_started',
      assessmentAction: { state: 'assessment_not_started', onClick: () => {} },
    }));

    expect(html).toContain('/storage/journey/activity-visuals/26/bg.png');
    expect(html).toContain('ابدأ التقييم');
    expect(html).toContain('left:40%');
    expect(html).not.toContain('تم تسجيل الحضور');
  });

  it('uses resume and results labels from assessment state', () => {
    const resumeHtml = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: assessmentLayout,
      activityType: 'assessment_post',
      status: 'not_started',
      assessmentAction: { state: 'assessment_in_progress', onClick: () => {} },
    }));
    const resultsHtml = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: assessmentLayout,
      activityType: 'assessment_post',
      status: 'submitted',
      assessmentAction: { state: 'assessment_completed', onClick: () => {} },
    }));

    expect(resumeHtml).toContain('استكمال التقييم');
    expect(resultsHtml).toContain('عرض النتائج');
  });
});

describe('ActivityVisualCanvas reflection runtime', () => {
  const reflectionLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    elements: [
      {
        id: 'reflection_text_1',
        type: 'textarea',
        x: 44,
        y: 26,
        width: 28,
        height: 46,
        z_index: 4,
        binding: { kind: 'content', field: 'text' },
        placeholder_ar: 'اكتب هنا',
        accessible_label_ar: 'مساحة كتابة التأمل',
        text_align: 'right',
        font_size: 18,
        style: { background_color: '#ffffff', color: '#111827' },
      },
    ],
  };

  it('renders one positioned textarea over the reflection artwork', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: reflectionLayout,
      activityType: 'reflection_space',
      status: 'not_started',
      reflectionField: { value: 'نصي التأملي', onChange: () => {} },
    }));

    expect(html).toContain('/storage/journey/activity-visuals/26/bg.png');
    expect(html).toContain('<textarea');
    expect(html).toContain('نصي التأملي');
    expect(html).toContain('left:44%');
    expect(html).toContain('top:26%');
  });
});

describe('ActivityVisualCanvas guided-reading runtime', () => {
  const guidedReadingLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    elements: [
      {
        id: 'guided_reflection_1',
        type: 'textarea',
        x: 10,
        y: 20,
        width: 35,
        height: 22,
        z_index: 2,
        binding: { kind: 'guided_reading_response', category_id: 7, field: 'reflection' },
        placeholder_ar: 'تأملك في المجال',
        accessible_label_ar: 'تأملك في المجال',
      },
      {
        id: 'guided_questions_1',
        type: 'textarea',
        x: 55,
        y: 20,
        width: 35,
        height: 22,
        z_index: 3,
        binding: { kind: 'guided_reading_response', category_id: 7, field: 'questions' },
        placeholder_ar: 'أسئلتك واستفساراتك حول هذا المجال',
        accessible_label_ar: 'أسئلتك واستفساراتك حول هذا المجال',
      },
    ],
  };

  it('renders reflection and questions boxes for a guided-reading category', () => {
    const html = renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: guidedReadingLayout,
      activityType: 'guided_reading',
      status: 'not_started',
      guidedReadingFields: [
        { categoryId: 7, field: 'reflection', value: 'تأمل المجال', onChange: () => {} },
        { categoryId: 7, field: 'questions', value: 'سؤال المجال', onChange: () => {} },
      ],
    }));

    expect(html).toContain('تأمل المجال');
    expect(html).toContain('سؤال المجال');
    expect(html).toContain('left:10%');
    expect(html).toContain('left:55%');
  });
});

describe('ActivityVisualCanvas community forum runtime', () => {
  const communityLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    background_image_url: '/storage/journey/activity-visuals/33/expectations.png',
    settings: {
      pages: {
        analysis: {
          background_image_url: '/storage/journey/activity-visuals/33/analysis.png',
          aspect_ratio: 1.7778,
        },
      },
    },
    elements: [
      {
        id: 'community_expectations',
        page_key: 'expectations',
        type: 'textarea',
        x: 36,
        y: 24,
        width: 24,
        height: 52,
        z_index: 1,
        binding: { kind: 'community_forum_expectations' },
        placeholder_ar: 'اكتب توقعاتك',
      },
      {
        id: 'community_description',
        page_key: 'analysis',
        type: 'textarea',
        x: 10,
        y: 25,
        width: 30,
        height: 12,
        z_index: 2,
        binding: { kind: 'community_forum_category_field', category_id: 4, field: 'description' },
        placeholder_ar: 'الوصف',
      },
    ],
  };

  // The two artwork pages are walked one at a time, so each is asserted on its
  // own slide; the rail names both from either one.
  const renderCommunity = (initialPageKey?: string) => renderToStaticMarkup(createElement(ActivityVisualCanvas, {
    layout: communityLayout,
    activityType: 'community_forum',
    status: 'not_started',
    initialPageKey,
    communityForumFields: [
      { field: 'community_expectations', value: 'توقعي من المجتمع', onChange: () => {} },
      { categoryId: 4, field: 'description', value: 'وصف المجال', onChange: () => {} },
    ],
  }));

  it('opens on the expectations page with its bound field', () => {
    const html = renderCommunity();

    expect(shouldRenderVisualActivity('community_forum', communityLayout)).toBe(true);
    expect(html).toContain('/storage/journey/activity-visuals/33/expectations.png');
    expect(html).not.toContain('/storage/journey/activity-visuals/33/analysis.png');
    expect(html).toContain('توقعي من المجتمع');
    expect(html).toContain('left:36%');
    // Both pages are reachable from the rail.
    expect(html).toContain('(أ) اكتب توقعاتك من المجتمع');
    expect(html).toContain('(ب) تحليل المجالات الأربعة');
  });

  it('renders the analysis page with its bound category field', () => {
    const html = renderCommunity('analysis');

    expect(html).toContain('/storage/journey/activity-visuals/33/analysis.png');
    expect(html).toContain('وصف المجال');
    expect(html).toContain('left:10%');
  });
});

describe('ActivityVisualCanvas knowledge map runtime', () => {
  const knowledgeLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    background_image_url: '/storage/journey/activity-visuals/34/expectations.png',
    settings: {
      pages: {
        map: {
          background_image_url: '/storage/journey/activity-visuals/34/map.png',
          aspect_ratio: 1.7778,
        },
      },
    },
    elements: [
      {
        id: 'knowledge_expectations',
        page_key: 'expectations',
        type: 'textarea',
        x: 14,
        y: 30,
        width: 36,
        height: 48,
        z_index: 1,
        binding: { kind: 'knowledge_map_field', field: 'expectations' },
      },
      {
        id: 'knowledge_skill',
        page_key: 'map',
        type: 'select',
        x: 56,
        y: 18,
        width: 22,
        height: 7,
        z_index: 2,
        binding: { kind: 'knowledge_map_skill' },
      },
      {
        id: 'knowledge_goal',
        page_key: 'map',
        type: 'textarea',
        x: 55,
        y: 40,
        width: 25,
        height: 14,
        z_index: 3,
        binding: { kind: 'knowledge_map_field', field: 'definition_and_goal' },
      },
    ],
  };

  const renderKnowledge = (initialPageKey?: string) => renderToStaticMarkup(createElement(ActivityVisualCanvas, {
    layout: knowledgeLayout,
    activityType: 'knowledge_map',
    status: 'not_started',
    initialPageKey,
    knowledgeMapFields: [
      { field: 'expectations', value: 'توقعي من الخريطة', onChange: () => {} },
      { field: 'skill_id', value: '3', onChange: () => {}, options: [{ value: '3', label: 'إدارة الوقت' }] },
      { field: 'definition_and_goal', value: 'مفهوم المهارة', onChange: () => {} },
    ],
  }));

  it('opens on the expectations page with its bound text field', () => {
    const html = renderKnowledge();

    expect(shouldRenderVisualActivity('knowledge_map', knowledgeLayout)).toBe(true);
    expect(html).toContain('/storage/journey/activity-visuals/34/expectations.png');
    expect(html).not.toContain('/storage/journey/activity-visuals/34/map.png');
    expect(html).toContain('توقعي من الخريطة');
    expect(html).toContain('اكتب توقعاتك');
    expect(html).toContain('خريطة المعرفة');
  });

  it('renders the map page with its text and dropdown fields', () => {
    const html = renderKnowledge('map');

    expect(html).toContain('/storage/journey/activity-visuals/34/map.png');
    expect(html).toContain('إدارة الوقت');
    expect(html).toContain('مفهوم المهارة');
  });
});

describe('ActivityVisualCanvas compass runtime', () => {
  const compassLayout: ActivityVisualLayout = {
    ...layout,
    pending_effect: 'none',
    background_image_url: '/storage/journey/activity-visuals/40/intro.png',
    settings: {
      pages: {
        prefix: {
          background_image_url: '/storage/journey/activity-visuals/40/prefix.png',
          aspect_ratio: 1.7778,
        },
        orientation: {
          background_image_url: '/storage/journey/activity-visuals/40/orientation.png',
          aspect_ratio: 1.7778,
        },
        future_path: {
          background_image_url: '/storage/journey/activity-visuals/40/future.png',
          aspect_ratio: 1.7778,
        },
        finish: {
          background_image_url: '/storage/journey/activity-visuals/40/finish.png',
          aspect_ratio: 1.7778,
        },
        suffix: {
          background_image_url: '/storage/journey/activity-visuals/40/suffix.png',
          aspect_ratio: 1.7778,
        },
      },
    },
    elements: [
      {
        id: 'compass_categories',
        page_key: 'orientation',
        type: 'checkbox',
        x: 55,
        y: 20,
        width: 35,
        height: 18,
        z_index: 1,
        binding: { kind: 'compass_categories', field: 'top_performing_categories' },
      },
      {
        id: 'compass_skill_drawn',
        page_key: 'orientation',
        type: 'checkbox',
        x: 50,
        y: 40,
        width: 40,
        height: 18,
        z_index: 2,
        binding: { kind: 'compass_skills', field: 'skills_drawn_to' },
      },
      {
        id: 'compass_category_choice',
        page_key: 'future_path',
        type: 'select',
        x: 52,
        y: 26,
        width: 26,
        height: 7,
        z_index: 3,
        binding: { kind: 'compass_chosen_category' },
      },
    ],
  };

  const renderCompass = (initialPageKey?: string) => renderToStaticMarkup(createElement(ActivityVisualCanvas, {
      layout: compassLayout,
      activityType: 'compass',
      status: 'not_started',
      initialPageKey,
      compassFields: [
        {
          field: 'top_performing_categories',
          value: ['1'],
          onChange: () => {},
          options: [{ value: '1', label: 'المهارات الذهنية 64%' }],
        },
        {
          field: 'skills_drawn_to',
          value: ['3'],
          onChange: () => {},
          options: [{ value: '3', label: 'إدارة الوقت' }],
        },
        {
          field: 'chosen_category_id',
          value: '1',
          onChange: () => {},
          options: [{ value: '1', label: 'المهارات الذهنية' }],
        },
      ],
    }));

  it('opens on the first artwork page and names every page on the rail', () => {
    const html = renderCompass();

    expect(shouldRenderVisualActivity('compass', compassLayout)).toBe(true);
    expect(html).toContain('/storage/journey/activity-visuals/40/prefix.png');
    // The remaining slides wait their turn rather than stacking below.
    expect(html).not.toContain('/storage/journey/activity-visuals/40/orientation.png');
    expect(html).toContain('التوجه المهاري للطالب');
    expect(html).toContain('المسار المستقبلي');
  });

  it('renders the orientation page with its checkbox bindings', () => {
    const html = renderCompass('orientation');

    expect(html).toContain('/storage/journey/activity-visuals/40/orientation.png');
    expect(html).toContain('المهارات الذهنية 64%');
    expect(html).toContain('إدارة الوقت');
    expect(html).toContain('left:55%');
  });

  it('renders the future-path page with its dropdown binding', () => {
    const html = renderCompass('future_path');

    expect(html).toContain('/storage/journey/activity-visuals/40/future.png');
    expect(html).toContain('<select');
  });
});
