import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Flag, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { JourneyPhase } from '@/types/journey';
import { findCurrentStep, isPhaseComplete, phaseProgress } from '@/lib/journey-progress';

/**
 * Hotspot anchors for public/journey/map/worldmap-phases.png.
 *
 * Read off the illustration itself — each sits on the landmark the artist drew for
 * that phase: the treasure chest + binoculars (الاكتشاف والحافزية), the teacher and
 * reader cluster (الفهم والاكتساب), and the compass + council (الانعكاس والتأثير).
 * The dotted trail in the art runs between them in that order.
 *
 * `x`/`y` are percentages from the artwork's LEFT and TOP edges (they are applied as
 * CSS left/top, which are physical and so unaffected by dir="rtl").
 *
 * Tuned to the current PNG — swap the artwork and these need a re-tune. They live
 * here as plain data for exactly that reason.
 */
interface Hotspot {
  /** Matched against the phase title before falling back to position. */
  match: string[];
  x: number;
  y: number;
  /** Which side of the pin the nameplate sits on, so it never runs off the artwork. */
  labelSide: 'left' | 'right';
}

const HOTSPOTS: Hotspot[] = [
  { match: ['الاكتشاف', 'الحافزية', 'التهيئة', 'الانطلاق'], x: 15, y: 11, labelSide: 'right' },
  { match: ['الفهم', 'الاكتساب'], x: 71, y: 22, labelSide: 'left' },
  { match: ['الانعكاس', 'التأثير'], x: 24, y: 80, labelSide: 'right' },
];

/** The ship's course, following the dotted trail drawn on the artwork. */
const SHIP_STOPS = [
  { x: 33, y: 13 },
  { x: 61, y: 43 },
  { x: 33, y: 75 },
];

type PhaseState = 'done' | 'current' | 'locked' | 'available';

type MapPhase = {
  phase: JourneyPhase;
  spot: Hotspot;
  state: PhaseState;
  progress: { approved: number; total: number; percent: number };
};

/**
 * Pairs each phase with a place on the map.
 *
 * Title matching first, so the artwork's landmarks line up with the phases they were
 * drawn for; then a positional fallback, so a renamed or extra phase still gets a pin
 * rather than disappearing from the map.
 */
function assignHotspots(phases: JourneyPhase[]): Hotspot[] {
  const taken = new Set<number>();

  return phases.map((phase, i) => {
    const hit = HOTSPOTS.findIndex((h, hi) =>
      !taken.has(hi) && h.match.some((m) => phase.title_ar?.includes(m)),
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

    // More phases than the artwork has landmarks: spread the rest down the middle.
    return { match: [], x: 48, y: 18 + ((i * 20) % 62), labelSide: 'right' as const };
  });
}

export interface JourneyWorldMapProps {
  phases: JourneyPhase[];
  onPhaseClick?: (phase: JourneyPhase) => void;
}

/**
 * The student's journey as the program's illustrated world map — the first thing
 * they see on /journey.
 *
 * The artwork is the hero; everything here is an overlay positioned in percentages
 * on top of it, so the map scales with the viewport without the pins drifting.
 */
export function JourneyWorldMap({ phases, onPhaseClick }: JourneyWorldMapProps) {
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

  const visible = useMemo(() => phases.filter((p) => !p.is_external), [phases]);
  const current = useMemo(() => findCurrentStep(phases), [phases]);

  const mapped: MapPhase[] = useMemo(() => {
    const spots = assignHotspots(visible);

    return visible.map((phase, i) => {
      const progress = phaseProgress(phase);
      const done = isPhaseComplete(phase);
      const isCurrent = current?.phaseId === phase.id;

      const state: PhaseState = done
        ? 'done'
        : isCurrent
          ? 'current'
          : phase.is_locked
            ? 'locked'
            : 'available';

      return { phase, spot: spots[i], state, progress };
    });
  }, [visible, current]);

  // The ship rests at the stop belonging to the phase the student is on; with no
  // current phase (all done) it moors at the last one it reached.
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

  if (visible.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">لا توجد مراحل في هذه الرحلة.</p>;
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

        {/* The ship, moored at the student's current place on the trail. */}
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

        {mapped.map(({ phase, spot, state, progress }) => {
          const isOpen = hovered === phase.id;

          return (
            <div
              key={phase.id}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <button
                type="button"
                onClick={() => onPhaseClick?.(phase)}
                onMouseEnter={() => setHovered(phase.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(phase.id)}
                onBlur={() => setHovered(null)}
                aria-label={`${phase.title_ar} — ${progress.approved} من ${progress.total} خطوة معتمدة`}
                className={cn(
                  'group relative flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg',
                  'transition-transform duration-200 hover:scale-110 motion-reduce:transform-none motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80',
                  state === 'done' && 'border-white bg-emerald-500 text-white',
                  state === 'current' && 'border-white bg-primary text-primary-foreground',
                  state === 'locked' && 'border-white/70 bg-slate-400/90 text-white',
                  state === 'available' && 'border-white bg-amber-400 text-slate-900',
                )}
              >
                {/* The pulse marks the phase the student is on — the map's one loud element. */}
                {state === 'current' && !reduced && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60" aria-hidden />
                )}

                <span className="relative">
                  {state === 'done' && <Check className="h-5 w-5" strokeWidth={3} />}
                  {state === 'current' && <Flag className="h-5 w-5" />}
                  {state === 'locked' && <Lock className="h-4 w-4" />}
                  {state === 'available' && <Flag className="h-4 w-4" />}
                </span>
              </button>

              {/* Nameplate, styled after the artwork's own yellow phase labels. */}
              <span
                className={cn(
                  'pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold shadow-md sm:text-xs',
                  'bg-slate-900/80 text-amber-300 backdrop-blur-sm',
                  spot.labelSide === 'right' ? 'left-[calc(100%+8px)]' : 'right-[calc(100%+8px)]',
                )}
              >
                {phase.title_ar}
              </span>

              {/* Progress popover on hover/focus. */}
              {isOpen && (
                <div
                  className={cn(
                    'pointer-events-none absolute left-1/2 top-[calc(100%+10px)] z-30 w-44 -translate-x-1/2',
                    'rounded-xl border bg-card/95 p-2.5 text-right shadow-xl backdrop-blur',
                    'animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none',
                  )}
                >
                  <p className="truncate text-xs font-bold">{phase.title_ar}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', state === 'done' ? 'bg-emerald-500' : 'bg-primary')}
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {state === 'locked'
                      ? 'مقفلة — أكمل ما قبلها'
                      : <><span dir="ltr">{progress.approved} / {progress.total}</span> خطوة معتمدة</>}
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
