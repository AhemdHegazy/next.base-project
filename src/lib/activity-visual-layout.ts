import type {
  ActivityVisualLayout,
  ActivityVisualLayoutPage,
  UpdateActivityVisualLayoutPayload,
  VisualBinding,
  VisualElementType,
  VisualLayoutElement,
  VisualLayoutState,
} from '@/types/activityVisualLayout';
import type { CSSProperties } from 'react';

export const VISUAL_ELEMENT_LABELS: Record<VisualElementType, string> = {
  textarea: 'منطقة كتابة طويلة',
  text_input: 'حقل نصي',
  select: 'قائمة منسدلة',
  checkbox: 'اختيار متعدد',
  radio_group: 'اختيار واحد',
  assessment_action: 'زر التقييم',
  attendance_status: 'حالة الحضور',
  static_label: 'نص ثابت',
};

export const VISUAL_STATE_LABELS: Record<VisualLayoutState, string> = {
  not_started: 'لم يبدأ',
  in_progress: 'جار',
  submitted: 'مرسل للمراجعة',
  approved: 'معتمد',
  attendance_pending: 'حضور غير مسجل',
  attendance_registered: 'حضور مسجل',
  assessment_not_started: 'تقييم لم يبدأ',
  assessment_in_progress: 'تقييم جار',
  assessment_completed: 'تقييم مكتمل',
};

export const SUPPORTED_VISUAL_ELEMENT_TYPES = Object.keys(VISUAL_ELEMENT_LABELS) as VisualElementType[];

const INPUT_TYPES = new Set<VisualElementType>(['textarea', 'text_input', 'select', 'checkbox', 'radio_group']);

export const COMMUNITY_FORUM_VISUAL_PAGES: ActivityVisualLayoutPage[] = [
  { key: 'expectations', title_ar: '(أ) اكتب توقعاتك من المجتمع', background_image_url: null, aspect_ratio: 16 / 9 },
  { key: 'analysis', title_ar: '(ب) تحليل المجالات الأربعة', background_image_url: null, aspect_ratio: 16 / 9 },
];

export const KNOWLEDGE_MAP_VISUAL_PAGES: ActivityVisualLayoutPage[] = [
  { key: 'expectations', title_ar: 'اكتب توقعاتك', background_image_url: null, aspect_ratio: 16 / 9 },
  { key: 'map', title_ar: 'خريطة المعرفة', background_image_url: null, aspect_ratio: 16 / 9 },
];

export const COMPASS_VISUAL_PAGES: ActivityVisualLayoutPage[] = [
  { key: 'intro', title_ar: 'البداية', background_image_url: null, aspect_ratio: 16 / 9 },
  { key: 'orientation', title_ar: 'التوجه المهاري للطالب', background_image_url: null, aspect_ratio: 16 / 9 },
  { key: 'future_path', title_ar: 'المسار المستقبلي', background_image_url: null, aspect_ratio: 16 / 9 },
  { key: 'finish', title_ar: 'الختام', background_image_url: null, aspect_ratio: 16 / 9 },
];

const VISUAL_PREFIX_PAGE: ActivityVisualLayoutPage = {
  key: 'prefix',
  title_ar: 'صورة افتتاحية',
  background_image_url: null,
  aspect_ratio: 16 / 9,
};

const VISUAL_SUFFIX_PAGE: ActivityVisualLayoutPage = {
  key: 'suffix',
  title_ar: 'صورة ختامية',
  background_image_url: null,
  aspect_ratio: 16 / 9,
};

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampRect(rect: Pick<VisualLayoutElement, 'x' | 'y' | 'width' | 'height'>) {
  const width = clamp(round2(rect.width), 0.01, 100);
  const height = clamp(round2(rect.height), 0.01, 100);
  return {
    x: round2(clamp(rect.x, 0, 100 - width)),
    y: round2(clamp(rect.y, 0, 100 - height)),
    width,
    height,
  };
}

export function rectWithinCanvas(rect: Pick<VisualLayoutElement, 'x' | 'y' | 'width' | 'height'>): boolean {
  return rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0 && rect.x + rect.width <= 100 && rect.y + rect.height <= 100;
}

export function clientPointToPercent(clientX: number, clientY: number, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) {
  return {
    x: round2(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100)),
    y: round2(clamp(((clientY - rect.top) / rect.height) * 100, 0, 100)),
  };
}

export function moveElementByPixels(
  element: VisualLayoutElement,
  deltaX: number,
  deltaY: number,
  rect: Pick<DOMRect, 'width' | 'height'>,
): VisualLayoutElement {
  return {
    ...element,
    ...clampRect({
      ...element,
      x: element.x + (deltaX / rect.width) * 100,
      y: element.y + (deltaY / rect.height) * 100,
    }),
  };
}

export function resizeElementByPixels(
  element: VisualLayoutElement,
  deltaX: number,
  deltaY: number,
  rect: Pick<DOMRect, 'width' | 'height'>,
): VisualLayoutElement {
  return {
    ...element,
    ...clampRect({
      ...element,
      width: element.width + (deltaX / rect.width) * 100,
      height: element.height + (deltaY / rect.height) * 100,
    }),
  };
}

export function elementStyle(element: VisualLayoutElement): CSSProperties {
  return {
    left: `${element.x}%`,
    top: `${element.y}%`,
    width: `${element.width}%`,
    height: `${element.height}%`,
    zIndex: element.z_index,
  };
}

export function defaultLayout(): ActivityVisualLayout {
  return {
    schema_version: 1,
    background_image_url: null,
    aspect_ratio: 16 / 9,
    image_fit: 'contain',
    pending_effect: 'none',
    overlay_opacity: 0,
    elements: [],
    settings: { coordinate_mode: 'physical_percent' },
  };
}

export function normalizeLayout(layout: ActivityVisualLayout | null | undefined): ActivityVisualLayout {
  const fallback = defaultLayout();
  if (!layout) return fallback;
  return {
    ...fallback,
    ...layout,
    schema_version: 1,
    elements: Array.isArray(layout.elements) ? layout.elements.map(normalizeElement) : [],
    settings: layout.settings && typeof layout.settings === 'object' ? layout.settings : fallback.settings,
  };
}

export function defaultElement(type: VisualElementType, index: number, activityType: string, config: Record<string, unknown> | null | undefined): VisualLayoutElement {
  const base: VisualLayoutElement = {
    id: `${type}_${Date.now()}_${index}`,
    type,
    x: 8,
    y: 8,
    width: type === 'assessment_action' ? 20 : 32,
    height: type === 'textarea' ? 18 : 8,
    z_index: index + 1,
    binding: defaultBindingForType(type, activityType, config),
    placeholder_ar: inputType(type) ? 'اكتب هنا' : undefined,
    accessible_label_ar: VISUAL_ELEMENT_LABELS[type],
    required: false,
    text_align: 'right',
    font_size: 16,
    style: {},
    options: optionType(type) ? [{ value: 'option_1', label_ar: 'خيار 1' }] : undefined,
    action: type === 'assessment_action' ? 'start_assessment' : undefined,
    label_ar: type === 'static_label' ? 'نص ثابت' : undefined,
    locked: false,
  };

  return normalizeElement(base);
}

export function duplicateElement(element: VisualLayoutElement, index: number): VisualLayoutElement {
  return normalizeElement({
    ...element,
    id: `${element.id}_copy_${index}`,
    x: element.x + 2,
    y: element.y + 2,
    z_index: element.z_index + 1,
    locked: false,
  });
}

export function normalizeElement(element: VisualLayoutElement): VisualLayoutElement {
  return {
    ...element,
    page_key: element.page_key ?? null,
    ...clampRect(element),
    z_index: Math.round(clamp(element.z_index ?? 0, 0, 1000)),
    text_align: element.text_align ?? 'right',
    style: element.style ?? {},
    locked: Boolean(element.locked),
  };
}

export function visualLayoutPages(layout: ActivityVisualLayout, activityType: string): ActivityVisualLayoutPage[] {
  const activityPages = activityType === 'community_forum'
    ? COMMUNITY_FORUM_VISUAL_PAGES
    : activityType === 'knowledge_map'
      ? KNOWLEDGE_MAP_VISUAL_PAGES
      : activityType === 'compass'
        ? COMPASS_VISUAL_PAGES
        : [{
            key: 'default',
            title_ar: 'التصميم',
            background_image_url: layout.background_image_url,
            aspect_ratio: layout.aspect_ratio,
            image_fit: layout.image_fit,
          }];
  const primaryKey = activityPages[0]?.key ?? 'default';
  const pageDefaults = [VISUAL_PREFIX_PAGE, ...activityPages, VISUAL_SUFFIX_PAGE];

  const pagesSetting = layout.settings?.pages;
  const pageMap = pagesSetting && typeof pagesSetting === 'object' && !Array.isArray(pagesSetting)
    ? pagesSetting as Record<string, Partial<ActivityVisualLayoutPage>>
    : {};

  return pageDefaults.map((page) => {
    const stored = pageMap[page.key] ?? {};
    const isPrimary = page.key === primaryKey;
    return {
      ...page,
      ...stored,
      background_image_url: isPrimary
        ? (layout.background_image_url ?? stored.background_image_url ?? null)
        : (stored.background_image_url ?? null),
      aspect_ratio: Number(stored.aspect_ratio ?? (isPrimary ? layout.aspect_ratio : page.aspect_ratio)) || page.aspect_ratio,
      image_fit: stored.image_fit ?? layout.image_fit,
    };
  });
}

export function primaryVisualPageKey(activityType: string): string {
  if (activityType === 'community_forum') return 'expectations';
  if (activityType === 'knowledge_map') return 'expectations';
  if (activityType === 'compass') return 'intro';
  return 'default';
}

export function pageBackgroundUrl(layout: ActivityVisualLayout, activityType: string, pageKey = 'default'): string | null {
  return visualLayoutPages(layout, activityType).find(page => page.key === pageKey)?.background_image_url ?? null;
}

export function serializeLayout(layout: ActivityVisualLayout): UpdateActivityVisualLayoutPayload {
  return {
    layout: {
      schema_version: 1,
      aspect_ratio: layout.aspect_ratio,
      image_fit: layout.image_fit,
      pending_effect: layout.pending_effect,
      overlay_opacity: layout.overlay_opacity,
      elements: layout.elements.map((element) => {
        const normalized = normalizeElement({ ...element });
        delete normalized.locked;
        return normalized;
      }),
      settings: { ...layout.settings, coordinate_mode: 'physical_percent' },
    },
  };
}

export interface BindingOption {
  label: string;
  value: string;
  binding: VisualBinding | null;
  elementTypes?: VisualElementType[];
}

export function getGuidedReadingPromptOptions(config: Record<string, unknown> | null | undefined): BindingOption[] {
  const prompts = Array.isArray(config?.prompts) ? config.prompts as Record<string, unknown>[] : [];
  return prompts.flatMap((prompt, idx) => {
    const categoryId = Number(prompt.category_id ?? prompt.id);
    if (!categoryId) return [];
    const name = String(prompt.name_ar ?? prompt.category_name_ar ?? prompt.title_ar ?? `تصنيف ${idx + 1}`);
    return [
      {
        label: `${name} - التأمل`,
        value: `guided_reading_response:${categoryId}:reflection`,
        binding: { kind: 'guided_reading_response', category_id: categoryId, field: 'reflection' },
        elementTypes: ['textarea'],
      },
      {
        label: `${name} - الأسئلة`,
        value: `guided_reading_response:${categoryId}:questions`,
        binding: { kind: 'guided_reading_response', category_id: categoryId, field: 'questions' },
        elementTypes: ['textarea'],
      },
    ];
  });
}

export function getCommunityForumBindingOptions(config: Record<string, unknown> | null | undefined): BindingOption[] {
  const categories = Array.isArray(config?.categories) ? config.categories as Record<string, unknown>[] : [];
  const fieldLabels = {
    description: 'الوصف',
    uses_in_practical_and_daily_life: 'الاستخدامات في الحياة العلمية واليومية',
    impact_on_individual_society: 'تأثيرها على الفرد والمجتمع',
  } as const;

  return [
    {
      label: '(أ) توقعاتك من المجتمع',
      value: 'community_forum_expectations',
      binding: { kind: 'community_forum_expectations' },
      elementTypes: ['textarea'],
    },
    ...categories.flatMap((category, idx) => {
      const categoryId = Number(category.id ?? category.category_id);
      if (!categoryId) return [];
      const name = String(category.name_ar ?? category.category_name_ar ?? `مجال ${idx + 1}`);
      return (Object.entries(fieldLabels) as [keyof typeof fieldLabels, string][]).map(([field, label]): BindingOption => ({
        label: `${name} - ${label}`,
        value: `community_forum_category_field:${categoryId}:${field}`,
        binding: { kind: 'community_forum_category_field', category_id: categoryId, field },
        elementTypes: ['textarea'],
      }));
    }),
  ];
}

export function getKnowledgeMapBindingOptions(_config: Record<string, unknown> | null | undefined): BindingOption[] {
  const fieldLabels = {
    expectations: 'اكتب توقعاتك',
    definition_and_goal: 'مفهومها والهدف منها',
    governing_principles: 'المبادئ الحاكمة للمهارة — كيف أستخدم المهارة؟',
    mature_behaviors: 'السلوكيات الناضجة — كيف تظهر المهارة في أفعالي؟',
    improvement_after_applying: 'ما الذي سيتحسن بعد تطبيق المهارة؟',
  } as const;

  return [
    ...Object.entries(fieldLabels).map(([field, label]) => ({
      label,
      value: `knowledge_map_field:${field}`,
      binding: { kind: 'knowledge_map_field', field: field as keyof typeof fieldLabels },
      elementTypes: ['textarea', 'text_input'],
    })),
    {
      label: 'اسم المهارة',
      value: 'knowledge_map_skill',
      binding: { kind: 'knowledge_map_skill' },
      elementTypes: ['select'],
    },
    {
      label: 'القيم المرتبطة بالمهارة',
      value: 'knowledge_map_related_value',
      binding: { kind: 'knowledge_map_related_value' },
      elementTypes: ['select'],
    },
    {
      label: 'السياقات التطبيقية للمهارة',
      value: 'knowledge_map_applied_context',
      binding: { kind: 'knowledge_map_applied_context' },
      elementTypes: ['select'],
    },
  ] as BindingOption[];
}

export function getCompassBindingOptions(_config: Record<string, unknown> | null | undefined): BindingOption[] {
  const skillFields = {
    skills_drawn_to: 'المهارات التي تميل لها',
    skills_actually_applied: 'المهارات التي تطبقها فعليًا',
    skills_with_impact: 'المهارات التي يظهر فيها تأثير',
  } as const;

  return [
    {
      label: 'أعلى المجالات أداءً وفق نتائج القياس المهاري',
      value: 'compass_categories:top_performing_categories',
      binding: { kind: 'compass_categories', field: 'top_performing_categories' },
      elementTypes: ['checkbox'],
    },
    ...Object.entries(skillFields).map(([field, label]) => ({
      label,
      value: `compass_skills:${field}`,
      binding: { kind: 'compass_skills', field: field as keyof typeof skillFields },
      elementTypes: ['checkbox'],
    })),
    {
      label: 'اختر مجالاً واحداً',
      value: 'compass_chosen_category',
      binding: { kind: 'compass_chosen_category' },
      elementTypes: ['select', 'radio_group'],
    },
    {
      label: 'المسار',
      value: 'compass_path',
      binding: { kind: 'compass_path' },
      elementTypes: ['select'],
    },
    {
      label: 'الدور',
      value: 'compass_role',
      binding: { kind: 'compass_role' },
      elementTypes: ['select'],
    },
  ] as BindingOption[];
}

export function bindingOptionsForActivity(activityType: string, config?: Record<string, unknown> | null): BindingOption[] {
  if (['reflection', 'reflection_ambassador', 'reflection_space'].includes(activityType)) {
    return [{ label: 'إجابة التأمل: text', value: 'content:text', binding: { kind: 'content', field: 'text' }, elementTypes: ['textarea', 'text_input'] }];
  }
  if (activityType === 'guided_reading') return getGuidedReadingPromptOptions(config);
  if (activityType === 'community_forum') return getCommunityForumBindingOptions(config);
  if (activityType === 'knowledge_map') return getKnowledgeMapBindingOptions(config);
  if (activityType === 'compass') return getCompassBindingOptions(config);
  if (activityType === 'attendance' || activityType === 'attendance_workshop') {
    return [{ label: 'حالة الحضور', value: 'attendance_status', binding: { kind: 'attendance_status' }, elementTypes: ['attendance_status'] }];
  }
  if (['assessment', 'assessment_pre', 'assessment_post'].includes(activityType)) {
    return [{ label: 'إجراء التقييم', value: 'assessment_action', binding: { kind: 'assessment_action' }, elementTypes: ['assessment_action'] }];
  }
  return [];
}

export function bindingToValue(binding?: VisualBinding | null): string {
  if (!binding) return 'none';
  if (binding.kind === 'content') return `content:${binding.field}`;
  if (binding.kind === 'guided_reading_response') return `guided_reading_response:${binding.category_id}:${binding.field}`;
  if (binding.kind === 'community_forum_category_field') return `community_forum_category_field:${binding.category_id}:${binding.field}`;
  if (binding.kind === 'knowledge_map_field') return `knowledge_map_field:${binding.field}`;
  if (binding.kind === 'compass_categories') return `compass_categories:${binding.field}`;
  if (binding.kind === 'compass_skills') return `compass_skills:${binding.field}`;
  return binding.kind;
}

export function isBindingAllowed(element: VisualLayoutElement, activityType: string, config?: Record<string, unknown> | null): boolean {
  if (element.type === 'static_label') return !element.binding;
  const options = bindingOptionsForActivity(activityType, config);
  const value = bindingToValue(element.binding);
  return options.some(option => option.value === value && (!option.elementTypes || option.elementTypes.includes(element.type)));
}

export function allowedTypesForActivity(activityType: string, config?: Record<string, unknown> | null): VisualElementType[] {
  const boundTypes = new Set(bindingOptionsForActivity(activityType, config).flatMap(option => option.elementTypes ?? []));
  return SUPPORTED_VISUAL_ELEMENT_TYPES.filter(type => type === 'static_label' || boundTypes.has(type) || (boundTypes.size > 0 && INPUT_TYPES.has(type)));
}

export function validateLayoutForSave(layout: ActivityVisualLayout, activityType: string, config?: Record<string, unknown> | null): Record<string, string> {
  const errors: Record<string, string> = {};
  const ids = new Set<string>();
  // Two inputs bound to the same field silently mirror each other while another
  // field ends up with no input at all — the student then can never pass the
  // completeness check on submit. Flag both occurrences so the admin fixes one.
  const bindingFirstIndex = new Map<string, number>();
  layout.elements.forEach((element, index) => {
    if (!element.id.trim()) errors[`elements.${index}.id`] = 'معرف العنصر مطلوب';
    if (ids.has(element.id)) errors[`elements.${index}.id`] = 'معرف العنصر مكرر';
    ids.add(element.id);
    if (!rectWithinCanvas(element)) errors[`elements.${index}.position`] = 'العنصر يجب أن يبقى داخل حدود الصورة';
    if (!isBindingAllowed(element, activityType, config)) errors[`elements.${index}.binding`] = 'الربط غير مسموح لهذا النشاط';
    if (INPUT_TYPES.has(element.type) && element.binding) {
      const bindingValue = bindingToValue(element.binding);
      const firstIndex = bindingFirstIndex.get(bindingValue);
      if (firstIndex == null) {
        bindingFirstIndex.set(bindingValue, index);
      } else {
        errors[`elements.${index}.binding`] = 'هذا الربط مستخدم في عنصر آخر — اربط كل حقل بعنصر واحد فقط';
        errors[`elements.${firstIndex}.binding`] ??= 'هذا الربط مستخدم في عنصر آخر — اربط كل حقل بعنصر واحد فقط';
      }
    }
  });
  return errors;
}

export function previewImageFilter(layout: ActivityVisualLayout, state: VisualLayoutState): string | undefined {
  if (layout.pending_effect === 'grayscale' && state === 'attendance_pending') return 'grayscale(1)';
  return undefined;
}

export function shouldRenderVisualActivity(activityType: string, layout: ActivityVisualLayout | null | undefined): layout is ActivityVisualLayout {
  return [
    'attendance',
    'attendance_workshop',
    'assessment',
    'assessment_pre',
    'assessment_post',
    'reflection',
    'reflection_ambassador',
    'reflection_space',
    'guided_reading',
    'community_forum',
    'knowledge_map',
    'compass',
  ].includes(activityType) && (Boolean(layout?.background_image_url) || visualLayoutPages(normalizeLayout(layout), activityType).some(page => page.background_image_url));
}

export function attendanceStatusText(state: VisualLayoutState): string {
  return state === 'attendance_registered' || state === 'approved' ? 'تم تسجيل الحضور' : 'لم يتم تسجيل الحضور';
}

export function assessmentButtonLabel(state: VisualLayoutState): string {
  if (state === 'assessment_completed' || state === 'approved') return 'عرض النتائج';
  if (state === 'assessment_in_progress' || state === 'in_progress') return 'استكمال التقييم';
  return 'ابدأ التقييم';
}

export function isTooSmallForWidth(element: VisualLayoutElement, previewWidth: number): boolean {
  return (element.width / 100) * previewWidth < 44 || (element.height / 100) * previewWidth * 0.5625 < 32;
}

function inputType(type: VisualElementType): boolean {
  return INPUT_TYPES.has(type);
}

function optionType(type: VisualElementType): boolean {
  return type === 'select' || type === 'radio_group' || type === 'checkbox';
}

function defaultBindingForType(type: VisualElementType, activityType: string, config?: Record<string, unknown> | null): VisualBinding | null {
  const options = bindingOptionsForActivity(activityType, config).filter(option => !option.elementTypes || option.elementTypes.includes(type));
  return options[0]?.binding ?? null;
}
