import { CalendarCheck } from 'lucide-react';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';
import { JourneyWorkshopMaterials } from './JourneyWorkshopMaterials';

/**
 * Attendance (حضور) — read-only.
 *
 * The facilitator records attendance from their own queue; approval reaches the
 * student as a `status` change on this activity's submission and nothing else.
 * There is no attendance endpoint and no attendance payload: `status` is the
 * whole input. The student can never save or submit here — `StepController`
 * rejects both for this type — so `onSave` is never called.
 *
 * When `config.shows_materials` is true (`attendance_workshop`), every published
 * "حضور ورشة الرحلة" supporting resource is listed below the status card.
 */
export default function AttendanceStep({ status, config }: ActivityComponentProps<DisplayOnlyValue>) {
  const approved = status === 'approved';
  const showsMaterials = Boolean(config.shows_materials);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-6 text-center space-y-4">
        <CalendarCheck className="h-12 w-12 mx-auto text-muted-foreground" />
        {approved ? (
          <p className="font-semibold text-green-600">✓ تم تسجيل الحضور</p>
        ) : (
          <>
            <p className="font-medium text-amber-700">بانتظار تسجيل الحضور</p>
            <p className="text-sm text-muted-foreground">
              سيقوم الميسر بتسجيل حضورك بعد انتهاء اللقاء.
            </p>
            <p className="text-sm text-muted-foreground">لا يتطلب هذا النشاط تقديماً من الطالب.</p>
          </>
        )}
      </div>

      {showsMaterials && <JourneyWorkshopMaterials />}
    </div>
  );
}
