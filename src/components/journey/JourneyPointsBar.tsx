import { Award, Medal } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { clampPct } from './ScoreProgressBar';
import { nextThreshold, type ThresholdTarget } from '@/lib/journey-thresholds';

export interface JourneyPointsBarProps {
  earned: number;
  total: number;
  passportThreshold?: number | null;
  badgeThreshold?: number | null;
}

const MARKERS: Record<ThresholdTarget, { label: string; icon: typeof Award; color: string }> = {
  passport: { label: 'جواز المعرفة', icon: Award, color: 'text-primary' },
  badge: { label: 'بادج المؤثر', icon: Medal, color: 'text-amber-600 dark:text-amber-500' },
};

/**
 * The journey's points bar, with a marker for each configured threshold.
 *
 * The marker for the next unreached threshold bobs, so the student's eye lands on
 * the target they're actually working toward. That, and the reduced-motion
 * substitute for it, live in index.css as `.journey-marker-bob`.
 */
export function JourneyPointsBar({ earned, total, passportThreshold, badgeThreshold }: JourneyPointsBarProps) {
  // Share one formula with the markers rather than reusing the server's
  // score_percentage: if its rounding ever drifts, a marker at earned === threshold
  // would no longer sit flush with the fill it's meant to line up with.
  const pctOf = (v: number) => clampPct((v / total) * 100);

  const target = nextThreshold(earned, passportThreshold, badgeThreshold)?.target;

  const markers = total > 0
    ? (Object.keys(MARKERS) as ThresholdTarget[])
        .map((key) => ({
          key,
          value: key === 'passport' ? passportThreshold : badgeThreshold,
        }))
        .filter((m): m is { key: ThresholdTarget; value: number } => m.value != null)
    : [];

  return (
    // `relative` anchors the markers; the track below keeps its own overflow-hidden,
    // so markers must be siblings of it, not children, to escape that clip.
    // Never give this wrapper horizontal padding — it would decouple the wrapper's
    // width from the track's and skew every marker's percentage.
    <div className="relative pb-6 pt-1">
      <div
        className="h-2.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={earned}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuetext={`${earned} من ${total} نقطة`}
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pctOf(earned)}%` }}
        />
      </div>

      {markers.map(({ key, value }) => {
        const { label, icon: Icon, color } = MARKERS[key];

        return (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <span
                className={cn('absolute top-0 flex w-4 flex-col items-center', color, target === key && 'journey-marker-bob')}
                // insetInlineStart, not `right`: the fill is a normal-flow block, so it
                // grows from the track's inline-start edge. A logical inset tracks it in
                // both directions where physical `right` only works under RTL.
                // Centred with a logical margin rather than translateX — translateX is
                // physical (it would need flipping per direction), and this leaves
                // `transform` free for the bob.
                style={{ insetInlineStart: `${pctOf(value)}%`, marginInlineStart: '-0.5rem' }}
                // The message beside the title already states this in better prose.
                aria-hidden
              >
                <span className="h-2.5 w-0.5 rounded-full bg-current" />
                <Icon className="mt-0.5 h-4 w-4" />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {label} — {value} نقطة
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
