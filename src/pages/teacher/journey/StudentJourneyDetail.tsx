import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle, ChevronDown, ChevronRight, Circle, Clock } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { MarkdownContent } from '@/components/journey/MarkdownContent';
import { GuidedReadingContentPreview } from '@/components/journey/steps/GuidedReadingStep';
import { CompassContentView, type CompassContent } from '@/components/journey/steps/CompassContentView';
import {
  CommunityForumContentView,
  type CommunityForumContent,
} from '@/components/journey/steps/CommunityForumContentView';
import {
  KnowledgeMapContentView,
  type KnowledgeMapContent,
} from '@/components/journey/steps/KnowledgeMapContentView';
import {
  SkillPlanAssessmentSummary,
  SkillPlanSectionGroups,
  SkillPlanWorksTable,
} from '@/components/journey/steps/SkillPlanStep';
import type {
  AssessmentSummary,
  Plan,
  PlanOptions,
} from '@/types/plan';
import { cn } from '@/lib/utils';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';
import { PassportDownloads } from '@/components/passport/PassportDownloads';
import { PassportPreview } from '@/components/passport/PassportPreview';
import { StationProgressCounts, type Counts } from '@/components/teacher/StationProgressCounts';

interface StepRow {
  id: number;
  title_ar: string;
  type: string;
  order: number;
  is_primary?: boolean;
  grade_upper?: number | null;
  grade_lower?: number | null;
  approval_indicator?: string | null;
  criterion_upper_ar?: string | null;
  criterion_lower_ar?: string | null;
  reading_categories?: { category_id: number; name_ar: string }[];
  submission?: {
    id: number;
    status: string;
    grade_awarded?: number | null;
    content_json?: Record<string, unknown> | null;
    teacher_note_ar?: string | null;
    updated_at?: string;
  } | null;
}

interface StationRow {
  id: number;
  title_ar: string;
  order: number;
  duration_hours?: number | null;
  steps: StepRow[];
  counts?: Counts;
}

interface PhaseRow {
  id: number;
  title_ar: string;
  order: number;
  duration_hours?: number | null;
  stations: StationRow[];
  activities: StepRow[];
  counts?: Counts;
}

interface DetailData {
  student: { id: number; name: string };
  journey?: { id: number; title_ar: string } | null;
  phases: PhaseRow[];
  earned: number;
  total_points: number;
  passport?: PassportSummary | null;
  counts?: Counts;
}

interface StepDraft {
  present: boolean;
  tier: 'upper' | 'lower';
  note: string;
}

const STATUS_ICON = {
  approved:    <CheckCircle className="h-4 w-4 text-green-600" />,
  submitted:   <Clock className="h-4 w-4 text-amber-500" />,
  in_progress: <Circle className="h-4 w-4 text-blue-500" />,
  not_started: <Circle className="h-4 w-4 text-muted-foreground" />,
};
const STATUS_LABEL: Record<string, string> = {
  approved: 'معتمدة', submitted: 'قيد المراجعة', in_progress: 'جارٍ', not_started: 'لم تبدأ',
};
const STATUS_BG: Record<string, string> = {
  approved: 'bg-green-50 border-green-200 dark:bg-green-950/30',
  submitted: 'bg-amber-50 border-amber-200 dark:bg-amber-950/30',
  in_progress: 'bg-blue-50 border-blue-200 dark:bg-blue-950/30',
  not_started: '',
};

const TYPE_LABEL: Record<string, string> = {
  attendance: 'حضور', attendance_workshop: 'حضور ورشة', reflection: 'تأمل', reflection_ambassador: 'تأمل — مجالس السفراء',
  reflection_space: 'تأمل — مساحات التأمل', guided_reading: 'قراءة موجهة',
  skill_plan: 'خطة مهارية', community_forum: 'مجتمع التطبيق', knowledge_map: 'خريطة المعرفة',
  compass: 'البوصلة', assessment: 'قياس', assessment_pre: 'قياس قبلي', assessment_post: 'قياس بعدي',
  passport: 'جواز', badge: 'شارة', progress_report: 'تقرير التقدم',
  nominations_view: 'الاحتفاءات', final_report: 'التقرير النهائي', step: 'نشاط',
};

const SUBMISSION_TYPES = new Set([
  'reflection', 'reflection_ambassador', 'reflection_space',
  'guided_reading', 'skill_plan', 'compass', 'community_forum', 'knowledge_map',
]);

const ASSESSMENT_TYPES = new Set(['assessment', 'assessment_pre', 'assessment_post']);

function collectSteps(phases: PhaseRow[]): StepRow[] {
  return phases.flatMap(p => [
    ...p.stations.flatMap(s => s.steps),
    ...p.activities,
  ]);
}

function needsFacilitatorAction(step: StepRow): boolean {
  if (step.approval_indicator === 'automated') return false;
  if (step.approval_indicator === 'facilitator_dropdown') return true;
  return step.type === 'attendance' || step.type === 'attendance_workshop' || SUBMISSION_TYPES.has(step.type);
}

function defaultDraft(step: StepRow): StepDraft {
  const status = step.submission?.status ?? 'not_started';
  return {
    present: status === 'approved',
    tier: 'upper',
    note: step.submission?.teacher_note_ar ?? '',
  };
}

function ContentPreview({
  type,
  content,
  readingCategories,
  planPayload,
  planLoading,
}: {
  type: string;
  content: Record<string, unknown> | null | undefined;
  readingCategories?: { category_id: number; name_ar: string }[];
  planPayload?: {
    plan: Plan;
    assessment_summary: AssessmentSummary | null;
    plan_options: PlanOptions;
  } | null;
  planLoading?: boolean;
}) {
  if (type === 'skill_plan') {
    if (planLoading) {
      return <p className="text-sm text-muted-foreground">جارٍ تحميل تفاصيل الخطة…</p>;
    }
    if (planPayload) {
      return (
        <div className="space-y-4">
          <SkillPlanAssessmentSummary summary={planPayload.assessment_summary} />
          <SkillPlanSectionGroups
            plan={planPayload.plan}
            categories={planPayload.plan_options?.categories ?? []}
            editable={false}
            onAdd={() => {}}
            onEdit={() => {}}
            onDelete={() => {}}
            worksSlot={(
              <SkillPlanWorksTable
                plan={planPayload.plan}
                categories={planPayload.plan_options?.categories ?? []}
                skills={planPayload.plan_options?.skills ?? []}
                editable={false}
                onAdd={() => {}}
                onEdit={() => {}}
                onDelete={() => {}}
              />
            )}
          />
        </div>
      );
    }
    return <p className="text-sm text-muted-foreground italic">لا يوجد محتوى مقدَّم بعد</p>;
  }

  if (!content) return <p className="text-sm text-muted-foreground italic">لا يوجد محتوى مقدَّم بعد</p>;

  if (type === 'reflection' || type === 'reflection_ambassador' || type === 'reflection_space') {
    return <MarkdownContent content={(content.text as string) ?? ''} />;
  }
  if (type === 'guided_reading') {
    return <GuidedReadingContentPreview content={content} categories={readingCategories} />;
  }
  if (type === 'community_forum') {
    return <CommunityForumContentView content={content as CommunityForumContent} />;
  }
  if (type === 'knowledge_map') {
    return <KnowledgeMapContentView content={content as KnowledgeMapContent} />;
  }
  if (type === 'compass') {
    return <CompassContentView content={content as CompassContent} />;
  }
  return null;
}

interface StepActionCardProps {
  step: StepRow;
  expanded: boolean;
  draft: StepDraft;
  saving: boolean;
  onToggle: () => void;
  onDraftChange: (patch: Partial<StepDraft>) => void;
  onSaveAttendance: () => void;
  onApprove: () => void;
  planPayload: SubmissionPlanPayload | null;
  planLoading: boolean;
}

export type SubmissionPlanPayload = {
  plan: Plan;
  assessment_summary: AssessmentSummary | null;
  plan_options: PlanOptions;
};

function StepActionCard({
  step, expanded, draft, saving, onToggle, onDraftChange, onSaveAttendance, onApprove,
  planPayload, planLoading,
}: StepActionCardProps) {
  const status = step.submission?.status ?? 'not_started';
  const actionable = needsFacilitatorAction(step);
  const isAttendance = step.type === 'attendance' || step.type === 'attendance_workshop';
  const canApproveSubmission = SUBMISSION_TYPES.has(step.type) && status === 'submitted' && step.submission;
  const canApproveAssessment = ASSESSMENT_TYPES.has(step.type) && status === 'submitted' && step.submission;
  const isApproved = status === 'approved';

  return (
    <div className={cn('rounded-lg border bg-card overflow-hidden', STATUS_BG[status])}>
      <button
        type="button"
        className="w-full p-3 flex items-center gap-3 text-right hover:bg-muted/30 transition-colors"
        onClick={() => actionable && onToggle()}
        disabled={!actionable}
      >
        {STATUS_ICON[status as keyof typeof STATUS_ICON] ?? STATUS_ICON.not_started}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm">{step.title_ar}</p>
          <p className="text-xs text-muted-foreground pt-2">
            {TYPE_LABEL[step.type] ?? step.type}
            {step.grade_upper != null && ` · حتى ${step.grade_upper} نقطة`}
          </p>
        </div>
        <div className="text-left shrink-0 space-y-0.5">
          <p className={cn('text-xs font-medium',
            status === 'approved' ? 'text-green-600' :
            status === 'submitted' ? 'text-amber-600' : 'text-muted-foreground'
          )}>
            {STATUS_LABEL[status]}
          </p>
          {step.submission?.grade_awarded != null && (
            <p className="text-xs text-green-600 font-semibold">{step.submission.grade_awarded} نقطة</p>
          )}
        </div>
        {actionable && (
          <ChevronDown className={cn('h-4 w-4 text-muted-foreground shrink-0 transition-transform', expanded && 'rotate-180')} />
        )}
      </button>

      {expanded && actionable && (
        <div className="border-t px-3 pb-3 pt-2.5 space-y-3 bg-background/60">
          {(step.criterion_upper_ar || step.criterion_lower_ar) && (
            <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1">
              {step.criterion_upper_ar && <p><span className="font-medium">مؤثر: </span>{step.criterion_upper_ar}</p>}
              {!step.is_primary && step.criterion_lower_ar && (
                <p><span className="font-medium">عادي: </span>{step.criterion_lower_ar}</p>
              )}
            </div>
          )}

          {isApproved && (
            <div className="rounded-lg border border-green-200 bg-green-50 dark:bg-green-950/20 p-3 space-y-1">
              <p className="text-sm font-medium text-green-700">✓ معتمدة — {step.submission?.grade_awarded} نقطة</p>
              {step.submission?.teacher_note_ar && (
                <p className="text-sm text-muted-foreground">{step.submission.teacher_note_ar}</p>
              )}
            </div>
          )}

          {isAttendance && !isApproved && (
            <>
              <div className="space-y-1">
                <Label>حالة الحضور</Label>
                <Select
                  value={draft.present ? 'present' : 'absent'}
                  onValueChange={v => onDraftChange({ present: v === 'present' })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="present">حاضر — {step.grade_upper ?? 0} نقطة</SelectItem>
                    <SelectItem value="absent">غائب — 0 نقطة</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>ملاحظة التوجيه (اختياري)</Label>
                <Textarea
                  rows={3}
                  placeholder="اكتب ملاحظة للطالب…"
                  value={draft.note}
                  onChange={e => onDraftChange({ note: e.target.value })}
                />
              </div>
              <Button className="w-full" disabled={saving} onClick={onSaveAttendance}>
                {saving ? 'جارٍ الحفظ…' : 'اعتماد وإنهاء النشاط'}
              </Button>
            </>
          )}

          {SUBMISSION_TYPES.has(step.type) && !isApproved && (
            <>
              <div className="space-y-1">
                <Label>تقديم الطالب</Label>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <ContentPreview
                    type={step.type}
                    content={step.submission?.content_json}
                    readingCategories={step.reading_categories}
                    planPayload={planPayload}
                    planLoading={planLoading}
                  />
                </div>
              </div>
              {canApproveSubmission ? (
                <>
                  {!step.is_primary && (
                    <div className="space-y-1">
                      <Label>مستوى الاعتماد</Label>
                      <Select value={draft.tier} onValueChange={v => onDraftChange({ tier: v as 'upper' | 'lower' })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="upper">مؤثر — {step.grade_upper ?? '—'} نقطة</SelectItem>
                          <SelectItem value="lower">عادي — {step.grade_lower ?? '—'} نقطة</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>ملاحظة التوجيه (اختياري)</Label>
                    <Textarea
                      rows={3}
                      placeholder="اكتب ملاحظة للطالب…"
                      value={draft.note}
                      onChange={e => onDraftChange({ note: e.target.value })}
                    />
                  </div>
                  <Button className="w-full" disabled={saving} onClick={onApprove}>
                    {saving ? 'جارٍ الاعتماد…' : 'اعتماد وإنهاء النشاط'}
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">في انتظار تقديم الطالب لهذا النشاط.</p>
              )}
            </>
          )}

          {ASSESSMENT_TYPES.has(step.type) && !isApproved && (
            <>
              <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
                {canApproveAssessment
                  ? 'أكمل الطالب القياس المهاري — راجع النتيجة ثم اعتمد النشاط.'
                  : 'في انتظار إكمال الطالب للقياس المهاري.'}
              </div>
              {canApproveAssessment && (
                <>
                  {!step.is_primary && (
                    <div className="space-y-1">
                      <Label>مستوى الاعتماد</Label>
                      <Select value={draft.tier} onValueChange={v => onDraftChange({ tier: v as 'upper' | 'lower' })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="upper">مؤثر — {step.grade_upper ?? '—'} نقطة</SelectItem>
                          <SelectItem value="lower">عادي — {step.grade_lower ?? '—'} نقطة</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>ملاحظة التوجيه (اختياري)</Label>
                    <Textarea
                      rows={3}
                      placeholder="اكتب ملاحظة للطالب…"
                      value={draft.note}
                      onChange={e => onDraftChange({ note: e.target.value })}
                    />
                  </div>
                  <Button className="w-full" disabled={saving} onClick={onApprove}>
                    {saving ? 'جارٍ الاعتماد…' : 'اعتماد وإنهاء النشاط'}
                  </Button>
                </>
              )}
            </>
          )}

          {actionable && !isAttendance && !SUBMISSION_TYPES.has(step.type) && !ASSESSMENT_TYPES.has(step.type) && !isApproved && (
            <p className="text-sm text-muted-foreground">لا يتوفر إجراء مباشر لهذا النوع من الأنشطة.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function StudentJourneyDetail() {
  const { studentId } = useParams<{ studentId: string }>();
  const navigate = useNavigate();
  const sid = Number(studentId);
  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedStepId, setExpandedStepId] = useState<number | null>(null);
  const [expandedPhases, setExpandedPhases] = useState<Set<number>>(new Set());
  const [expandedStations, setExpandedStations] = useState<Set<number>>(new Set());
  const [drafts, setDrafts] = useState<Record<number, StepDraft>>({});
  const [savingStepId, setSavingStepId] = useState<number | null>(null);
  const [planPayloads, setPlanPayloads] = useState<Record<number, SubmissionPlanPayload>>({});
  const [planLoadingStepId, setPlanLoadingStepId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const r = await teacherApi.journey.studentDetail(sid);
      const d = r.data as DetailData | { data: DetailData };
      const payload = 'student' in (d as DetailData) ? d as DetailData : (d as { data: DetailData }).data;
      setData(payload);

      const init: Record<number, StepDraft> = {};
      collectSteps(payload.phases).forEach(step => { init[step.id] = defaultDraft(step); });
      setDrafts(init);

      // Expand first non-empty phase and its stations by default
      const defaultPhases = new Set<number>();
      const defaultStations = new Set<number>();
      const firstPhase = payload.phases[0];
      if (firstPhase) {
        defaultPhases.add(firstPhase.id);
        firstPhase.stations.forEach(s => defaultStations.add(s.id));
      }
      setExpandedPhases(defaultPhases);
      setExpandedStations(defaultStations);
    } catch {
      toast.error('فشل تحميل بيانات الطالب');
    } finally {
      setLoading(false);
    }
  }, [sid]);

  useEffect(() => { load(); }, [load]);

  const updateDraft = (stepId: number, patch: Partial<StepDraft>) =>
    setDrafts(prev => ({ ...prev, [stepId]: { ...prev[stepId], ...patch } }));

  const toggleExpand = (step: StepRow) => {
    setExpandedStepId(prev => (prev === step.id ? null : step.id));
    if (!drafts[step.id]) {
      setDrafts(prev => ({ ...prev, [step.id]: defaultDraft(step) }));
    }
    if (step.type === 'skill_plan' && step.submission && !planPayloads[step.id]) {
      setPlanLoadingStepId(step.id);
      teacherApi.submissions.get(step.submission.id)
        .then(r => {
          const d = r.data as unknown as { plan_payload?: SubmissionPlanPayload | null };
          const raw = 'plan_payload' in (d as { plan_payload?: SubmissionPlanPayload | null })
            ? d as { plan_payload?: SubmissionPlanPayload | null }
            : (d as { data?: { plan_payload?: SubmissionPlanPayload | null } }).data ?? d;
          if (raw.plan_payload) {
            setPlanPayloads(prev => ({ ...prev, [step.id]: raw.plan_payload! }));
          }
        })
        .catch(() => toast.error('فشل تحميل تفاصيل الخطة'))
        .finally(() => setPlanLoadingStepId(null));
    }
  };

  const togglePhase = (id: number) =>
    setExpandedPhases(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const toggleStation = (id: number) =>
    setExpandedStations(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const saveAttendance = async (step: StepRow) => {
    const draft = drafts[step.id] ?? defaultDraft(step);
    setSavingStepId(step.id);
    try {
      await teacherApi.attendance.save(step.id, [{
        student_id: sid,
        present: draft.present,
        note_ar: draft.note.trim() || undefined,
      }]);
      toast.success(draft.present ? 'تم تسجيل الحضور واعتماد النشاط' : 'تم تسجيل الغياب');
      await load();
      setExpandedStepId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل حفظ الحضور');
    } finally {
      setSavingStepId(null);
    }
  };

  const approveSubmission = async (step: StepRow) => {
    if (!step.submission) return;
    const draft = drafts[step.id] ?? defaultDraft(step);
    setSavingStepId(step.id);
    try {
      await teacherApi.submissions.approve(
        step.submission.id,
        step.is_primary ? 'upper' : draft.tier,
        draft.note.trim() || undefined,
      );
      toast.success('تم اعتماد النشاط بنجاح');
      await load();
      setExpandedStepId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل الاعتماد');
    } finally {
      setSavingStepId(null);
    }
  };

  const pct = data && data.total_points > 0
    ? Math.round((data.earned / data.total_points) * 100)
    : 0;

  const stepCardProps = (step: StepRow) => ({
    step,
    expanded: expandedStepId === step.id,
    draft: drafts[step.id] ?? defaultDraft(step),
    saving: savingStepId === step.id,
    onToggle: () => toggleExpand(step),
    onDraftChange: (patch: Partial<StepDraft>) => updateDraft(step.id, patch),
    onSaveAttendance: () => saveAttendance(step),
    onApprove: () => approveSubmission(step),
    planPayload: planPayloads[step.id] ?? null,
    planLoading: planLoadingStepId === step.id,
  });

  return (
    <TeacherLayout>
      <div className="mmmax-w-2xl mx-auto space-y-5" dir="rtl">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowRight className="h-4 w-4 ml-1" />
          رجوع
        </Button>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && data && (
          <>
            <div className="rounded-xl border bg-card p-5 space-y-3">
              <div>
                <h1 className="text-xl font-bold">{data.student.name}</h1>
                {data.journey && (
                  <p className="text-xs text-muted-foreground pt-2mt-0.5">{data.journey.title_ar}</p>
                )}
                <p className="text-sm text-muted-foreground mt-1">
                  {data.earned} / {data.total_points} نقطة
                </p>
                {data.passport?.has_passport && (
                  <div className="mt-2 space-y-3">
                    <PassportBadge passport={data.passport} size="lg" studentName={data.student.name} />
                    {/* The document itself, not just a link to it — the teacher
                        should see what they approved without leaving the page. */}
                    {data.passport.passport_uuid && (
                      <PassportPreview uuid={data.passport.passport_uuid} />
                    )}
                    <PassportDownloads
                      pdf_url={data.passport.pdf_url}
                      badge_url={data.passport.badge_url}
                      name={data.student.name}
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <p className="text-xs text-muted-foreground pt-2text-left">{pct}%</p>
              </div>
            </div>

            <StationProgressCounts phases={data.phases} totalCounts={data.counts} />

            <div className="space-y-3">
              {data.phases.map(phase => {
                const phaseExpanded = expandedPhases.has(phase.id);
                const stationSteps = phase.stations.flatMap(s => s.steps);
                // Server-computed counts are authoritative; the inline math is a
                // fallback for payloads that predate the `counts` key.
                const totalItems = phase.counts?.total ?? stationSteps.length + phase.activities.length;
                const approvedCount = phase.counts?.finished ?? [...stationSteps, ...phase.activities]
                  .filter(s => s.submission?.status === 'approved').length;

                return (
                  <div key={phase.id} className="rounded-xl border bg-card overflow-hidden">
                    <button
                      type="button"
                      className="w-full flex items-center gap-3 p-4 text-right hover:bg-muted/30 transition-colors"
                      onClick={() => togglePhase(phase.id)}
                    >
                      {phaseExpanded
                        ? <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
                        : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                      }
                      <div className="flex-1">
                        <p className="font-bold">{phase.title_ar}</p>
                        {phase.duration_hours != null && (
                          <p className="text-xs text-muted-foreground pt-2">{phase.duration_hours} ساعة</p>
                        )}
                      </div>
                      <span className="text-sm text-muted-foreground shrink-0">
                        {approvedCount} / {totalItems}
                      </span>
                    </button>

                    {phaseExpanded && (
                      <div className="border-t px-4 pb-4 pt-3 space-y-3">
                        {phase.stations.map(station => {
                          const stationExpanded = expandedStations.has(station.id);
                          const stTotal = station.counts?.total ?? station.steps.length;
                          const stApproved = station.counts?.finished
                            ?? station.steps.filter(s => s.submission?.status === 'approved').length;

                          return (
                            <div key={station.id} className="rounded-lg border bg-muted/20 overflow-hidden">
                              <button
                                type="button"
                                className="w-full flex items-center gap-3 p-3 text-right hover:bg-muted/40 transition-colors"
                                onClick={() => toggleStation(station.id)}
                              >
                                {stationExpanded
                                  ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                                  : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                }
                                <div className="flex-1">
                                  <p className="font-semibold text-sm">{station.title_ar}</p>
                                  {station.duration_hours != null && (
                                    <p className="text-xs text-muted-foreground pt-2">{station.duration_hours} ساعة</p>
                                  )}
                                </div>
                                <span className="text-xs text-muted-foreground pt-2shrink-0">
                                  {stApproved} / {stTotal}
                                </span>
                              </button>

                              {stationExpanded && (
                                <div className="border-t px-3 pb-3 pt-2 space-y-2">
                                  {station.steps.length === 0 ? (
                                    <p className="text-sm text-muted-foreground text-center py-2">لا توجد أنشطة</p>
                                  ) : (
                                    station.steps.map(step => (
                                      <StepActionCard key={step.id} {...stepCardProps(step)} />
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {phase.activities.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-muted-foreground px-1">أنشطة المرحلة</p>
                            {phase.activities.map(step => (
                              <StepActionCard key={step.id} {...stepCardProps(step)} />
                            ))}
                          </div>
                        )}

                        {phase.stations.length === 0 && phase.activities.length === 0 && (
                          <p className="text-sm text-muted-foreground text-center py-4">لا توجد محطات أو أنشطة في هذه المرحلة</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </TeacherLayout>
  );
}
