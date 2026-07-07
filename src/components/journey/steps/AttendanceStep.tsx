import { CalendarCheck } from 'lucide-react';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
}

export default function AttendanceStep({ submission }: Props) {
  const approved = submission?.status === 'approved';

  return (
    <div className="rounded-xl border bg-card p-6 text-center space-y-4">
      <CalendarCheck className="h-12 w-12 mx-auto text-muted-foreground" />
      {approved ? (
        <>
          <p className="font-semibold text-green-600">✓ تم تسجيل حضورك</p>
          {submission?.grade_awarded != null && (
            <p className="text-sm text-muted-foreground">درجتك: {submission.grade_awarded} نقطة</p>
          )}
        </>
      ) : (
        <>
          <p className="font-medium text-muted-foreground">سيقوم الميسر بتسجيل حضورك بعد انتهاء اللقاء.</p>
          <p className="text-sm text-muted-foreground">لا يتطلب هذا النشاط تقديماً من الطالب.</p>
        </>
      )}
    </div>
  );
}
