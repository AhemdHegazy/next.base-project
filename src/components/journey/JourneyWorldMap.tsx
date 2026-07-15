import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Flag, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { JourneyPhase, JourneyStation } from '@/types/journey';
import { findCurrentStep, isStationComplete } from '@/lib/journey-progress';

/**
 * Hotspot anchors for public/journey/map/worldmap-phases.png.
 *
 * These pin STATIONS (المحطات), not phases: the artwork's four landmarks are the
 * four stations of المرحلة الثانية — the chest + binoculars (الأكتشاف والحافزية),
 * the teacher + reader (الفهم والاكتساب), the compass + council (الأنعكاس والتأثير),
 * and the lighthouse (قمرة المعرفة بالمهارات). The dotted trail runs between them.
 *
 * `x`/`y` are percentages from the artwork's LEFT and TOP edges (applied as CSS
 * left/top, which are physical and so unaffected by dir="rtl").
 *
 * Tuned to the current PNG — swap the artwork and these need a re-tune.
 */
interface Hotspot {
  /** Matched against the station title, alef-normalized. */
  match: string[];
  x: number;
  y: number;
  /** Which side of the pin the nameplate sits on, so it never runs off the artwork. */
  labelSide: 'left' | 'right';
}

const HOTSPOTS: Hotspot[] = [
  { match: ['اكتشاف', 'حافزية'], x: 15, y: 11, labelSide: 'right' },
  { match: ['فهم', 'اكتساب'], x: 71, y: 22, labelSide: 'left' },
  { match: ['انعكاس', 'تاثير'], x: 24, y: 80, labelSide: 'right' },
  { match: ['قمرة', 'معرفة'], x: 62, y: 70, labelSide: 'left' },
];

/** The ship's course, following the dotted trail drawn on the artwork. */
const SHIP_STOPS = [
  { x: 33, y: 13 },
  { x: 61, y: 43 },
  { x: 33, y: 75 },
  { x: 62, y: 58 },
];

/**
 * The data spells these titles with hamza (الأكتشاف, الأنعكاس) while the artwork
 * and everyday writing often drop it. Fold every alef form to a bare ا before
 * matching, so a title can't miss its landmark over a spelling variant.
 */
const normalize = (s: string) => s.replace(/[أإآا]/g, 'ا').replace(/\s+/g, '');

type StationState = 'done' | 'current' | 'locked';

type MapStation = {
  station: JourneyStation;
  spot: Hotspot;
  state: StationState;
  approved: number;
  total: number;
};

/**
 * Pairs each station with a place on the map: title match first, so the artwork's
 * landmarks line up with the stations they were drawn for; then a positional
 * fallback, so a renamed station still gets a pin rather than vanishing.
 */
function assignHotspots(stations: JourneyStation[]): Hotspot[] {
  const taken = new Set<number>();

  return stations.map((station, i) => {
    const title = normalize(station.title_ar ?? '');

    const hit = HOTSPOTS.findIndex((h, hi) =>
      !taken.has(hi) && h.match.some((m) => title.includes(normalize(m))),
    );

    if (hit !== -1) {
      taken.add(hit);
      return HOTSPOTS[hit];
    }

    const free = HOTSPOTS.findIndex((_, hi) => !taken.has(hi));
    if (free !== -1) {
      taken.add(free);
      return HOTSPOTS[free];
    }

    // More stations than the artwork has landmarks: spread the rest down the middle.
    return { match: [], x: 48, y: 18 + ((i * 20) % 62), labelSide: 'right' as const };
  });
}

export interface JourneyWorldMapProps {
  phases: JourneyPhase[];
  /** Fired only for the station the student is actually on. */
  onStationClick?: (station: JourneyStation) => void;
}

/**
 * The student's journey as the program's illustrated world map — the first thing
 * they see on /journey.
 *
 * The artwork is the hero; everything here is an overlay positioned in percentages
 * on top of it, so the map scales with the viewport without the pins drifting.
 * Only the current station is lit and interactive; the rest are grey and inert,
 * which keeps the map honest about the journey's sequential unlock.
 */
export function JourneyWorldMap({ phases, onStationClick }: JourneyWorldMapProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const frameRef = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);

  // prefers-reduced-motion gates the ship, the pulse and the parallax. Read live so
  // toggling the OS setting doesn't require a reload.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const current = useMemo(() => findCurrentStep(phases), [phases]);

  // Every station of every non-external phase, in journey order.
  const stations = useMemo(
    () => phases.filter((p) => !p.is_external).flatMap((p) => p.stations),
    [phases],
  );

  const mapped: MapStation[] = useMemo(() => {
    const spots = assignHotspots(stations);

    return stations.map((station, i) => {
      const total = station.steps.length;
      const approved = station.steps.filter((s) => s.submission?.status === 'approved').length;

      const state: StationState = isStationComplete(station)
        ? 'done'
        : current?.stationId === station.id
          ? 'current'
          : 'locked';

      return { station, spot: spots[i], state, approved, total };
    });
  }, [stations, current]);

  // The ship moors at the station the student is on.
  const shipStop = useMemo(() => {
    const idx = mapped.findIndex((m) => m.state === 'current');
    const fallback = Math.max(0, mapped.filter((m) => m.state === 'done').length - 1);
    const i = idx === -1 ? fallback : idx;
    return SHIP_STOPS[Math.min(Math.max(i, 0), SHIP_STOPS.length - 1)];
  }, [mapped]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    // A few pixels of counter-drift — never enough to unseat a pin from its landmark.
    setTilt({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * -10,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * -10,
    });
  };

  if (stations.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">لا توجد محطات في هذه الرحلة.</p>;
  }

  return (
    <div
      ref={frameRef}
      dir="rtl"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      className="relative w-full overflow-hidden rounded-2xl border shadow-sm"
    >
      {/* aspect-ratio holds the frame, so the pins never reflow against the art. */}
      <div className="relative aspect-[16/9] w-full">
        <img
          src="/journey/map/worldmap-phases.png"
          alt="خريطة رحلة المؤثر المهاري"
          className="absolute inset-0 h-full w-full select-none object-cover transition-transform duration-300 ease-out motion-reduce:transform-none"
          style={{ transform: reduced ? undefined : `scale(1.04) translate(${tilt.x}px, ${tilt.y}px)` }}
          draggable={false}
          decoding="async"
        />

        {/* The ship, moored at the student's current station. */}
        <span
          className={cn(
            'pointer-events-none absolute z-10 text-2xl drop-shadow-md sm:text-3xl',
            !reduced && 'transition-[left,top] duration-[1200ms] ease-in-out',
          )}
          style={{
            left: `${shipStop.x}%`,
            top: `${shipStop.y}%`,
            // Centres the glyph on the stop. Set here rather than via -translate-*
            // classes because the bob keyframe animates `transform` and would
            // otherwise cancel them out.
            transform: 'translate(-50%, -50%)',
            animation: reduced ? undefined : 'journey-ship-bob 3s ease-in-out infinite',
          }}
          aria-hidden
        >
          ⛵
        </span>

        {mapped.map(({ station, spot, state, approved, total }) => {
          const isOpen = hovered === station.id;
          const isCurrent = state === 'current';
          // Only the station the student is on can be opened — the journey unlocks
          // sequentially, so anything else is either finished or not theirs yet.
          const clickable = isCurrent && !!onStationClick;

          return (
            <div
              key={station.id}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStationClick(station)}
                onMouseEnter={() => setHovered(station.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(station.id)}
                onBlur={() => setHovered(null)}
                aria-label={`${station.title_ar} — ${approved} من ${total} خطوة معتمدة`}
                className={cn(
                  'group relative flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg',
                  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80',
                  isCurrent
                    ? 'border-white bg-primary text-primary-foreground transition-transform duration-200 hover:scale-110 motion-reduce:transform-none'
                    : 'cursor-default border-white/70 bg-slate-400 text-white/90',
                )}
              >
                {/* The pulse marks the station the student is on — the map's one loud element. */}
                {isCurrent && !reduced && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60" aria-hidden />
                )}

                <span className="relative">
                  {state === 'done' && <Check className="h-5 w-5" strokeWidth={3} />}
                  {state === 'current' && <Flag className="h-5 w-5" />}
                  {state === 'locked' && <Lock className="h-4 w-4" />}
                </span>
              </button>

              {/* Nameplate, styled after the artwork's own yellow station labels. It
                  shares the pin's click target when the station is open; when it
                  isn't, it is inert like the pin. */}
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStationClick(station)}
                onMouseEnter={() => setHovered(station.id)}
                onMouseLeave={() => setHovered(null)}
                tabIndex={-1}
                className={cn(
                  'absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold shadow-md backdrop-blur-sm sm:text-xs',
                  spot.labelSide === 'right' ? 'left-[calc(100%+8px)]' : 'right-[calc(100%+8px)]',
                  isCurrent
                    ? 'bg-slate-900/85 text-amber-300'
                    : 'cursor-default bg-slate-700/60 text-white/60',
                )}
              >
                {station.title_ar}
              </button>

              {/* Progress popover on hover/focus. */}
              {isOpen && (
                <div
                  className={cn(
                    'pointer-events-none absolute left-1/2 top-[calc(100%+10px)] z-30 w-44 -translate-x-1/2',
                    'rounded-xl border bg-card/95 p-2.5 text-right shadow-xl backdrop-blur',
                    'animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none',
                  )}
                >
                  <p className="truncate text-xs font-bold">{station.title_ar}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', state === 'done' ? 'bg-emerald-500' : 'bg-primary')}
                      style={{ width: `${total === 0 ? 0 : Math.round((approved / total) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {state === 'done'
                      ? 'مكتملة'
                      : state === 'locked'
                        ? 'مقفلة — أكمل ما قبلها'
                        : <><span dir="ltr">{approved} / {total}</span> خطوة معتمدة</>}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Scoped to the map — no global stylesheet edit needed. The translate is
          repeated in each frame because a transform animation replaces, not adds. */}
      <style>{`
        @keyframes journey-ship-bob {
          0%, 100% { transform: translate(-50%, -50%) rotate(-3deg); }
          50%      { transform: translate(-50%, -62%) rotate(3deg); }
        }
      `}</style>
    </div>
  );
}
