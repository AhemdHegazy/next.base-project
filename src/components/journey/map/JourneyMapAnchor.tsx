import { cn } from '@/lib/utils';
import type { JourneyStation } from '@/types/journey';
import type { MapAnchor } from './mapAnchors';
import {
  buildStationAccessibleName,
  resolvePreviewPlacement,
  type JourneyMapStationPresentation,
} from './mapStationState';
import { MAP_STATE_STYLE } from './mapStateStyles';
import { StationPreviewCard } from './StationPreviewCard';

/**
 * One station on the artwork: its pin, its nameplate, its «أنت هنا» badge and
 * its preview card.
 *
 * Every station is a real `<button>`, including the ones that go nowhere. A
 * `disabled` button drops out of the tab order, which would leave a
 * keyboard-only student unable to reach the status of any station but their
 * own; `aria-disabled` keeps it reachable and readable while making clear that
 * activating it does nothing.
 */

export interface JourneyMapAnchorProps {
  station: JourneyStation;
  anchor: MapAnchor;
  presentation: JourneyMapStationPresentation;
  open: boolean;
  reduced: boolean;
  onOpen: () => void;
  onClose: () => void;
  onActivate: () => void;
}

export function JourneyMapAnchor({
  station,
  anchor,
  presentation,
  open,
  reduced,
  onOpen,
  onClose,
  onActivate,
}: JourneyMapAnchorProps) {
  const { state, clickable, isHere } = presentation;
  const { Icon, pin, plate } = MAP_STATE_STYLE[state];

  const placement = resolvePreviewPlacement(anchor);
  const previewId = `journey-map-station-${station.id}`;
  const badgeSameSide = placement.badge === placement.card;

  // The pulse belongs to the station the student is standing on, not to every
  // station that happens to be open — the map has exactly one loud element.
  const pulsing = isHere && !reduced;

  return (
    <div
      className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
    >
      {/* The breathe lives out here: a transform animation on the pin itself
          would cancel its hover:scale-110. */}
      <div style={{ animation: pulsing ? 'journey-station-breathe 2.4s ease-in-out infinite' : undefined }}>
        <button
          type="button"
          aria-disabled={!clickable}
          aria-label={buildStationAccessibleName(station.title_ar, presentation)}
          aria-describedby={open ? previewId : undefined}
          // Touch never fires hover: a tap on a station that goes nowhere still
          // has to show what that station is.
          onClick={() => (clickable ? onActivate() : onOpen())}
          onMouseEnter={onOpen}
          onMouseLeave={onClose}
          onFocus={onOpen}
          onBlur={onClose}
          className={cn(
            // Chrome scales with the map: at 390px the frame is ~200px tall,
            // where a fixed 44px disc swallows the landmark it points at.
            'group relative flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-lg',
            'sm:h-9 sm:w-9 lg:h-11 lg:w-11',
            'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900/40',
            !clickable && 'cursor-default',
            pin,
          )}
          style={{
            animation: pulsing ? 'journey-station-glow 2.4s ease-in-out infinite' : undefined,
          }}
        >
          {pulsing && (
            <>
              <span
                className="absolute inline-flex h-full w-full rounded-full bg-primary"
                style={{ animation: 'journey-station-ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite' }}
                aria-hidden
              />
              <span
                className="absolute inline-flex h-full w-full rounded-full bg-primary"
                style={{
                  animation: 'journey-station-ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite',
                  animationDelay: '1.2s',
                }}
                aria-hidden
              />
              <span
                className="absolute inset-0 rounded-full bg-white"
                style={{ animation: 'journey-station-flash 2.4s ease-in-out infinite' }}
                aria-hidden
              />
            </>
          )}

          <span className="relative">
            <Icon
              className={cn('h-3.5 w-3.5 lg:h-5 lg:w-5', state === 'locked' && 'h-3 w-3 lg:h-4 lg:w-4')}
              strokeWidth={state === 'completed' ? 3 : undefined}
              aria-hidden
            />
          </span>
        </button>
      </div>

      {/* «أنت هنا» — always visible, never a replacement for the nameplate, and
          deliberately unlike both the ship and the status icon: a small filled
          pill with a live dot, the same mark the list view uses for the current
          activity. */}
      {isHere && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full',
            'border border-white/70 bg-primary px-1.5 py-[1px] text-[8px] font-bold text-primary-foreground shadow-md',
            'sm:px-2 sm:text-[10px]',
            placement.badge === 'above' ? 'bottom-[calc(100%+3px)]' : 'top-[calc(100%+3px)]',
          )}
        >
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span
              className="absolute inline-flex h-full w-full rounded-full bg-white/80"
              style={{ animation: reduced ? undefined : 'journey-station-ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite' }}
            />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
          </span>
          أنت هنا
        </span>
      )}

      {/* Nameplate, styled after the artwork's own yellow station labels. It is
          a second target for the same action, so it is hidden from assistive
          tech — the pin already carries the station's name and status. */}
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={() => (clickable ? onActivate() : onOpen())}
        onMouseEnter={onOpen}
        onMouseLeave={onClose}
        className={cn(
          'absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-md font-bold shadow-md backdrop-blur-sm',
          'px-1.5 py-0.5 text-[9px] sm:px-2.5 sm:py-1 sm:text-sm lg:text-base',
          !clickable && 'cursor-default',
          anchor.labelSide === 'right'
            ? 'left-[calc(100%+4px)] sm:left-[calc(100%+8px)]'
            : 'right-[calc(100%+4px)] sm:right-[calc(100%+8px)]',
          plate,
        )}
      >
        {station.title_ar}
      </button>

      {open && (
        <StationPreviewCard
          id={previewId}
          title={station.title_ar}
          presentation={presentation}
          placement={placement}
          badgeSameSide={badgeSameSide && isHere}
        />
      )}
    </div>
  );
}
