import { CalendarCheck } from 'lucide-react';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';

/**
 * Attendance (حضور) — read-only.
 *
 * The facilitator records attendance from their own queue; approval reaches the
 * student as a `status` change on this activity's submission and nothing else.
 * There is no attendance endpoint and no attendance payload: `status` is the
 * whole input. The student can never save or submit here — `StepController`
 * rejects both for this type — so `onSave` is never called.
 */
export default function AttendanceStep({ status }: ActivityComponentProps<DisplayOnlyValue>) {
  const approved = status === 'approved';

  return (
    <div className="rounded-xl border bg-card p-6 text-center space-y-4">
      <CalendarCheck className="h-12 w-12 mx-auto text-muted-foreground" />
      {approved ? (
        // The grade lives in ActivityRenderer's approved card, which renders
        // directly below this one — printing it here too showed it twice.
        <p className="font-semibold text-green-600">✓ تم تسجيل حضورك</p>
      ) : (
        <>
          <p className="font-medium text-muted-foreground">سيقوم الميسر بتسجيل حضورك بعد انتهاء اللقاء.</p>
          <p className="text-sm text-muted-foreground">لا يتطلب هذا النشاط تقديماً من الطالب.</p>
        </>
      )}
    </div>
  );
}
