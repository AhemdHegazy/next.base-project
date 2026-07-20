import { useCallback, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { CelebrationBurst } from '@/components/journey/CelebrationBurst';
import type { StepSubmissionSummary } from '@/types/journey';
import { resolveActivity, type ActivityResource } from './activityRegistry';
import Unsupported from './steps/Unsupported';

export interface ActivityRendererProps {
  activity: ActivityResource;
  submission: StepSubmissionSummary | null;
  onRefresh: () => void;
}

/**
 * The one component that turns a normalised `activity` + `submission` into a
 * rendered step. It resolves the type from the registry, derives the unified
 * `{ config, value, status, readOnly, onSave }` contract, and owns everything the
 * individual step components shouldn't: the draft/submit save calls, the lock
 * gate, the celebration, and the submitted/approved status chrome. Components
 * stay pure — they render `config` and edit `value`, nothing else.
 */
export function ActivityRenderer({ activity, submission, onRefresh }: ActivityRendererProps) {
  const [celebrate, setCelebrate] = useState(false);

  const onSave = useCallback(
    async (value: Record<string, unknown>, { mode }: { mode: 'draft' | 'submit' }) => {
      if (mode === 'draft') {
        // Silent autosave: no toast, no reload — the student keeps typing undisturbed.
        await studentApi.steps.save(activity.id, value);
        return;
      }

      await studentApi.steps.submit(activity.id, value);
      setCelebrate(true);
      toast.success('تم الإرسال للمراجعة');
      onRefresh();
    },
    [activity.id, onRefresh],
  );

  const def = resolveActivity(activity.type);
  if (!def) return <Unsupported type={activity.type} />;

  if (activity.locked) {
    return (
      <div
        dir="rtl"
        className="flex items-center gap-2 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground"
      >
        <Lock className="h-4 w-4 shrink-0" />
        هذا النشاط مقفل — أكمل الأنشطة السابقة لفتحه.
      </div>
    );
  }

  const status = submission?.status ?? 'not_started';
  const readOnly = status === 'submitted' || status === 'approved';
  const value = (submission?.content_json ?? def.emptyValue(activity.config)) as Record<string, unknown>;
  const Component = def.component;

  return (
    <div className="space-y-4">
      <CelebrationBurst show={celebrate} onDone={() => setCelebrate(false)} />

      <Component
        config={activity.config}
        value={value}
        status={status}
        readOnly={readOnly}
        onSave={onSave}
      />

      {status === 'submitted' && (
        <p className="text-center text-sm text-amber-600">تم الإرسال — في انتظار اعتماد الميسر</p>
      )}

      {status === 'approved' && (
        <div className="space-y-1 rounded-xl border border-green-200 bg-green-50/60 p-4 dark:bg-green-950/20">
          <p className="flex items-center gap-2 text-sm font-semibold text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            تم اعتماد النشاط
          </p>
          {submission?.grade_awarded != null && (
            <p className="text-sm">
              درجتك: <span className="font-bold" dir="ltr">{submission.grade_awarded}</span>
              {activity.grade.upper != null && <span dir="ltr"> / {activity.grade.upper}</span>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default ActivityRenderer;
