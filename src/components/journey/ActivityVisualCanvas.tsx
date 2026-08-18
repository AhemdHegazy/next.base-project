import { CalendarCheck, ChevronLeft, ChevronRight, ClipboardCheck, Loader2 } from 'lucide-react';
import { useEffect, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  StationPanel,
  StationRail,
  useStations,
} from '@/components/journey/steps/WorksheetStations';
import {
  assessmentButtonLabel,
  attendanceStatusText,
  elementStyle,
  normalizeLayout,
  primaryVisualPageKey,
  visualLayoutPages,
} from '@/lib/activity-visual-layout';
import type { StepStatus } from '@/components/journey/activityRegistry';
import type { ActivityVisualLayout, VisualLayoutElement, VisualLayoutState } from '@/types/activityVisualLayout';

export interface VisualStationInfo {
  index: number;
  isLast: boolean;
  pageKey: string | null;
  pageCount: number;
}

export interface AssessmentVisualAction {
  state: Extract<VisualLayoutState, 'assessment_not_started' | 'assessment_in_progress' | 'assessment_completed'>;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export interface ReflectionVisualField {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}

export interface GuidedReadingVisualField {
  categoryId: number;
  field: 'reflection' | 'questions';
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}

export interface CommunityForumVisualField {
  categoryId?: number;
  field: 'community_expectations' | 'description' | 'uses_in_practical_and_daily_life' | 'impact_on_individual_society';
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}

export interface KnowledgeMapVisualField {
  field:
    | 'expectations'
    | 'skill_id'
    | 'definition_and_goal'
    | 'related_value_id'
    | 'governing_principles'
    | 'mature_behaviors'
    | 'applied_context'
    | 'improvement_after_applying';
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  options?: { value: string; label: string }[];
}

export interface CompassVisualField {
  field:
    | 'top_performing_categories'
    | 'skills_drawn_to'
    | 'skills_actually_applied'
    | 'skills_with_impact'
    | 'chosen_category_id'
    | 'chosen_path_id'
    | 'chosen_role_id';
  value: string | string[];
  onChange: (value: string | string[]) => void;
  readOnly?: boolean;
  options?: { value: string; label: string }[];
}

interface ActivityVisualCanvasProps {
  layout: ActivityVisualLayout;
  activityType: string;
  status: StepStatus;
  assessmentAction?: AssessmentVisualAction;
  reflectionField?: ReflectionVisualField;
  guidedReadingFields?: GuidedReadingVisualField[];
  communityForumFields?: CommunityForumVisualField[];
  knowledgeMapFields?: KnowledgeMapVisualField[];
  compassFields?: CompassVisualField[];
  /** Slide to open on, for worksheets drawn across several. Defaults to the first. */
  initialPageKey?: string;
  /** Lets the parent gate submit until the student reaches the last slide. */
  onStationChange?: (info: VisualStationInfo) => void;
}

function attendanceRegistered(status: StepStatus): boolean {
  return status === 'approved';
}

function visualImageFilter(activityType: string, layout: ActivityVisualLayout, status: StepStatus): string | undefined {
  if ((activityType === 'attendance' || activityType === 'attendance_workshop') && layout.pending_effect === 'grayscale' && !attendanceRegistered(status)) {
    return 'grayscale(1)';
  }
  return undefined;
}

function renderElementContent(element: VisualLayoutElement, activityType: string, status: StepStatus) {
  if ((activityType === 'attendance' || activityType === 'attendance_workshop') && element.type === 'attendance_status') {
    return attendanceStatusText(attendanceRegistered(status) ? 'attendance_registered' : 'attendance_pending');
  }

  if (element.type === 'static_label') {
    return element.label_ar || element.accessible_label_ar || '';
  }

  return element.placeholder_ar || element.accessible_label_ar || '';
}

function elementVisible(element: VisualLayoutElement, state: VisualLayoutState): boolean {
  return !element.visible_when?.length || element.visible_when.includes(state);
}

function visualState(activityType: string, status: StepStatus, assessmentAction?: AssessmentVisualAction): VisualLayoutState {
  if (['assessment', 'assessment_pre', 'assessment_post'].includes(activityType)) {
    return assessmentAction?.state ?? 'assessment_not_started';
  }
  if (activityType === 'attendance' || activityType === 'attendance_workshop') {
    return attendanceRegistered(status) ? 'attendance_registered' : 'attendance_pending';
  }
  return status;
}

function isReflectionActivity(activityType: string): boolean {
  return ['reflection', 'reflection_ambassador', 'reflection_space'].includes(activityType);
}

function guidedReadingFieldFor(element: VisualLayoutElement, fields: GuidedReadingVisualField[] | undefined) {
  if (element.binding?.kind !== 'guided_reading_response') return null;
  return fields?.find(field =>
    field.categoryId === element.binding?.category_id
    && field.field === element.binding?.field,
  ) ?? null;
}

function communityForumFieldFor(element: VisualLayoutElement, fields: CommunityForumVisualField[] | undefined) {
  if (element.binding?.kind === 'community_forum_expectations') {
    return fields?.find(field => field.field === 'community_expectations') ?? null;
  }
  if (element.binding?.kind !== 'community_forum_category_field') return null;
  return fields?.find(field =>
    field.categoryId === element.binding?.category_id
    && field.field === element.binding?.field,
  ) ?? null;
}

function knowledgeMapFieldFor(element: VisualLayoutElement, fields: KnowledgeMapVisualField[] | undefined) {
  if (element.binding?.kind === 'knowledge_map_field') {
    return fields?.find(field => field.field === element.binding?.field) ?? null;
  }
  if (element.binding?.kind === 'knowledge_map_skill') {
    return fields?.find(field => field.field === 'skill_id') ?? null;
  }
  if (element.binding?.kind === 'knowledge_map_related_value') {
    return fields?.find(field => field.field === 'related_value_id') ?? null;
  }
  if (element.binding?.kind === 'knowledge_map_applied_context') {
    return fields?.find(field => field.field === 'applied_context') ?? null;
  }
  return null;
}

function compassFieldFor(element: VisualLayoutElement, fields: CompassVisualField[] | undefined) {
  if (element.binding?.kind === 'compass_categories') {
    return fields?.find(field => field.field === element.binding?.field) ?? null;
  }
  if (element.binding?.kind === 'compass_skills') {
    return fields?.find(field => field.field === element.binding?.field) ?? null;
  }
  if (element.binding?.kind === 'compass_chosen_category') {
    return fields?.find(field => field.field === 'chosen_category_id') ?? null;
  }
  if (element.binding?.kind === 'compass_path') {
    return fields?.find(field => field.field === 'chosen_path_id') ?? null;
  }
  if (element.binding?.kind === 'compass_role') {
    return fields?.find(field => field.field === 'chosen_role_id') ?? null;
  }
  return null;
}

function elementTextStyle(element: VisualLayoutElement) {
  return {
    direction: 'rtl' as const,
    textAlign: element.text_align ?? 'right',
    fontSize: element.font_size,
    color: typeof element.style?.color === 'string' ? element.style.color : undefined,
    backgroundColor: typeof element.style?.background_color === 'string' ? element.style.background_color : 'rgba(255,255,255,0.88)',
    borderColor: typeof element.style?.border_color === 'string' ? element.style.border_color : undefined,
    borderWidth: element.style?.border_color ? 1 : undefined,
    opacity: element.style?.opacity != null ? Number(element.style.opacity) : undefined,
    borderRadius: element.style?.radius != null ? Number(element.style.radius) : undefined,
    fontWeight: element.style?.font_weight != null ? String(element.style.font_weight) : undefined,
  };
}

export function ActivityVisualCanvas({ layout, activityType, status, assessmentAction, reflectionField, guidedReadingFields, communityForumFields, knowledgeMapFields, compassFields, initialPageKey, onStationChange }: ActivityVisualCanvasProps) {
  const visual = normalizeLayout(layout);
  const registered = attendanceRegistered(status);
  const state = visualState(activityType, status, assessmentAction);
  const pages = visualLayoutPages(visual, activityType).filter(page => page.background_image_url);

  // A worksheet drawn across several slides is walked one slide at a time rather
  // than stacked, so each slide gets the screen it was designed for.
  const paged = pages.length > 1;
  const startAt = Math.max(pages.findIndex(page => page.key === initialPageKey), 0);
  const { index: station, heading, goTo, isLast } = useStations(Math.max(pages.length, 1), startAt);
  const current = Math.min(station, Math.max(pages.length - 1, 0));
  const shown = paged ? pages.slice(current, current + 1) : pages;

  const pageKey = pages[current]?.key ?? null;
  const pageCount = pages.length;
  useEffect(() => {
    onStationChange?.({
      index: current,
      isLast: pageCount <= 1 || isLast,
      pageKey,
      pageCount,
    });
  }, [current, isLast, onStationChange, pageCount, pageKey]);

  return (
    <div className="space-y-3" dir="rtl">
      {paged && (
        <StationRail
          stations={pages.map(p => ({ key: p.key, label: p.title_ar }))}
          current={current}
          onGo={goTo}
          accent="hsl(var(--primary))"
        />
      )}

      <StationPanel index={paged ? current : 0} heading={heading}>
      {shown.map(page => (
      <div
        key={page.key}
        className="relative w-full overflow-hidden rounded-xl border bg-muted shadow-sm"
        style={{
          aspectRatio: String(page.aspect_ratio || visual.aspect_ratio || 16 / 9),
          direction: 'ltr',
        }}
      >
        <img
          src={page.background_image_url ?? ''}
          alt=""
          className={cn(
            'absolute inset-0 h-full w-full select-none',
            (page.image_fit ?? visual.image_fit) === 'cover' ? 'object-cover' : 'object-contain',
          )}
          style={{ filter: visualImageFilter(activityType, visual, status) }}
          draggable={false}
        />

        {visual.overlay_opacity > 0 && (
          <div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: visual.overlay_opacity / 100 }} />
        )}

        {visual.elements
          .filter(element => (element.page_key ?? primaryVisualPageKey(activityType)) === page.key)
          .filter(element => elementVisible(element, state))
          .filter(element =>
            element.type === 'attendance_status'
            || element.type === 'static_label'
            || element.type === 'assessment_action'
            || (isReflectionActivity(activityType) && element.binding?.kind === 'content' && ['textarea', 'text_input'].includes(element.type))
            || (activityType === 'guided_reading' && element.binding?.kind === 'guided_reading_response' && ['textarea', 'text_input'].includes(element.type))
            || (activityType === 'community_forum' && ['community_forum_expectations', 'community_forum_category_field'].includes(element.binding?.kind ?? '') && ['textarea', 'text_input'].includes(element.type))
            || (activityType === 'knowledge_map' && ['knowledge_map_field', 'knowledge_map_skill', 'knowledge_map_related_value', 'knowledge_map_applied_context'].includes(element.binding?.kind ?? '') && ['textarea', 'text_input', 'select'].includes(element.type))
            || (activityType === 'compass' && ['compass_categories', 'compass_skills', 'compass_chosen_category', 'compass_path', 'compass_role'].includes(element.binding?.kind ?? '') && ['checkbox', 'select', 'radio_group'].includes(element.type))
          )
          .map(element => {
            if (element.type === 'assessment_action') {
              if (!assessmentAction) return null;
              return (
                <button
                  key={element.id}
                  type="button"
                  aria-label={element.accessible_label_ar || assessmentButtonLabel(assessmentAction.state)}
                  disabled={assessmentAction.disabled || assessmentAction.loading}
                  onClick={assessmentAction.onClick}
                  className="absolute inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
                  style={{
                    ...elementStyle(element),
                    direction: 'rtl',
                    textAlign: element.text_align ?? 'center',
                    fontSize: element.font_size,
                    color: typeof element.style?.color === 'string' ? element.style.color : '#ffffff',
                    backgroundColor: typeof element.style?.background_color === 'string' ? element.style.background_color : '#2f8f89',
                    borderColor: typeof element.style?.border_color === 'string' ? element.style.border_color : undefined,
                    borderWidth: element.style?.border_color ? 1 : undefined,
                    opacity: element.style?.opacity != null ? Number(element.style.opacity) : undefined,
                    borderRadius: element.style?.radius != null ? Number(element.style.radius) : undefined,
                    fontWeight: element.style?.font_weight != null ? String(element.style.font_weight) : undefined,
                  }}
                >
                  {assessmentAction.loading ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                  )}
                  <span className="line-clamp-2">{assessmentButtonLabel(assessmentAction.state)}</span>
                </button>
              );
            }

            if (isReflectionActivity(activityType) && element.binding?.kind === 'content' && ['textarea', 'text_input'].includes(element.type)) {
              if (!reflectionField) return null;
              const commonProps = {
                value: reflectionField.value,
                disabled: reflectionField.readOnly,
                placeholder: element.placeholder_ar || 'اكتب هنا',
                'aria-label': element.accessible_label_ar || element.placeholder_ar || 'مساحة كتابة التأمل',
                className: 'absolute resize-none rounded-md border px-3 py-2 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80',
                style: {
                  ...elementStyle(element),
                  ...elementTextStyle(element),
                },
                onChange: (event: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => reflectionField.onChange(event.target.value),
              };

              return element.type === 'text_input'
                ? <input key={element.id} {...commonProps} />
                : <textarea key={element.id} {...commonProps} />;
            }

            if (activityType === 'guided_reading' && element.binding?.kind === 'guided_reading_response' && ['textarea', 'text_input'].includes(element.type)) {
              const field = guidedReadingFieldFor(element, guidedReadingFields);
              if (!field) return null;
              const commonProps = {
                value: field.value,
                disabled: field.readOnly,
                placeholder: element.placeholder_ar || (field.field === 'reflection' ? 'تأملك في المجال' : 'أسئلتك واستفساراتك حول هذا المجال'),
                'aria-label': element.accessible_label_ar || element.placeholder_ar || (field.field === 'reflection' ? 'تأملك في المجال' : 'أسئلتك واستفساراتك حول هذا المجال'),
                className: 'absolute resize-none rounded-md border px-3 py-2 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80',
                style: {
                  ...elementStyle(element),
                  ...elementTextStyle(element),
                },
                onChange: (event: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => field.onChange(event.target.value),
              };

              return element.type === 'text_input'
                ? <input key={element.id} {...commonProps} />
                : <textarea key={element.id} {...commonProps} />;
            }

            if (activityType === 'community_forum' && ['textarea', 'text_input'].includes(element.type)) {
              const field = communityForumFieldFor(element, communityForumFields);
              if (!field) return null;
              const commonProps = {
                value: field.value,
                disabled: field.readOnly,
                placeholder: element.placeholder_ar || 'اكتب هنا',
                'aria-label': element.accessible_label_ar || element.placeholder_ar || 'حقل مجتمع التطبيق المهاري',
                className: 'absolute resize-none rounded-md border px-3 py-2 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80',
                style: {
                  ...elementStyle(element),
                  ...elementTextStyle(element),
                },
                onChange: (event: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => field.onChange(event.target.value),
              };

              return element.type === 'text_input'
                ? <input key={element.id} {...commonProps} />
                : <textarea key={element.id} {...commonProps} />;
            }

            if (activityType === 'knowledge_map' && ['textarea', 'text_input', 'select'].includes(element.type)) {
              const field = knowledgeMapFieldFor(element, knowledgeMapFields);
              if (!field) return null;
              const commonStyle = {
                ...elementStyle(element),
                ...elementTextStyle(element),
              };

              if (element.type === 'select') {
                return (
                  <select
                    key={element.id}
                    value={field.value}
                    disabled={field.readOnly}
                    aria-label={element.accessible_label_ar || element.placeholder_ar || 'حقل خريطة المعرفة'}
                    className="absolute rounded-md border px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80"
                    style={commonStyle}
                    onChange={(event) => field.onChange(event.target.value)}
                  >
                    <option value="">{element.placeholder_ar || 'اختر'}</option>
                    {(field.options ?? element.options?.map(option => ({ value: option.value, label: option.label_ar })) ?? []).map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                );
              }

              const commonProps = {
                value: field.value,
                disabled: field.readOnly,
                placeholder: element.placeholder_ar || 'اكتب هنا',
                'aria-label': element.accessible_label_ar || element.placeholder_ar || 'حقل خريطة المعرفة',
                className: 'absolute resize-none rounded-md border px-3 py-2 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80',
                style: commonStyle,
                onChange: (event: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => field.onChange(event.target.value),
              };

              return element.type === 'text_input'
                ? <input key={element.id} {...commonProps} />
                : <textarea key={element.id} {...commonProps} />;
            }

            if (activityType === 'compass' && ['checkbox', 'select', 'radio_group'].includes(element.type)) {
              const field = compassFieldFor(element, compassFields);
              if (!field) return null;
              const commonStyle = {
                ...elementStyle(element),
                ...elementTextStyle(element),
              };
              const options = field.options ?? element.options?.map(option => ({ value: option.value, label: option.label_ar })) ?? [];

              if (element.type === 'select') {
                return (
                  <select
                    key={element.id}
                    value={Array.isArray(field.value) ? '' : field.value}
                    disabled={field.readOnly}
                    aria-label={element.accessible_label_ar || element.placeholder_ar || 'حقل البوصلة المهارية'}
                    className="absolute rounded-md border px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-80"
                    style={commonStyle}
                    onChange={(event) => field.onChange(event.target.value)}
                  >
                    <option value="">{element.placeholder_ar || 'اختر'}</option>
                    {options.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                );
              }

              const selectedValues = Array.isArray(field.value) ? field.value : field.value ? [field.value] : [];
              const toggleValue = (value: string) => {
                if (element.type === 'radio_group') {
                  field.onChange(value);
                  return;
                }
                field.onChange(selectedValues.includes(value)
                  ? selectedValues.filter(item => item !== value)
                  : [...selectedValues, value]);
              };

              return (
                <div
                  key={element.id}
                  role={element.type === 'radio_group' ? 'radiogroup' : 'group'}
                  aria-label={element.accessible_label_ar || element.placeholder_ar || 'حقل البوصلة المهارية'}
                  className="absolute overflow-auto rounded-md border p-2 text-xs leading-5"
                  style={commonStyle}
                >
                  <div className="flex flex-wrap gap-1.5" dir="rtl">
                    {options.map(option => {
                      const checked = selectedValues.includes(option.value);
                      return (
                        <label
                          key={option.value}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-1 transition',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-white/80 text-foreground',
                            field.readOnly && 'cursor-not-allowed opacity-70',
                          )}
                        >
                          <input
                            type={element.type === 'radio_group' ? 'radio' : 'checkbox'}
                            className="sr-only"
                            checked={checked}
                            disabled={field.readOnly}
                            onChange={() => toggleValue(option.value)}
                          />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            }

            const content = renderElementContent(element, activityType, status);
            if (!content) return null;
            return (
              <div
                key={element.id}
                role={element.type === 'attendance_status' ? 'status' : undefined}
                aria-live={element.type === 'attendance_status' ? 'polite' : undefined}
                aria-label={element.accessible_label_ar || undefined}
                className="absolute flex items-center justify-center rounded-md px-2 py-1 text-sm font-medium"
                style={{
                  ...elementStyle(element),
                  direction: 'rtl',
                  textAlign: element.text_align ?? 'center',
                  fontSize: element.font_size,
                  color: typeof element.style?.color === 'string' ? element.style.color : undefined,
                  backgroundColor: typeof element.style?.background_color === 'string' ? element.style.background_color : 'rgba(255,255,255,0.82)',
                  borderColor: typeof element.style?.border_color === 'string' ? element.style.border_color : undefined,
                  borderWidth: element.style?.border_color ? 1 : undefined,
                  opacity: element.style?.opacity != null ? Number(element.style.opacity) : undefined,
                  borderRadius: element.style?.radius != null ? Number(element.style.radius) : undefined,
                  fontWeight: element.style?.font_weight != null ? String(element.style.font_weight) : undefined,
                }}
              >
                <span className="line-clamp-2">{content}</span>
              </div>
            );
          })}
      </div>
      ))}
      </StationPanel>

      {paged && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => goTo(current - 1)}
            disabled={current === 0}
          >
            <ChevronRight className="ml-1 h-4 w-4" />
            السابق
          </Button>

          <div className="flex-1" />

          <Button
            type="button"
            variant="outline"
            onClick={() => goTo(current + 1)}
            disabled={isLast}
          >
            التالي
            <ChevronLeft className="mr-1 h-4 w-4" />
          </Button>
        </div>
      )}

      {(activityType === 'attendance' || activityType === 'attendance_workshop') && (
        <div className={cn(
          'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm',
          registered ? 'border-green-200 bg-green-50 text-green-700' : 'bg-muted/30 text-muted-foreground',
        )}>
          <CalendarCheck className="h-4 w-4 shrink-0" />
          {attendanceStatusText(registered ? 'attendance_registered' : 'attendance_pending')}
        </div>
      )}
    </div>
  );
}
