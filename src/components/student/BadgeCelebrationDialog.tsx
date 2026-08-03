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
 * The top tier — earning بادج المؤثر المهاري. Context-driven: the host opens it when
 * `pending === 'badge'`, and `onClose` advances the server gate (`acknowledge(2)`)
 * so this popup never returns once dismissed.
 *
 * Crossing the badge threshold also grants the passport, so the copy names both
 * artifacts and this single popup stands in for both celebrations.
 */
export function BadgeCelebrationDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { badgeUrl, pdfUrl } = useAchievement();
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

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl text-center">🏆 المعرفة بمهارات المستقبل!</DialogTitle>
          <DialogDescription className="text-center">
            حصلت على جواز المعرفة وبادج المؤثر — أعلى وسام في الرحلة.
          </DialogDescription>
        </DialogHeader>

        {badgeUrl && (
          <div className="flex justify-center py-2">
            <img
              src={badgeUrl}
              alt="بادج المعرفة بمهارات المستقبل"
              className="h-40 w-40 object-contain drop-shadow-lg"
              style={reduced ? undefined : { animation: 'badge-pop 600ms cubic-bezier(.2,.8,.3,1.2) both' }}
            />
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-center">
          {downloadUrl && (
            <Button asChild className="gap-2">
              <a href={downloadUrl} target="_blank" rel="noopener noreferrer" download>
                <Download className="h-4 w-4" />
                تحميل البادج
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
