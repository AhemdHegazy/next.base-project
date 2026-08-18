export interface StepSubmissionSummary {
  id: number;
  status: 'not_started' | 'in_progress' | 'submitted' | 'approved';
  grade_awarded?: number | null;
  teacher_note_ar?: string | null;
  attempt_id?: number | null;
  approved_at?: string | null;
  updated_at?: string | null;
  content_json?: Record<string, unknown> | null;
}

export interface JourneyStep {
  id: number;
  title_ar: string;
  title_en: string;
  type: string;
  order: number;
  is_primary: boolean;
  duration_hours?: number | null;
  duration_minutes?: number | null;
  grade_upper?: number | null;
  grade_lower?: number | null;
  approval_indicator: string;
  criterion_upper_ar?: string | null;
  criterion_lower_ar?: string | null;
  config_json?: Record<string, unknown> | null;
  assessment_id?: number | null;
  completed_attempt_id?: number | null;
  is_locked: boolean;
  submission?: StepSubmissionSummary | null;
}

export interface JourneyStation {
  id: number;
  title_ar: string;
  title_en: string;
  order: number;
  duration_hours?: number | null;
  is_locked: boolean;
  steps: JourneyStep[];
}

export interface JourneyPhase {
  id: number;
  title_ar: string;
  title_en: string;
  order: number;
  duration_hours?: number | null;
  is_external: boolean;
  is_locked: boolean;
  stations: JourneyStation[];
  activities?: JourneyStep[];
}

export interface JourneyProgress {
  earned_points: number;
  total_points: number;
  score_percentage: number;
  approved_count: number;
  submitted_count?: number;
  total_steps: number;
}

export interface JourneySummary {
  id: number;
  title_ar: string;
  title_en: string;
  /** Absolute points earning جواز المعرفة. null = the admin disabled issuance. */
  passport_threshold?: number | null;
  /** Absolute points earning شارة المؤثر. null = the admin disabled issuance. */
  badge_threshold?: number | null;
}

export interface JourneyData {
  journey: JourneySummary | null;
  phases: JourneyPhase[];
  progress: JourneyProgress;
  /** false until a facilitator (ميسّر) is assigned — the journey stays gated. */
  has_teacher: boolean;
}

export interface JourneyAdmin {
  id: number;
  title_ar: string;
  title_en: string;
  description_ar?: string;
  description_en?: string;
  is_active: boolean;
  passport_threshold?: number | null;
  badge_threshold?: number | null;
  phases_count?: number;
}

export const STATUS_LABEL: Record<string, string> = {
  not_started: 'لم تبدأ',
  in_progress: 'جارٍ',
  submitted:   'قيد المراجعة',
  approved:    'معتمدة',
};

export const STATUS_COLOR: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-600',
  in_progress: 'bg-blue-100 text-blue-700',
  submitted:   'bg-amber-100 text-amber-700',
  approved:    'bg-green-100 text-green-700',
};

/**
 * The one step-type label map, shared by the admin editor and the student views.
 *
 * It lives here rather than in StepListPage so student-facing components can read
 * it without pulling AdminLayout into their bundle. StepListPage re-exports it,
 * so existing `from '@/pages/admin/StepListPage'` imports keep working.
 */
export const STEP_TYPE_LABELS: Record<string, string> = {
  step:                   'نشاط',
  attendance:             'حضور (لقاء/مجلس السفراء)',
  attendance_workshop:    'حضور (ورشة)',
  reflection_ambassador:  'تأمل — مجالس السفراء',
  reflection_space:       'تأمل — مساحات التأمل',
  guided_reading:         'قراءة موجهة',
  skill_plan:      'خطة مهارية',
  community_forum: 'مجتمع التطبيق',
  knowledge_map:   'خريطة المعرفة',
  compass:          'البوصلة المهارية',
  assessment_pre:   'قياس مهاري قبلي',
  assessment_post:  'قياس مهاري بعدي',
  passport:         'جواز المعرفة',
  badge:           'تفعيل التحفيز',
  progress_report: 'مستوى التقدم',
  nominations_view:'الاحتفاءات',
  final_report:    'التقرير النهائي',
};
