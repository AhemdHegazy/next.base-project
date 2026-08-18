import { useEffect, useRef, useState } from 'react';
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
import { fireFireworks } from '@/lib/confetti';

/**
 * The top tier — earning شارة المؤثر المهاري. Context-driven: the host opens it when
 * `pending === 'badge'`, and `onClose` advances the server gate (`acknowledge(2)`)
 * so this popup never returns once dismissed.
 *
 * Crossing the badge threshold also grants the passport, so this dialog shows both:
 * passport cover (right) and badge (left) in a two-column layout.
 */
export function BadgeCelebrationDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { badgeUrl, pdfUrl, coverImageUrl, domain, totalScore } = useAchievement();
  const stopRef = useRef<(() => void) | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    void fireFireworks().then((stop) => {
      if (cancelled) { stop(); return; }
      stopRef.current = stop;
    });

    return () => {
      cancelled = true;
      stopRef.current?.();
      stopRef.current = null;
    };
  }, [open]);

  // The badge download only forces a save same-origin; cross-origin it just opens,
  // which is still the right outcome. Fall back to the passport PDF if no badge image.
  const downloadUrl = badgeUrl ?? pdfUrl;

  const line = domain
    ? `أتممت رحلة هذا المجال${totalScore != null ? ` بـ ${totalScore} نقطة` : ''} — حصلت على جواز المعرفة وشارة المؤثر.`
    : 'حصلت على جواز المعرفة وشارة المؤثر — أعلى وسام في الرحلة.';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader className="space-y-3 text-center sm:text-center">
          {/* Override DialogTitle's default leading-none — it clips Arabic + emoji. */}
          <DialogTitle className="text-xl text-center leading-relaxed tracking-normal">
            🏆 المعرفة بمهارات المستقبل!
          </DialogTitle>
          {domain && (
            <h2 className="text-lg font-bold text-foreground leading-relaxed">
              {domain}
            </h2>
          )}
          <DialogDescription className="text-center leading-relaxed">
            {line}
          </DialogDescription>
        </DialogHeader>

        {(coverImageUrl || badgeUrl) && (
          <div
            className="grid gap-4 sm:grid-cols-2 sm:gap-6 items-stretch py-1"
            dir="rtl"
          >
            {/* Right in RTL: passport cover */}
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20 p-4">
              <p className="text-xs font-medium text-muted-foreground">جواز المعرفة</p>
              {coverImageUrl ? (
                <img
                  src={coverImageUrl}
                  alt={domain ? `غلاف جواز ${domain}` : 'غلاف جواز المعرفة'}
                  className="max-h-64 w-full object-contain rounded-lg shadow-md"
                />
              ) : (
                <div className="flex h-48 w-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  غلاف الجواز قيد التجهيز…
                </div>
              )}
            </div>

            {/* Left in RTL: badge */}
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20 p-4">
              <p className="text-xs font-medium text-muted-foreground">شارة المؤثر</p>
              {badgeUrl ? (
                <img
                  src={badgeUrl}
                  alt="شارة المعرفة بمهارات المستقبل"
                  className="h-48 w-48 max-h-64 object-contain drop-shadow-lg"
                  style={reduced ? undefined : { animation: 'badge-pop 600ms cubic-bezier(.2,.8,.3,1.2) both' }}
                />
              ) : (
                <div className="flex h-48 w-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  الشارة قيد التجهيز…
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-center">
          {downloadUrl && (
            <Button asChild className="gap-2">
              <a href={downloadUrl} target="_blank" rel="noopener noreferrer" download>
                <Download className="h-4 w-4" />
                تحميل الشارة
              </a>
            </Button>
          )}
          {pdfUrl && (
            <Button asChild variant="secondary" className="gap-2">
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                <Download className="h-4 w-4" />
                تحميل الجواز
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>حسناً</Button>
        </DialogFooter>

        <style>{`
          @keyframes badge-pop {
            0%   { transform: scale(0.3); opacity: 0; }
            60%  { transform: scale(1.08); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
        `}</style>
      </DialogContent>
    </Dialog>
  );
}
