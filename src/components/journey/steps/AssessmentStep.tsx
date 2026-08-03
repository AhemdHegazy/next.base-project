import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  assessmentId?: number | null;
  currentAttempt?: { id: number; status: string } | null;
}

function resolveAssessmentType(step: StepData): 'pre' | 'post' {
  if (step.type === 'assessment_post') return 'post';
  if (step.type === 'assessment_pre') return 'pre';
  return (step.config_json?.assessment_type as string) === 'post' ? 'post' : 'pre';
}

export default function AssessmentStep({ step, submission, assessmentId, currentAttempt }: Props) {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const handled = useRef(false);

  const isApproved = submission?.status === 'approved';
  const isSubmitted = submission?.status === 'submitted';
  const isDone = isApproved || isSubmitted;
  const assessmentType = resolveAssessmentType(step);

  const startOrContinue = async () => {
    if (!assessmentId) {
      toast.error('لم يتم ربط هذا القياس بعد — تواصل مع الميسر');
      return;
    }
    if (currentAttempt?.status === 'in_progress') {
      navigate(`/assessment/${currentAttempt.id}/take`, { state: { stepId: step.id } });
      return;
    }
    setStarting(true);
    try {
      const res = await studentApi.attempts.start(assessmentId);
      const payload = (res.data as { data?: Record<string, unknown> } & Record<string, unknown>);
      const data = (payload.data ?? payload) as { attempt_id?: number };
      const id = data.attempt_id;
      if (!id) throw new Error('missing attempt id');
      navigate(`/assessment/${id}/take`, { state: { stepId: step.id, assessmentData: data } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل بدء القياس');
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (handled.current || !assessmentId) return;

    if (isDone || currentAttempt?.status === 'completed') {
      handled.current = true;
      toast.success('اكتمل القياس المهاري');
      navigate('/journey', { replace: true });
      return;
    }

    if (currentAttempt?.status === 'in_progress') {
      handled.current = true;
      navigate(`/assessment/${currentAttempt.id}/take`, { state: { stepId: step.id } });
      return;
    }

    handled.current = true;
    startOrContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessmentId, isDone, currentAttempt?.status, currentAttempt?.id]);

  return (
    <div className="rounded-xl border bg-card p-6 text-center space-y-4">
      <ClipboardCheck className="h-12 w-12 mx-auto text-muted-foreground" />
      <div>
        <h3 className="font-semibold text-lg">
          {assessmentType === 'pre' ? 'القياس المهاري القبلي' : 'القياس المهاري البعدي'}
        </h3>
        <p className="text-sm text-muted-foreground mt-1"  style="min-height: 35px;">
          {assessmentType === 'pre'
            ? 'يقيس مستواك المهاري قبل بدء الرحلة.'
            : 'يقيس تطورك المهاري بعد إتمام الرحلة.'}
        </p>
      </div>

      {isApproved ? (
        <div className="space-y-1">
          <div className="text-green-600 font-medium">✓ اكتمل القياس وتم اعتماد النشاط</div>
          {submission?.grade_awarded != null && (
            <p className="text-sm text-muted-foreground">{submission.grade_awarded} نقطة</p>
          )}
        </div>
      ) : isSubmitted ? (
        <div className="text-amber-600 font-medium">تم إكمال القياس — في انتظار اعتماد الميسر</div>
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <p className="text-sm">جارٍ فتح القياس…</p>
        </div>
      )}

      {!isDone && !starting && (
        <Button onClick={startOrContinue} disabled={starting} className="gap-2">
          <ExternalLink className="h-4 w-4" />
          {currentAttempt?.status === 'in_progress' ? 'متابعة القياس' : 'بدء القياس'}
        </Button>
      )}
    </div>
  );
}
