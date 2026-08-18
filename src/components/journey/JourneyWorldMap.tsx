import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageOff, MapPinOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { JourneyPhase, JourneyStation } from '@/types/journey';
import { MAP_ARTWORK, SHIP_ARTWORK } from './map/mapAssets';
import {
  MAP_ANCHORS,
  MAP_VISUALS,
  assignMapAnchors,
  resolveShipStop,
  warnOnMapFallback,
  type MapAnchor,
} from './map/mapAnchors';
import {
  describeMapStation,
  findMapCurrentStep,
  isJourneyMapEmpty,
  type JourneyMapStationPresentation,
} from './map/mapStationState';
import { JourneyMapAnchor } from './map/JourneyMapAnchor';
import { JourneyMapLegend } from './map/JourneyMapLegend';

/**
 * Everything about WHERE things sit on the artwork — hotspot coordinates, title
 * aliases, label sides, ship stops, fallbacks — lives in ./map/mapAnchors.ts.
 * Everything about WHAT a station is doing lives in ./map/mapStationState.ts.
 * This file renders them.
 */

type MapStation = {
  station: JourneyStation;
  spot: MapAnchor;
  presentation: JourneyMapStationPresentation;
};

export interface JourneyWorldMapProps {
  phases: JourneyPhase[];
  /**
   * Fired for a station the student can act on. The second argument is the
   * step inside *that* station they should land on, so the map cannot send them
   * somewhere else.
   */
  onStationClick?: (station: JourneyStation, stepId?: number) => void;
  /** The page's own list view, offered when the map cannot be drawn. */
  onShowList?: () => void;
}

/** A card in the map's place — for a journey with no stations, or a missing image. */
function MapNotice({
  icon: Icon,
  title,
  body,
  onShowList,
}: {
  icon: typeof ImageOff;
  title: string;
  body: string;
  onShowList?: () => void;
}) {
  return (
    <div
      dir="rtl"
      className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-muted/30 px-6 py-12 text-center"
    >
      <Icon className="h-8 w-8 text-muted-foreground" aria-hidden />
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-sm text-xs text-muted-foreground pt-2">{body}</p>
      {onShowList && (
        <button
          type="button"
          onClick={onShowList}
          className="mt-2 rounded-lg border bg-card px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          عرض الرحلة كقائمة
        </button>
      )}
    </div>
  );
}

/**
 * The student's journey as the program's illustrated world map — the first thing
 * they see on /journey.
 *
 * The artwork is the hero; everything here is an overlay positioned in
 * percentages on top of it, so the map scales with the viewport without the pins
 * drifting. Each station reads its own state — finished, current, waiting on the
 * facilitator, closed, or empty — and only a station with work the student can
 * actually do is clickable.
 */
export function JourneyWorldMap({ phases, onStationClick, onShowList }: JourneyWorldMapProps) {
  const [openStation, setOpenStation] = useState<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const frameRef = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);
  const [artworkFailed, setArtworkFailed] = useState(false);

  // prefers-reduced-motion gates the ship, the pulse and the parallax. Read live so
  // toggling the OS setting doesn't require a reload.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  // Every station of every non-external phase, in journey order.
  const stations = useMemo(
    () => phases.filter((p) => !p.is_external).flatMap((p) => p.stations),
    [phases],
  );

  const mapped: MapStation[] = useMemo(() => {
    const assignments = assignMapAnchors(stations);
    warnOnMapFallback(assignments);

    // The map's own current step, not findCurrentStep()'s: a submitted step is
    // not something the student can act on, so it does not make its station
    // current — it makes it `awaiting`.
    const current = findMapCurrentStep(stations);

    return stations.map((station, i) => ({
      station,
      spot: assignments[i].anchor,
      presentation: describeMapStation(station, {
        currentStepId: current?.stepId,
        canOpen: !!onStationClick,
      }),
    }));
  }, [stations, onStationClick]);

  // The ship moors at the station the student is standing on.
  const shipStop = useMemo(
    () => resolveShipStop(MAP_ANCHORS, {
      currentIndex: mapped.findIndex((m) => m.presentation.isHere),
      doneCount: mapped.filter((m) => m.presentation.state === 'completed').length,
    }),
    [mapped],
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    // A few pixels of counter-drift — never enough to unseat a pin from its landmark.
    setTilt({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * -MAP_VISUALS.tiltRangePx,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * -MAP_VISUALS.tiltRangePx,
    });
  };

  if (isJourneyMapEmpty(stations)) {
    return (
      <MapNotice
        icon={MapPinOff}
        title="لا توجد محطات في هذه الرحلة بعد"
        body="لم تُضَف محطات إلى رحلتك حتى الآن، فلا توجد خريطة لعرضها. تواصل مع الميسّر إن كنت تتوقع محطات هنا."
        onShowList={onShowList}
      />
    );
  }

  // A broken artwork leaves the pins floating over nothing, so the whole overlay
  // goes with it — invisible hotspots on empty space are worse than no map.
  if (artworkFailed) {
    return (
      <MapNotice
        icon={ImageOff}
        title="تعذّر تحميل صورة الخريطة"
        body="لم تُحمَّل صورة الخريطة، ولا يمكن عرض المحطات في أماكنها بدونها. حدّث الصفحة، أو تابع رحلتك من القائمة."
        onShowList={onShowList}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={frameRef}
        dir="rtl"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        // Escape closes whichever preview is open, wherever focus happens to be.
        onKeyDown={(e) => {
          if (e.key === 'Escape' && openStation !== null) {
            e.stopPropagation();
            setOpenStation(null);
          }
        }}
        className="relative w-full overflow-hidden rounded-2xl border shadow-sm"
      >
        {/* aspect-ratio holds the frame, so the pins never reflow against the art.
            The artwork is 3000×1688 (1.7773) against the frame's 1.7778, so
            object-cover crops well under a pixel — cover and contain are the same
            picture here, and cover keeps the corners honest. */}
        <div className="relative aspect-[16/9] w-full">
          {/* The parallax rides this layer, not the <img>, so the pins drift WITH
              the artwork. While the transform sat on the image alone, every anchor
              was read against an artwork zoomed 4% and nudged up to 10px away from
              it — the pins were measured against a map that had already moved. */}
          <div
            className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transform-none"
            style={{
              transform: reduced
                ? undefined
                : `scale(${MAP_VISUALS.parallaxScale}) translate(${tilt.x}px, ${tilt.y}px)`,
            }}
          >
            <img
              src={MAP_ARTWORK.src}
              alt={MAP_ARTWORK.alt}
              className="absolute inset-0 h-full w-full select-none object-cover"
              draggable={false}
              decoding="async"
              onError={() => setArtworkFailed(true)}
            />

            {/* The ship, moored at the student's current station. The artwork's own
                vessel rather than a ⛵, which rendered as a different drawing on
                every platform and at a size the map never agreed with. */}
            <div
              className={cn(
                'pointer-events-none absolute z-10',
                !reduced && 'transition-[left,top] duration-[1200ms] ease-in-out',
              )}
              style={{
                left: `${shipStop.x}%`,
                top: `${shipStop.y}%`,
                width: `${MAP_VISUALS.shipWidthPercent * (shipStop.scale ?? 1)}%`,
                // Centring and any per-stop heading live here; the bob owns the
                // <img>'s transform outright and would otherwise cancel them.
                transform: `translate(-50%, -50%) rotate(${shipStop.rotation ?? 0}deg)`,
              }}
              aria-hidden
            >
              <img
                src={SHIP_ARTWORK.src}
                alt={SHIP_ARTWORK.alt}
                className="w-full select-none drop-shadow-md"
                style={{ animation: reduced ? undefined : 'journey-ship-bob 3s ease-in-out infinite' }}
                draggable={false}
                decoding="async"
              />
            </div>

            {mapped.map(({ station, spot, presentation }) => (
              <JourneyMapAnchor
                key={station.id}
                station={station}
                anchor={spot}
                presentation={presentation}
                open={openStation === station.id}
                reduced={reduced}
                onOpen={() => setOpenStation(station.id)}
                onClose={() => setOpenStation((id) => (id === station.id ? null : id))}
                onActivate={() => onStationClick?.(station, presentation.actionableStepId)}
              />
            ))}
          </div>
        </div>

        {/* Scoped to the map — no global stylesheet edit needed. */}
        <style>{`
          /* The ship's own transform, kept free of the centring and heading, which
             live on its wrapper — a transform animation replaces, never adds. */
          @keyframes journey-ship-bob {
            0%, 100% { transform: translateY(0)    rotate(-3deg); }
            50%      { transform: translateY(-12%) rotate(3deg); }
          }
          @keyframes journey-station-breathe {
            0%, 100% { transform: scale(1); }
            50%      { transform: scale(1.16); }
          }
          /* Replaces the pin's shadow-lg for the length of the cycle, so the base
             drop shadow is restated here rather than lost. */
          @keyframes journey-station-glow {
            0%, 100% { box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 0 0 0 rgba(255, 255, 255, 0); }
            50%      { box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 0 14px 4px rgba(255, 255, 255, 0.75); }
          }
          @keyframes journey-station-ping {
            0%        { transform: scale(1);   opacity: 0.65; }
            70%, 100% { transform: scale(2.4); opacity: 0; }
          }
          /* Flashes on the beat each ring launches — 0s and 1.2s of the 2.4s cycle. */
          @keyframes journey-station-flash {
            0%             { opacity: 0.8; }
            16%            { opacity: 0; }
            50%            { opacity: 0.8; }
            66%, 100%      { opacity: 0; }
          }
        `}</style>
      </div>

      <JourneyMapLegend />
    </div>
  );
}
