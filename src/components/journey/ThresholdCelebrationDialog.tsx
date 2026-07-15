import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { studentApi } from '@/services/studentApiService';
import type { StudentPassport } from '@/types/passport';
import { fireRealistic, fireSchoolPride } from '@/lib/confetti';
import type { ThresholdTarget } from '@/lib/journey-thresholds';

export interface ThresholdCelebrationDialogProps {
  /** Which threshold was just crossed, or null when nothing is being celebrated. */
  tier: ThresholdTarget | null;
  threshold?: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COPY: Record<ThresholdTarget, { title: string; body: (n?: number | null) => string }> = {
  passport: {
    title: '🎉 مبروك! حصلت على جواز المعرفة',
    body: (n) => `وصلت إلى ${n} نقطة — جوازك المهاري جاهز.`,
  },
  // Crossing the badge threshold means crossing the passport one too, so this names
  // both. The backend agrees: it writes a single passport record with has_badge set,
  // not two separate artifacts.
  badge: {
    title: '🏆 مبروك! جواز المعرفة وبادج المؤثر',
    body: (n) => `وصلت إلى ${n} نقطة — أعلى وسام في الرحلة.`,
  },
};

/**
 * The modal shown when a student crosses a point threshold.
 *
 * Dialog already hardcodes dir="rtl" and renders its own close button, so neither
 * is repeated here.
 */
export function ThresholdCelebrationDialog({
  tier,
  threshold,
  open,
  onOpenChange,
}: ThresholdCelebrationDialogProps) {
  const [passport, setPassport] = useState<StudentPassport | null>(null);

  useEffect(() => {
    if (!open || !tier) return;

    let stop: (() => void) | undefined;
    let cancelled = false;

    const run = tier === 'badge' ? fireSchoolPride() : fireRealistic();
    void Promise.resolve(run).then((s) => {
      // Already closed by the time the dynamic import resolved — don't start a loop
      // nothing will stop.
      if (cancelled) { (s as (() => void) | undefined)?.(); return; }
      stop = s as (() => void) | undefined;
    });

    return () => { cancelled = true; stop?.(); };
  }, [open, tier]);

  useEffect(() => {
    if (!open) return;

    studentApi.passport.get()
      .then((r) => {
        const d = r.data as StudentPassport | { data: StudentPassport } | null;
        if (!d) return;
        setPassport('uuid' in (d as StudentPassport) ? (d as StudentPassport) : (d as { data: StudentPassport }).data);
      })
      // The celebration stands on its own — a failed lookup costs the download
      // button, not the moment.
      .catch(() => toast.error('فشل تحميل بيانات الجواز'));
  }, [open]);

  if (!tier) return null;
  const copy = COPY[tier];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">{copy.title}</DialogTitle>
          <DialogDescription>{copy.body(threshold)}</DialogDescription>
        </DialogHeader>

        {/* The passport issues through a queued job, so the PDF can lag the crossing
            by a moment. */}
        {!passport?.pdf_url && (
          <p className="rounded-lg border bg-muted/30 p-3 text-center text-sm text-muted-foreground">
            ملف الـ PDF قيد الإصدار…
          </p>
        )}

        <DialogFooter className="gap-2 sm:justify-start">
          {passport?.pdf_url && (
            <Button asChild className="gap-2">
              <a href={passport.pdf_url} target="_blank" rel="noopener noreferrer">
                <Download className="h-4 w-4" />
                تحميل الجواز
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            متابعة
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
