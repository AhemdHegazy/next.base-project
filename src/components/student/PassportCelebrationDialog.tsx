import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAchievement } from '@/contexts/AchievementContext';
import { fireRealistic, fireSchoolPride } from '@/lib/confetti';

/**
 * The "big" passport moment — crossing جواز المعرفة. Context-driven: the host opens
 * it when `pending === 'passport'`, and `onClose` advances the server gate
 * (`acknowledge(1)`) so it fires exactly once, cross-device.
 *
 * Dialog already hardcodes dir="rtl" and renders its own close button, so neither
 * is repeated here.
 */
export function PassportCelebrationDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { totalScore, domain, pdfUrl, coverImageUrl } = useAchievement();
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    // The big passport burst: a one-shot realistic pop plus the side cannons.
    void fireRealistic();
    void fireSchoolPride().then((stop) => {
      // Closed before the dynamic import resolved — don't start a loop nothing stops.
      if (cancelled) { stop(); return; }
      stopRef.current = stop;
    });

    return () => {
      cancelled = true;
      stopRef.current?.();
      stopRef.current = null;
    };
  }, [open]);

  const line = domain
    ? `أتممت رحلة هذا المجال${totalScore != null ? ` بـ ${totalScore} نقطة` : ''} — جوازك المهاري جاهز.`
    : `جوازك المهاري جاهز${totalScore != null ? ` — ${totalScore} نقطة` : ''}.`;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="space-y-3 text-center sm:text-center">
          {/* Override DialogTitle's default leading-none — it clips Arabic + emoji. */}
          <DialogTitle className="text-xl leading-relaxed tracking-normal">
            🎉 مبروك! حصلت على جواز المعرفة
          </DialogTitle>
          {domain && (
            <h2 className="text-lg font-bold text-foreground leading-relaxed">
              {domain}
            </h2>
          )}
          <DialogDescription className="leading-relaxed text-center">
            {line}
          </DialogDescription>
        </DialogHeader>

        {coverImageUrl && (
          <div className="flex justify-center py-1">
            <img
              src={coverImageUrl}
              alt={domain ? `غلاف جواز ${domain}` : 'غلاف جواز المعرفة'}
              className="max-h-56 w-auto max-w-full rounded-lg border object-contain shadow-md"
            />
          </div>
        )}

        {/* The passport issues through a queued job, so the PDF can lag the crossing
            by a moment. */}
        {!pdfUrl && (
          <p className="rounded-lg border bg-muted/30 p-3 text-center text-sm text-muted-foreground leading-relaxed">
            ملف الـ PDF قيد الإصدار…
          </p>
        )}

        <DialogFooter className="gap-2 sm:justify-center">
          {pdfUrl && (
            <Button asChild className="gap-2">
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                <Download className="h-4 w-4" />
                تحميل الجواز
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>متابعة</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
