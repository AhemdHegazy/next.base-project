import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle, Clock, Lock } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { STATUS_LABEL, STATUS_COLOR } from '@/types/journey';
import type { JourneyData, StepSubmissionSummary } from '@/types/journey';
import { stepNeighbors, stepPath } from '@/lib/journey-progress';
import { shouldRenderVisualActivity } from '@/lib/activity-visual-layout';

import GuidedReadingStep from '@/components/journey/steps/GuidedReadingStep';
import SkillPlanStep from '@/components/journey/steps/SkillPlanStep';
import CompassStep from '@/components/journey/steps/CompassStep';
import AssessmentStep from '@/components/journey/steps/AssessmentStep';
import CommunityForumStep from '@/components/journey/steps/CommunityForumStep';
import { ActivityRenderer } from '@/components/journey/ActivityRenderer';
import { isMigratedActivityType, type ActivityResource } from '@/components/journey/activityRegistry';
import type { AssessmentVisualAction } from '@/components/journey/ActivityVisualCanvas';

/** Refresh step status / server state while the student stays on the activity. */
const POLL_MS = 15_000;

/** Compare only fields that matter for UI so identical polls do not remount forms. */
function stepPayloadFingerprint(payload: StepViewPayload): string {
  return JSON.stringify({
    stepId: payload.step?.id,
    status: payload.submission?.status,
    locked: payload.activity?.locked,
    content: payload.submission?.content_json ?? null,
    attempt: payload.current_attempt ?? null,
    teacherNote: payload.submission?.teacher_note_ar ?? null,
  });
}

/**
 * Types migrated to the unified ActivityRenderer contract render through
 * `ActivityRenderer` (registry + normalised `activity` payload); every other type
 * keeps rendering through the legacy `StepComponent` switch below until migrated.
 *
 * Which types those are is asked of the registry — `isMigratedActivityType()` —
 * rather than kept in a list here, so registering a component is the whole
 * migration and there is no second place to forget.
 */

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
  description_ar?: string | null;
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
    // attendance, passport, badge, progress_report, nominations_view and
    // final_report were removed here by Wave A (T11). reflection,
    // reflection_ambassador and reflection_space were removed by Wave B (T12).
    // They resolve from the activity registry and render through ActivityRenderer.
    default:                  return <div className="text-muted-foreground text-center py-8">نوع نشاط غير معروف: {step.type}</div>;
  }
}

export default function StepViewPage() {
  const { stepId } = useParams<{ stepId: string; stationId: string }>();
  const navigate = useNavigate();

  const [payload, setPayload] = useState<StepViewPayload | null>(null);
  const [journeyData, setJourneyData] = useState<JourneyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingAssessment, setStartingAssessment] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!stepId) return;
    if (!opts?.silent) setLoading(true);
    try {
      const r = await studentApi.steps.get(Number(stepId));
      const d = r.data as StepViewPayload | { data: StepViewPayload };
      const next = 'step' in (d as StepViewPayload) ? (d as StepViewPayload) : (d as { data: StepViewPayload }).data;
      setPayload((prev) => {
        if (opts?.silent && prev && stepPayloadFingerprint(prev) === stepPayloadFingerprint(next)) {
          return prev;
        }
        return next;
      });
    } catch {
      if (!opts?.silent) toast.error('فشل تحميل النشاط');
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [stepId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!stepId) return;
    const tick = () => {
      if (document.visibilityState === 'visible') void load({ silent: true });
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load, stepId]);

  // Loaded for every activity, not just approved ones: the prev/next bar is
  // permanent chrome now, so an untouched activity needs its neighbours too.
  // Status stays in the deps so an approval refreshes the locks and titles.
  useEffect(() => {
    if (!payload?.step.id) {
      setJourneyData(null);
      return;
    }

    let active = true;
    studentApi.journey()
      .then(r => {
        if (!active) return;
        const d = r.data as JourneyData | { data: JourneyData };
        setJourneyData('phases' in (d as JourneyData) ? (d as JourneyData) : (d as { data: JourneyData }).data);
      })
      .catch(() => setJourneyData(null));

    return () => { active = false; };
  }, [payload?.submission?.status, payload?.step.id]);

  const submission = payload?.submission;
  const status = submission?.status;
  // The activities either side of this one on the sheet — plain journey order,
  // so an approved activity still links to the one that follows it rather than
  // jumping the student back to the journey's current step.
  const neighbors = payload && journeyData
    ? stepNeighbors(journeyData.phases, payload.step.id)
    : { prev: null, next: null };
  const asLink = (s: typeof neighbors.next) =>
    s ? { title: s.title_ar, path: stepPath(s.stepId, s.stationId), locked: s.is_locked } : null;
  const prevActivity = asLink(neighbors.prev);
  const nextActivity = asLink(neighbors.next);
  const assessmentVisualState: AssessmentVisualAction['state'] =
    payload?.current_attempt?.status === 'completed' || status === 'submitted' || status === 'approved'
      ? 'assessment_completed'
      : payload?.current_attempt?.status === 'in_progress'
        ? 'assessment_in_progress'
        : 'assessment_not_started';

  const handleAssessmentVisualAction = async () => {
    if (!payload?.assessment_id) {
      toast.error('لم يتم ربط هذا القياس بعد — تواصل مع الميسر');
      return;
    }

    if (assessmentVisualState === 'assessment_completed') {
      if (!payload.current_attempt?.id) {
        toast.error('لم يتم العثور على محاولة القياس لعرض النتائج');
        return;
      }
      navigate(`/assessment/${payload.current_attempt.id}/results`, { state: { stepId: payload.step.id } });
      return;
    }

    if (payload.current_attempt?.status === 'in_progress') {
      navigate(`/assessment/${payload.current_attempt.id}/take`, { state: { stepId: payload.step.id } });
      return;
    }

    setStartingAssessment(true);
    try {
      const res = await studentApi.attempts.start(payload.assessment_id);
      const raw = res.data as { data?: Record<string, unknown> } & Record<string, unknown>;
      const data = (raw.data ?? raw) as { attempt_id?: number };
      if (!data.attempt_id) throw new Error('missing attempt id');
      navigate(`/assessment/${data.attempt_id}/take`, { state: { stepId: payload.step.id, assessmentData: data } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل بدء القياس');
    } finally {
      setStartingAssessment(false);
    }
  };

  const usesVisualActivityRenderer = payload?.activity
    ? isMigratedActivityType(payload.step.type) || shouldRenderVisualActivity(payload.step.type, payload.activity.visual_layout)
    : false;
  const assessmentAction = payload && ['assessment', 'assessment_pre', 'assessment_post'].includes(payload.step.type)
    ? {
        state: assessmentVisualState,
        onClick: handleAssessmentVisualAction,
        loading: startingAssessment,
        disabled: startingAssessment,
      } satisfies AssessmentVisualAction
    : undefined;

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
            {payload.activity && usesVisualActivityRenderer ? (
              <ActivityRenderer
                activity={payload.activity}
                submission={submission ?? null}
                onRefresh={load}
                assessmentAction={assessmentAction}
              />
            ) : (
              <StepComponent payload={payload} onRefresh={load} />
            )}

            {/* Walk the sheet in order — available on every activity, whatever its status. */}
            {(prevActivity || nextActivity) && (
              <nav
                aria-label="التنقل بين الأنشطة"
                className="flex items-stretch gap-2 border-t pt-4"
              >
                {prevActivity ? (
                  <Button
                    asChild={!prevActivity.locked}
                    variant="outline"
                    disabled={prevActivity.locked}
                    className="h-auto min-w-0 flex-1 justify-start py-2.5"
                  >
                    {prevActivity.locked ? (
                      <span className="flex items-center">
                        <Lock className="ml-2 h-4 w-4 shrink-0" />
                        <span className="min-w-0 text-right">
                          <span className="block text-[11px] text-muted-foreground">النشاط السابق</span>
                          <span className="block truncate text-sm font-medium">{prevActivity.title}</span>
                        </span>
                      </span>
                    ) : (
                      <Link to={prevActivity.path}>
                        <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                        <span className="min-w-0 text-right">
                          <span className="block text-[11px] text-muted-foreground">النشاط السابق</span>
                          <span className="block truncate text-sm font-medium">{prevActivity.title}</span>
                        </span>
                      </Link>
                    )}
                  </Button>
                ) : (
                  <div className="flex-1" />
                )}

                {nextActivity ? (
                  <Button
                    asChild={!nextActivity.locked}
                    variant={nextActivity.locked ? 'outline' : 'default'}
                    disabled={nextActivity.locked}
                    className="h-auto min-w-0 flex-1 justify-end py-2.5"
                  >
                    {nextActivity.locked ? (
                      <span className="flex items-center">
                        <span className="min-w-0 text-left">
                          <span className="block text-[11px] text-muted-foreground">النشاط التالي — مقفل</span>
                          <span className="block truncate text-sm font-medium">{nextActivity.title}</span>
                        </span>
                        <Lock className="mr-2 h-4 w-4 shrink-0" />
                      </span>
                    ) : (
                      <Link to={nextActivity.path}>
                        <span className="min-w-0 text-left">
                          <span className="block text-[11px] opacity-80">النشاط التالي</span>
                          <span className="block truncate text-sm font-medium">{nextActivity.title}</span>
                        </span>
                        <ArrowLeft className="mr-2 h-4 w-4 shrink-0" />
                      </Link>
                    )}
                  </Button>
                ) : (
                  <div className="flex-1" />
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </StudentLayout>
  );
}
