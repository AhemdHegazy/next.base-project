import { cn } from '@/lib/utils';
import type { JourneyMapStationPresentation, MapPreviewPlacement } from './mapStationState';
import { MAP_STATE_STYLE } from './mapStateStyles';

/**
 * The card that opens beside a station on hover, focus or tap.
 *
 * It is *described-by* content, not a dialog: it never takes focus and never
 * traps it, so a keyboard user tabs through the stations and hears each card
 * read out as its station takes focus. The map owns Escape, which closes it.
 */

export interface StationPreviewCardProps {
  id: string;
  title: string;
  presentation: JourneyMapStationPresentation;
  placement: MapPreviewPlacement;
  /** True when «أنت هنا» sits on the same side, so the card clears it. */
  badgeSameSide: boolean;
}

export function StationPreviewCard({
  id,
  title,
  presentation,
  placement,
  badgeSameSide,
}: StationPreviewCardProps) {
  const { state, approvedSteps, submittedSteps, totalSteps, earnedPoints, totalPoints } = presentation;
  const { Icon } = MAP_STATE_STYLE[state];

  const percent = totalSteps === 0 ? 0 : Math.round((approvedSteps / totalSteps) * 100);

  // Clearance grows when the badge is on this side of the pin, so the card and
  // «أنت هنا» never stack.
  const gap = badgeSameSide ? '26px' : '10px';

  return (
    // Two elements on purpose. `animate-in` carries `animation-fill-mode: both`,
    // so the enter keyframe's `translate3d(0,0,0)` sticks to the element for
    // good — on the card itself it silently cancelled the centring translate and
    // pushed the two right-hand stations off the edge of the map at 390px. The
    // placement lives out here where no animation can overwrite it.
    <div
      className={cn(
        // pointer-events-none: the card must never eat the hover that opened it,
        // which on a narrow map can cover the pin it belongs to.
        'pointer-events-none absolute z-30 w-40 sm:w-48',
        placement.align === 'start' && 'left-0',
        placement.align === 'end' && 'right-0',
        placement.align === 'center' && 'left-1/2 -translate-x-1/2',
      )}
      style={placement.card === 'above' ? { bottom: `calc(100% + ${gap})` } : { top: `calc(100% + ${gap})` }}
    >
      <div
        id={id}
        // No live region: the pin points at this card with aria-describedby, so a
        // live region would read the same content a second time on every focus.
        dir="rtl"
        className={cn(
          // Tighter at 390px, where the whole map frame is only ~200px tall and a
          // desktop-sized card cannot fit above or below its pin at any anchor.
          'w-full rounded-xl border bg-card/95 p-2 text-right shadow-xl backdrop-blur sm:p-2.5',
          'animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none motion-reduce:duration-0',
        )}
      >
        <p className="truncate text-xs font-bold">{title}</p>

        <p className="mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold text-muted-foreground">
          <span>{presentation.statusLabel}</span>
          <Icon className="h-3 w-3 shrink-0" aria-hidden />
        </p>

        {totalSteps > 0 && (
          <>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted sm:mt-1.5">
              <div
                className={cn(
                  'h-full rounded-full',
                  state === 'completed' ? 'bg-emerald-500' : state === 'awaiting' ? 'bg-amber-500' : 'bg-primary',
                )}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              <span dir="ltr">{approvedSteps} / {totalSteps}</span> نشاط معتمد
            </p>
          </>
        )}

        {submittedSteps > 0 && (
          <p className="mt-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
            {submittedSteps} بانتظار المراجعة
          </p>
        )}

        {/* Points and the action hint are the two rows the mobile card can lose
            without losing what the station IS — they come back from sm up. */}
        {totalPoints != null && earnedPoints != null && (
          <p className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">
            <span dir="ltr">{earnedPoints} / {totalPoints}</span> نقطة
          </p>
        )}

        {presentation.detail && (
          <p className="mt-1 truncate text-[10px] leading-relaxed text-muted-foreground sm:whitespace-normal">
            {presentation.detail}
          </p>
        )}

        {presentation.clickable && (
          <p className="mt-1 hidden text-[10px] font-semibold text-primary sm:block">اضغط للمتابعة</p>
        )}
      </div>
    </div>
  );
}
