import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle, RotateCcw } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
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
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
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

interface SubmissionDetail {
  submission: {
    id: number; status: string; content_json: Record<string, unknown> | null;
    grade_awarded?: number | null; teacher_note_ar?: string | null; updated_at?: string;
  };
  student?: { id: number; name: string } | null;
  step?: {
    id: number; title_ar: string; type: string; is_primary: boolean;
    grade_upper?: number | null; grade_lower?: number | null;
    criterion_upper_ar?: string | null; criterion_lower_ar?: string | null;
    config_json?: Record<string, unknown> | null;
  } | null;
  reading_categories?: { category_id: number; name_ar: string }[];
  plan_payload?: {
    plan: Plan;
    assessment_summary: AssessmentSummary | null;
    plan_options: PlanOptions;
  } | null;
}

function ContentPreview({
  type,
  content,
  readingCategories,
  planPayload,
}: {
  type: string;
  content: Record<string, unknown> | null;
  readingCategories?: { category_id: number; name_ar: string }[];
  planPayload?: SubmissionDetail['plan_payload'];
}) {
  if (type === 'skill_plan' && planPayload) {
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

  if (!content) return <p className="text-muted-foreground text-sm italic">لا يوجد محتوى</p>;

  if (type === 'reflection' || type === 'reflection_space' || type === 'reflection_ambassador') {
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
  return <pre className="text-xs bg-muted rounded p-3 overflow-auto">{JSON.stringify(content, null, 2)}</pre>;
}

export default function StepApprovalView() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tier, setTier] = useState<'upper' | 'lower'>('upper');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    teacherApi.submissions.get(Number(submissionId))
      .then(r => {
        const d = r.data as SubmissionDetail | { data: SubmissionDetail };
        const payload = 'submission' in (d as SubmissionDetail) ? d as SubmissionDetail : (d as { data: SubmissionDetail }).data;
        setDetail(payload);
        setNote(payload.submission.teacher_note_ar ?? '');
      })
      .catch(() => toast.error('فشل تحميل التقديم'))
      .finally(() => setLoading(false));
  }, [submissionId]);

  const handleApprove = async () => {
    setSaving(true);
    try {
      await teacherApi.submissions.approve(Number(submissionId), tier, note || undefined);
      toast.success('تم الاعتماد بنجاح');
      navigate(-1);
    } catch {
      toast.error('فشل الاعتماد');
    } finally {
      setSaving(false);
    }
  };

  const handleRevise = async () => {
    if (!note.trim()) { toast.error('يجب كتابة ملاحظة للمراجعة'); return; }
    setSaving(true);
    try {
      await teacherApi.submissions.revise(Number(submissionId), note);
      toast.success('تم طلب المراجعة');
      navigate(-1);
    } catch {
      toast.error('فشل طلب المراجعة');
    } finally {
      setSaving(false);
    }
  };

  const step = detail?.step;
  const sub  = detail?.submission;
  const isApproved = sub?.status === 'approved';

  return (
    <TeacherLayout>
      <div className="mmmax-w-2xl mx-auto space-y-5" dir="rtl">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowRight className="h-4 w-4 ml-1" />
          رجوع
        </Button>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && detail && (
          <>
            {/* Header */}
            <div className="rounded-xl border bg-card p-5 space-y-1">
              <p className="text-xs text-muted-foreground pt-2">الطالب</p>
              <p className="font-bold text-lg">{detail.student?.name}</p>
              <p className="text-sm text-muted-foreground">{step?.title_ar}</p>
              {isApproved && (
                <div className="flex items-center gap-2 text-green-600 text-sm font-medium pt-1">
                  <CheckCircle className="h-4 w-4" />
                  معتمدة — {sub?.grade_awarded} نقطة
                </div>
              )}
            </div>

            {/* Criteria */}
            {(step?.criterion_upper_ar || step?.criterion_lower_ar) && (
              <div className="rounded-lg border bg-muted/30 p-4 text-sm space-y-1">
                {step.criterion_upper_ar && <p><span className="font-medium">مؤثر: </span>{step.criterion_upper_ar}</p>}
                {!step.is_primary && step.criterion_lower_ar && <p><span className="font-medium">عادي: </span>{step.criterion_lower_ar}</p>}
              </div>
            )}

            {/* Submission content */}
            <div className="rounded-xl border bg-card p-5 space-y-3">
              <h3 className="font-semibold">تقديم الطالب</h3>
              <ContentPreview
                type={step?.type ?? ''}
                content={sub?.content_json ?? null}
                readingCategories={detail?.reading_categories}
                planPayload={detail?.plan_payload}
              />
            </div>

            {/* Approval form */}
            {!isApproved && (
              <div className="rounded-xl border bg-card p-5 space-y-4">
                <h3 className="font-semibold">القرار</h3>

                {!step?.is_primary && (
                  <div className="space-y-1">
                    <Label>مستوى الاعتماد</Label>
                    <Select value={tier} onValueChange={v => setTier(v as 'upper' | 'lower')}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upper">مؤثر — {step?.grade_upper ?? '—'} نقطة</SelectItem>
                        <SelectItem value="lower">عادي — {step?.grade_lower ?? '—'} نقطة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {step?.is_primary && (
                  <p className="text-sm text-muted-foreground">نشاط رئيسي — الدرجة الكاملة: {step.grade_upper} نقطة</p>
                )}

                <div className="space-y-1">
                  <Label>ملاحظة التوجيه (اختياري)</Label>
                  <Textarea
                    rows={4}
                    placeholder="ملاحظة خاصة للطالب…"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                  />
                </div>

                <div className="flex gap-3">
                  <Button onClick={handleApprove} disabled={saving} className="flex-1 gap-2">
                    <CheckCircle className="h-4 w-4" />
                    {saving ? 'جارٍ…' : 'اعتماد'}
                  </Button>
                  <Button variant="outline" onClick={handleRevise} disabled={saving} className="flex-1 gap-2">
                    <RotateCcw className="h-4 w-4" />
                    طلب مراجعة
                  </Button>
                </div>
              </div>
            )}

            {/* Already approved note */}
            {isApproved && sub?.teacher_note_ar && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-4 text-sm">
                <p className="text-xs font-medium text-blue-600 mb-1">ملاحظتك للطالب</p>
                <p>{sub.teacher_note_ar}</p>
              </div>
            )}
          </>
        )}
      </div>
    </TeacherLayout>
  );
}
