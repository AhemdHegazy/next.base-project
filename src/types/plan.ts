export type PlanItemType =
  | 'strengths_point'
  | 'fields_of_development'
  | 'goals_selection'
  | 'followup_activities'
  | 'followup_challenges'
  | 'followup_future_steps'
  | 'guidelines';

export const PLAN_ITEM_TYPE_LABELS: Record<PlanItemType, string> = {
  strengths_point: 'نقاط القوة وأوجه التأثير',
  fields_of_development: 'مجالات التطوير',
  goals_selection: 'الأهداف',
  followup_activities: 'أنشطة المتابعة',
  followup_challenges: 'التحديات',
  followup_future_steps: 'الخطوات المستقبلية',
  guidelines: 'إرشادات عامة',
};

export interface PlanSection {
  id: number;
  plan_id?: number;
  item_type: PlanItemType;
  category_id?: number | null;
  description: string | null;
  order: number;
}

export interface PlanWork {
  id: number;
  plan_id?: number;
  category_id: number | null;
  skill_id: number | null;
  goal: string | null;
  activity: string | null;
  period: string | null;
  support: string | null;
  indicator: string | null;
  order: number;
}

export interface Plan {
  id: number;
  activity_id: number;
  student_id: number;
  journey_id: number | null;
  assessment_attempt_id: number | null;
  step_submission_id: number | null;
  comment: string | null;
  sections: PlanSection[];
  works: PlanWork[];
  updated_at?: string | null;
}

export interface PlanCategoryOption {
  id: number;
  name_ar: string;
  name_en?: string | null;
}

export interface PlanSkillOption {
  id: number;
  name_ar: string;
  name_en?: string | null;
  icon?: string | null;
  color?: string | null;
  /** Used to filter skills by the selected المجال in the work-row dialog. */
  category_id?: number | null;
}

export interface PlanOptions {
  categories: PlanCategoryOption[];
  skills: PlanSkillOption[];
}

export interface AssessmentCategoryScore {
  category_id: number;
  name_ar?: string | null;
  name_en?: string | null;
  earned_points: number;
  total_points: number;
  score_percentage: number;
  level: { id: number; name_ar?: string; name_en?: string; color?: string | null } | null;
  recommendations: Array<{
    id: number;
    title_ar?: string | null;
    body_ar?: string | null;
    type?: string | null;
  }>;
}

export interface AssessmentSkillScore {
  skill_id: number;
  name_ar?: string | null;
  name_en?: string | null;
  icon?: string | null;
  color?: string | null;
  earned_points: number;
  total_points: number;
  score_percentage: number;
}

export interface AssessmentSummary {
  attempt: {
    id: number;
    assessment_id: number;
    status: string;
    total_score_percentage: number | null;
    passed: boolean | null;
    completed_at: string | null;
    level: { id: number; name_ar?: string; name_en?: string; color?: string | null } | null;
  } | null;
  category_scores: AssessmentCategoryScore[];
  skill_scores: AssessmentSkillScore[];
}

export const SECTION_GROUPS: Array<{ title: string; items: PlanItemType[] }> = [
  {
    title: 'القسم الأول: التأمل في نتائج التقييم',
    items: ['strengths_point', 'fields_of_development'],
  },
  {
    title: 'القسم الثاني: الأهداف الذكية والتطويرية',
    items: ['goals_selection'],
  },
  // القسم الثالث is خطة العمل (WorksTable) — rendered separately in SkillPlanStep.
  {
    title: 'القسم الرابع: التقويم والمتابعة',
    items: ['followup_activities', 'followup_challenges', 'followup_future_steps'],
  },
];

/** Types still creatable from the student UI (guidelines retired). */
export const CREATABLE_PLAN_ITEM_TYPES: PlanItemType[] = [
  'strengths_point',
  'fields_of_development',
  'goals_selection',
  'followup_activities',
  'followup_challenges',
  'followup_future_steps',
];

/** Section kinds that require choosing a المجال. */
export const PLAN_ITEM_TYPES_WITH_CATEGORY: PlanItemType[] = [
  'strengths_point',
  'fields_of_development',
  'goals_selection',
  'followup_activities',
];

export const SECTION_MODAL_TITLES: Record<PlanItemType, { create: string; edit: string }> = {
  strengths_point: {
    create: 'إضافة نقاط القوة وأوجه التأثير',
    edit: 'تعديل نقاط القوة وأوجه التأثير',
  },
  fields_of_development: {
    create: 'إضافة مجالات التطوير',
    edit: 'تعديل مجالات التطوير',
  },
  goals_selection: {
    create: 'إضافة الأهداف الذكية والتطويرية',
    edit: 'تعديل الأهداف الذكية والتطويرية',
  },
  followup_activities: {
    create: 'إضافة أنشطة المتابعة',
    edit: 'تعديل أنشطة المتابعة',
  },
  followup_challenges: {
    create: 'إضافة تحديات',
    edit: 'تعديل تحديات',
  },
  followup_future_steps: {
    create: 'إضافة الخطوات المستقبلية',
    edit: 'تعديل الخطوات المستقبلية',
  },
  guidelines: {
    create: 'إضافة إرشادات عامة',
    edit: 'تعديل إرشادات عامة',
  },
};

/** Button label next to + in each section group. */
export const SECTION_ADD_BUTTON_LABELS: Partial<Record<PlanItemType, string>> = {
  strengths_point: 'نقاط القوة وأوجه التأثير',
  fields_of_development: 'مجالات التطوير',
  goals_selection: 'إضافة هدف',
  followup_activities: 'أنشطة المتابعة',
  followup_challenges: 'تحديات',
  followup_future_steps: 'الخطوات المستقبلية',
};