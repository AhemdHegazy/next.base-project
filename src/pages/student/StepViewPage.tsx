import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle, Clock, Lock } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { STATUS_LABEL, STATUS_COLOR } from '@/types/journey';
import type { StepSubmissionSummary } from '@/types/journey';

import AttendanceStep from '@/components/journey/steps/AttendanceStep';
import ReflectionStep from '@/components/journey/steps/ReflectionStep';
import ReflectionSpaceStep from '@/components/journey/steps/ReflectionSpaceStep';
import GuidedReadingStep from '@/components/journey/steps/GuidedReadingStep';
import SkillPlanStep from '@/components/journey/steps/SkillPlanStep';
import CompassStep from '@/components/journey/steps/CompassStep';
import AssessmentStep from '@/components/journey/steps/AssessmentStep';
import PassportStep from '@/components/journey/steps/PassportStep';
import CommunityForumStep from '@/components/journey/steps/CommunityForumStep';
import ProgressReportStep from '@/components/journey/steps/ProgressReportStep';
import NominationsStep from '@/components/journey/steps/NominationsStep';
import FinalReportStep from '@/components/journey/steps/FinalReportStep';
import { ActivityRenderer } from '@/components/journey/ActivityRenderer';
import type { ActivityResource } from '@/components/journey/activityRegistry';

/**
 * Types migrated to the unified ActivityRenderer contract. These render through
 * `ActivityRenderer` (registry + normalised `activity` payload); every other type
 * keeps rendering through the legacy `StepComponent` switch below until migrated.
 */
const MIGRATED_ACTIVITY_TYPES = new Set(['knowledge_map']);

export interface StepData {
  id: number;
  title_ar: string;
  title_en: string;
  type: string;
  is_primary: boolean;
  grade_upper?: number | null;
  grade_lower?: number | null;
  approval_indicator: string;
  criterion_upper_ar?: string | null;
  criterion_lower_ar?: string | null;
  config_json?: Record<string, unknown> | null;
}

export interface CategoryScoreItem {
  category?: { id: number; name_ar: string } | null;
  score_percentage: number;
  earned_points?: number;
  total_points?: number;
  level?: { name_ar: string; color?: string | null } | null;
}

export interface SkillScoreItem {
  skill_id: number;
  skill_name_ar: string;
  score_percentage: number;
  earned_points?: number;
  total_points?: number;
  category?: { id: number; name_ar: string } | null;
}

export interface ReadingCategoryItem {
  category_id: number;
  name_ar: string;
  name_en?: string;
  prompt_ar?: string | null;
  score_percentage?: number | null;
}

export interface CompassCategoryItem {
  category_id: number;
  name_ar: string;
  name_en?: string | null;
  score_percentage: number;
  earned_points: number;
  total_points: number;
  level?: { name_ar: string; color?: string | null } | null;
}

export interface CompassData {
  categories: CompassCategoryItem[];
  top_category_id: number | null;
}

export interface StepViewPayload {
  step: StepData;
  submission: StepSubmissionSummary | null;
  /** Unified activity contract for types migrated to ActivityRenderer. */
  activity?: ActivityResource | null;
  top_skills?: unknown[];
  assessment_id?: number | null;
  current_attempt?: { id: number; status: string } | null;
  pre_category_scores?: CategoryScoreItem[];
  pre_skill_scores?: SkillScoreItem[];
  reading_categories?: ReadingCategoryItem[];
  /** The four skill domains — community_forum's worksheet grid. */
  categories?: { id: number; name_ar: string; name_en?: string }[];
  plan?: import('@/types/plan').Plan | null;
  assessment_summary?: import('@/types/plan').AssessmentSummary | null;
  plan_options?: import('@/types/plan').PlanOptions | null;
  compass?: CompassData | null;
  /** compass Part A/B and knowledge_map both read `skills` — one shape, mutually exclusive steps. */
  skills?: import('@/components/journey/steps/CompassStep').SkillOption[];
  career_paths?: import('@/components/journey/steps/CompassStep').CareerPathOption[];
  /** knowledge_map: القيم المرتبطة, the career paths grouped by domain. */
  related_values?: import('@/components/journey/steps/KnowledgeMapStep').RelatedValueOption[];
}

function TeacherNote({ note }: { note?: string | null }) {
  if (!note) return null;
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-4 text-sm">
      <p className="text-xs font-medium text-blue-600 mb-1">ملاحظة الميسر</p>
      <p>{note}</p>
    </div>
  );
}

function StepComponent({ payload, onRefresh }: { payload: StepViewPayload; onRefresh: () => void }) {
  const { step, submission } = payload;
  const isApproved = submission?.status === 'approved';

  const props = { step, submission, onRefresh, readOnly: isApproved };

  switch (step.type) {
    case 'attendance':        return <AttendanceStep {...props} />;
    case 'reflection_space':  return <ReflectionSpaceStep {...props} preCategoryScores={payload.pre_category_scores ?? []} preSkillScores={payload.pre_skill_scores ?? []} />;
    case 'reflection':
      if (step.config_json?.subtype === 'space') {
        return <ReflectionSpaceStep {...props} preCategoryScores={payload.pre_category_scores ?? []} preSkillScores={payload.pre_skill_scores ?? []} />;
      }
      return <ReflectionStep {...props} />;
    case 'reflection_ambassador': return <ReflectionStep {...props} />;
    case 'guided_reading':
      return <GuidedReadingStep {...props} readingCategories={payload.reading_categories ?? []} />;
    case 'skill_plan':        return <SkillPlanStep {...props} plan={payload.plan ?? null} assessmentSummary={payload.assessment_summary ?? null} planOptions={payload.plan_options ?? null} />;
    case 'community_forum':   return <CommunityForumStep {...props} categories={payload.categories ?? []} />;
    case 'compass':
      return <CompassStep {...props}
        topSkills={payload.top_skills ?? []} compass={payload.compass ?? null}
        skills={payload.skills ?? []} careerPaths={payload.career_paths ?? []} />;
    case 'assessment':
    case 'assessment_pre':
    case 'assessment_post':
      return <AssessmentStep {...props} assessmentId={payload.assessment_id} currentAttempt={payload.current_attempt} />;
    case 'passport':
    case 'badge':             return <PassportStep {...props} />;
    case 'progress_report':   return <ProgressReportStep {...props} />;
    case 'nominations_view':  return <NominationsStep {...props} />;
    case 'final_report':      return <FinalReportStep {...props} />;
    default:                  return <div className="text-muted-foreground text-center py-8">نوع نشاط غير معروف: {step.type}</div>;
  }
}

export default function StepViewPage() {
  const { stepId } = useParams<{ stepId: string; stationId: string }>();
  const navigate = useNavigate();

  const [payload, setPayload] = useState<StepViewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    studentApi.steps.get(Number(stepId))
      .then(r => {
        const d = r.data as StepViewPayload | { data: StepViewPayload };
        setPayload('step' in (d as StepViewPayload) ? (d as StepViewPayload) : (d as { data: StepViewPayload }).data);
      })
      .catch(() => toast.error('فشل تحميل النشاط'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [stepId]);

  const submission = payload?.submission;
  const status = submission?.status;

  return (
    <StudentLayout title={payload?.step.title_ar ?? 'النشاط'}>
      <div className="mmmax-w-2xl mx-auto space-y-5" dir="rtl">
        {/* Back nav */}
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowRight className="h-4 w-4 ml-1" />
          رجوع
        </Button>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && payload && (
          <>
            {/* Header */}
            <div className="space-y-1">
              <div className="flex items-start gap-3">
                <h1 className="text-xl font-bold flex-1">{payload.step.title_ar}</h1>
                {status && (
                  <span className={cn('text-xs px-2.5 py-1 rounded-full font-medium shrink-0 flex items-center gap-1', STATUS_COLOR[status])}>
                    {status === 'approved' && <CheckCircle className="h-3 w-3" />}
                    {status === 'submitted' && <Clock className="h-3 w-3" />}
                    {STATUS_LABEL[status]}
                  </span>
                )}
              </div>
            </div>

            {/* Teacher note */}
            <TeacherNote note={submission?.teacher_note_ar} />

            {/* Step content */}
            {payload.activity && MIGRATED_ACTIVITY_TYPES.has(payload.step.type) ? (
              <ActivityRenderer activity={payload.activity} submission={submission ?? null} onRefresh={load} />
            ) : (
              <StepComponent payload={payload} onRefresh={load} />
            )}
          </>
        )}
      </div>
    </StudentLayout>
  );
}
