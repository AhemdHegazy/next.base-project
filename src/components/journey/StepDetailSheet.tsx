import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { JourneyStep } from '@/types/journey';
import { STATUS_LABEL, STATUS_COLOR } from '@/types/journey';
import { stepPath } from '@/lib/journey-progress';
import { STEP_TYPE_LABELS } from '@/pages/admin/StepListPage';

export interface StepDetailSheetProps {
  step: JourneyStep | null;
  /** The station the step belongs to, when it is station-nested. */
  stationId?: number;
  mode: 'student' | 'admin';
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Renders whatever the student wrote, without assuming a shape per step type. */
function WrittenAnswer({ content }: { content: Record<string, unknown> }) {
  const entries = Object.entries(content).filter(([, v]) => v != null && v !== '');

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">لا يوجد محتوى مكتوب.</p>;
  }

  return (
    <div className="space-y-3">
      {entries.map(([key, value]) => (
        <div key={key} className="rounded-lg border bg-muted/30 p-3">
          <p className="mb-1 font-mono text-[10px] uppercase text-muted-foreground" dir="ltr">{key}</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {typeof value === 'string' || typeof value === 'number'
              ? String(value)
              : JSON.stringify(value, null, 2)}
          </p>
        </div>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b py-2 last:border-b-0">
      <span className="shrink-0 text-xs text-muted-foreground pt-2">{label}</span>
      <span className="text-left text-sm font-medium">{children}</span>
    </div>
  );
}

/**
 * The step drawer opened from a roadmap/map node.
 *
 * Student mode fetches the full step so it can show what the student actually
 * wrote alongside the facilitator's note and grade; admin mode shows meta only,
 * since there is no single student in that context.
 */
export function StepDetailSheet({ step, stationId, mode, open, onOpenChange }: StepDetailSheetProps) {
  const navigate = useNavigate();
  const [detail, setDetail] = useState<JourneyStep | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || mode !== 'student' || !step) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setDetail(null);

    (async () => {
      try {
        const res = await studentApi.steps.get(step.id);
        const payload = res.data as JourneyStep | { data: JourneyStep };
        const full = 'id' in (payload as JourneyStep) ? (payload as JourneyStep) : (payload as { data: JourneyStep }).data;
        if (!cancelled) setDetail(full);
      } catch (err) {
        console.error(err);
        // Not fatal: the summary the map already holds still renders below.
        if (!cancelled) toast.error('فشل تحميل النشاط');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, mode, step?.id]);

  if (!step) return null;

  // Prefer the freshly fetched step, fall back to the summary the map passed in.
  const shown = detail ?? step;
  const submission = shown.submission;
  const status = submission?.status;
  const content = submission?.content_json;
  const canContinue = mode === 'student' && !shown.is_locked && status !== 'approved';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" dir="rtl" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="text-right">
          <SheetTitle className="text-right">{shown.title_ar}</SheetTitle>
          <SheetDescription className="text-right">
            {STEP_TYPE_LABELS[shown.type] ?? shown.type}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-5">
          <div className="rounded-xl border p-3">
            {shown.is_primary && <Row label="النوع">نشاط رئيسي</Row>}
            {(shown.grade_lower != null || shown.grade_upper != null) && (
              <Row label="الدرجة">
                <span dir="ltr">{shown.grade_lower ?? 0} – {shown.grade_upper ?? 0}</span>
              </Row>
            )}
            {shown.criterion_upper_ar && <Row label="معيار الدرجة العليا">{shown.criterion_upper_ar}</Row>}
            {shown.criterion_lower_ar && <Row label="معيار الدرجة الدنيا">{shown.criterion_lower_ar}</Row>}
          </div>

          {mode === 'student' && (
            <>
              {shown.is_locked ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
                  <Lock className="h-4 w-4 shrink-0" />
                  هذا النشاط مقفل — أكمل الأنشطة السابقة لفتحه.
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold">حالة النشاط</h4>
                      {status && (
                        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_COLOR[status])}>
                          {STATUS_LABEL[status]}
                        </span>
                      )}
                    </div>
                    {submission?.grade_awarded != null && (
                      <div className="rounded-xl border bg-green-50/50 p-3 dark:bg-green-950/20">
                        <p className="text-xs text-muted-foreground pt-2">درجتك</p>
                        <p className="text-lg font-bold text-green-700 dark:text-green-400" dir="ltr">
                          {submission.grade_awarded}{shown.grade_upper != null && ` / ${shown.grade_upper}`}
                        </p>
                      </div>
                    )}
                  </div>

                  {submission?.teacher_note_ar?.trim() && (
                    <div className="space-y-1.5">
                      <h4 className="text-sm font-semibold">ملاحظة الميسر</h4>
                      <p className="rounded-xl border bg-primary/5 p-3 text-sm leading-relaxed">
                        {submission.teacher_note_ar}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <h4 className="text-sm font-semibold">ما كتبته</h4>
                    {loading
                      ? <div className="h-20 animate-pulse rounded-xl bg-muted" />
                      : content && Object.keys(content).length > 0
                        ? <WrittenAnswer content={content} />
                        : <p className="text-sm text-muted-foreground">لم تكتب شيئاً في هذا النشاط بعد.</p>}
                  </div>

                  {canContinue && (
                    <Button
                      className="w-full"
                      onClick={() => {
                        onOpenChange(false);
                        navigate(stepPath(shown.id, stationId));
                      }}
                    >
                      متابعة النشاط
                      <ArrowLeft className="mr-2 h-4 w-4" />
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
