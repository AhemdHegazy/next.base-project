import { useEffect, useMemo, useRef } from 'react';
import { Lock, Check, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { JourneyPhase, JourneyStation, JourneyStep } from '@/types/journey';
import {
  findCurrentStep,
  isPhaseComplete,
  isStationComplete,
  phaseProgress,
  stepVisualState,
  type StepVisualState,
} from '@/lib/journey-progress';

/**
 * Per-phase accent, echoing the gold → green → teal → blue run of the program's
 * printed infographic. Cycled by phase index so any number of phases stays legible.
 *
 * `raw` duplicates the Tailwind hue as a literal because the phase header's
 * progress ring is a conic-gradient, which needs a colour value rather than a
 * class. Keep it in sync with the classes beside it.
 */
const PHASE_ACCENTS = [
  {
    raw: '#f59e0b', // amber-500
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    soft: 'bg-amber-50/60 dark:bg-amber-950/20',
    border: 'border-amber-300/70',
    ring: 'ring-amber-400/40',
    rail: 'bg-amber-500',
    fill: 'border-amber-500 bg-amber-500',
  },
  {
    raw: '#10b981', // emerald-500
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    soft: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    border: 'border-emerald-300/70',
    ring: 'ring-emerald-400/40',
    rail: 'bg-emerald-500',
    fill: 'border-emerald-500 bg-emerald-500',
  },
  {
    raw: '#14b8a6', // teal-500
    dot: 'bg-teal-500',
    text: 'text-teal-700 dark:text-teal-400',
    soft: 'bg-teal-50/60 dark:bg-teal-950/20',
    border: 'border-teal-300/70',
    ring: 'ring-teal-400/40',
    rail: 'bg-teal-500',
    fill: 'border-teal-500 bg-teal-500',
  },
  {
    raw: '#0ea5e9', // sky-500
    dot: 'bg-sky-500',
    text: 'text-sky-700 dark:text-sky-400',
    soft: 'bg-sky-50/60 dark:bg-sky-950/20',
    border: 'border-sky-300/70',
    ring: 'ring-sky-400/40',
    rail: 'bg-sky-500',
    fill: 'border-sky-500 bg-sky-500',
  },
] as const;

type Accent = (typeof PHASE_ACCENTS)[number];

const accentFor = (index: number): Accent => PHASE_ACCENTS[index % PHASE_ACCENTS.length];

export interface JourneyRoadmapProps {
  phases: JourneyPhase[];
  /** admin = structure (no locks/progress); student = progress. */
  mode: 'structure' | 'progress';
  onStepClick?: (step: JourneyStep, ctx: { phase: JourneyPhase; station?: JourneyStation }) => void;
}

function StepNodeIcon({ state }: { state: StepVisualState }) {
  switch (state) {
    // White on the accent fill, not the accent itself — see StepNode: a done node
    // is filled, so the check reads against the fill rather than the card.
    case 'done':
      return <Check className="h-[18px] w-[18px] text-white" strokeWidth={3} />;
    case 'current':
      return <span className="block h-3 w-3 rounded-full bg-primary" />;
    case 'submitted':
      return <Clock className="h-[18px] w-[18px] text-amber-600 dark:text-amber-500" />;
    case 'locked':
      return <Lock className="h-3.5 w-3.5 text-muted-foreground/70" />;
    // Deliberately quiet, and hollow rather than arrowed: an open step is not a
    // call to action — the pulsing current node is, and two "go here" markers in
    // one lane cancel each other out.
    case 'available':
      return <span className="block h-2.5 w-2.5 rounded-full border-2 border-foreground/25" />;
    default:
      return <span className="block h-2 w-2 rounded-full bg-muted-foreground/30" />;
  }
}

/**
 * One step = a circular marker + its title beneath, laid along a connector track.
 *
 * The marker's *fill* carries the state, not its hue: filled = behind you,
 * haloed = you are here, hollow = ahead. Hue alone would fail the colour-blind
 * student and would fight the lane accent it sits on; fill reads at a glance and
 * lets a completed run and its rail render as one continuous travelled line.
 */
function StepNode({
  step,
  state,
  accent,
  index,
  onClick,
}: {
  step: JourneyStep;
  state: StepVisualState;
  accent: Accent;
  index: number;
  onClick?: () => void;
}) {
  const isDim = state === 'locked' || state === 'upcoming';

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${index * 45}ms` }}
      className={cn(
        // w-32 is load-bearing: StepTrack's connector offsets are derived from it.
        'group relative flex w-32 shrink-0 flex-col items-center gap-2 rounded-xl p-2 text-center',
        'admin-row-in transition-transform duration-200',
        'hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        isDim && 'opacity-60',
      )}
      aria-label={step.title_ar}
    >
      <span
        className={cn(
          // h-10 w-10 is load-bearing: StepTrack's connector offsets derive from it.
          // Weight is added with ring/shadow/fill, which grow outside the layout
          // box and so leave the rail geometry untouched.
          'relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-200',
          state === 'done' && cn(accent.fill, 'shadow-sm'),
          state === 'current' && 'journey-node-pulse border-primary bg-card shadow-md ring-4 ring-primary/15',
          state === 'submitted' && 'border-amber-400 bg-amber-50 shadow-sm dark:bg-amber-950/30',
          state === 'available' && cn(accent.border, 'bg-card shadow-sm'),
          isDim && 'border-border bg-muted shadow-none',
          'group-hover:shadow-md',
        )}
      >
        <StepNodeIcon state={state} />
      </span>

      <span
        className={cn(
          'line-clamp-2 text-[11px] leading-tight',
          state === 'current' ? 'font-bold text-foreground' : 'font-medium text-foreground/85',
        )}
      >
        {step.title_ar}
      </span>

      {step.grade_upper != null && (
        <span
          className={cn(
            'rounded-full px-1.5 text-[10px] font-semibold tabular-nums',
            state === 'done'
              ? cn(accent.soft, accent.text)
              : 'bg-muted text-muted-foreground',
          )}
        >
          <span dir="ltr">{step.grade_upper}</span>
        </span>
      )}
    </button>
  );
}

/**
 * A connected track of step nodes — the visual "path" between milestones.
 *
 * Each node past the first draws its own leading segment, rather than one line
 * spanning the row: that way a lone step draws no track at all, and the track can
 * never outrun the nodes it connects.
 *
 * Track geometry, in px — derived from StepNode's own classes, keep in sync:
 *   NODE_W 128 = w-32 · GAP 4 = the row's gap-1 · CIRCLE 40 = the h-10 w-10 marker
 *   EDGE = (128 - 40) / 2 = 44 → node edge to circle edge
 * A segment runs from the previous circle's outer edge to this one's:
 *   start = -(GAP + EDGE) = -48px (-start-12) · width = GAP + 2*EDGE = 92px
 * Change StepNode's w-32 or h-10 w-10 and these must be re-derived together, or
 * the track will detach from the circles. Rail *thickness* is free — the segment
 * is centred on the circle by -translate-y-1/2.
 * Edge-to-edge rather than centre-to-centre (100px): the latter would cross the
 * previous circle and, since later siblings paint over earlier ones, draw on top
 * of it — which would then need z-index juggling.
 */
function StepTrack({
  steps,
  phase,
  station,
  accent,
  mode,
  currentStepId,
  onStepClick,
}: {
  steps: JourneyStep[];
  phase: JourneyPhase;
  station?: JourneyStation;
  accent: Accent;
  mode: 'structure' | 'progress';
  currentStepId?: number;
  onStepClick?: JourneyRoadmapProps['onStepClick'];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLDivElement>(null);

  /**
   * Bring the current step into view inside its own lane.
   *
   * The journey runs right → left, so a lane's resting scroll position shows the
   * *earliest* steps — which on a narrow phone is exactly the part the student has
   * already finished, leaving the step they're actually on off-screen.
   *
   * scrollLeft is adjusted by a delta measured from getBoundingClientRect rather
   * than set absolutely: RTL browsers disagree on scrollLeft's origin (negative vs
   * positive), but a *relative* nudge in visual coordinates is correct under both.
   * scrollIntoView is avoided deliberately — it walks every scrollable ancestor and
   * would drag the page along with the lane.
   */
  useEffect(() => {
    const track = trackRef.current;
    const node = currentRef.current;
    if (!track || !node) return;
    if (track.scrollWidth <= track.clientWidth) return; // fits — nothing to do

    const trackBox = track.getBoundingClientRect();
    const nodeBox = node.getBoundingClientRect();
    track.scrollLeft +=
      (nodeBox.left + nodeBox.width / 2) - (trackBox.left + trackBox.width / 2);
  }, [currentStepId]);

  if (steps.length === 0) return null;

  // Resolved once so a node and the segment leaving it can never disagree.
  // In structure mode there is no per-student progress: every node reads as its
  // phase accent rather than as locked/done — which also leaves the track gray,
  // since nothing is ever 'done'. That matches the vertical phase connector,
  // which likewise only fills in progress mode.
  const states: StepVisualState[] = steps.map((step) => (
    mode === 'structure'
      ? 'available'
      : stepVisualState(step, step.id === currentStepId)
  ));

  return (
    // nowrap: an absolutely-positioned segment cannot follow a node that wraps to a
    // second row — it would strand a stub pointing back into empty space. A station
    // holds at most 4 nodes (~396px), so only a narrow phone scrolls.
    // py-3 is load-bearing: overflow-x:auto makes overflow-y compute to auto, which
    // would otherwise clip the focus ring (ring-2 + ring-offset-2), the hover lift,
    // admin-row-in's transient translateY, and journey-node-pulse's 6px glow.
    <div ref={trackRef} className="flex flex-nowrap items-stretch justify-start gap-1 overflow-x-auto py-3">
      {steps.map((step, i) => (
        // The segment hangs off this wrapper, not the button: the button carries a
        // hover lift and dims to opacity-60 when locked, and the track must not
        // ride either — the node should lift off a static line.
        <div
          key={step.id}
          ref={states[i] === 'current' ? currentRef : undefined}
          className="relative flex shrink-0"
        >
          {i > 0 && (
            <span
              aria-hidden
              // Each completed step lights the edge leaving it, so the fill stops
              // at the current node. Kept local rather than a prefix scan: on
              // out-of-order data it still tells the truth about finished work.
              style={states[i - 1] === 'done' ? { animationDelay: `${i * 45}ms` } : undefined}
              className={cn(
                // top-7 = p-2 (8) + half the circle (20) = the circle's centre; the
                // rule is 3px tall, so -translate-y-1/2 sits it ON 28, not 28–31.
                // -start-12 is a logical inset, so it flips under dir="rtl" with no
                // second code path.
                'pointer-events-none absolute top-7 -start-12 h-[3px] w-[92px] -translate-y-1/2 rounded-full',
                states[i - 1] === 'done'
                  ? cn(accent.rail, 'journey-rail-fill')
                  : 'bg-border/70',
              )}
            />
          )}
          <StepNode
            step={step}
            state={states[i]}
            accent={accent}
            index={i}
            onClick={onStepClick ? () => onStepClick(step, { phase, station }) : undefined}
          />
        </div>
      ))}
    </div>
  );
}

/** One fact about a phase: a value and what it counts. */
function PhaseStat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <span className="flex items-baseline gap-1">
      <span className="text-sm font-bold tabular-nums text-foreground" dir="ltr">{value}</span>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </span>
  );
}

/**
 * The journey as a connected path of milestones — one section per phase, stations
 * as labelled sub-groups, steps as node chips along a track.
 *
 * One component serves both audiences via `mode`, so the admin preview and the
 * student's progress map can never fall out of sync structurally.
 */
export function JourneyRoadmap({ phases, mode, onStepClick }: JourneyRoadmapProps) {
  const current = useMemo(
    () => (mode === 'progress' ? findCurrentStep(phases) : null),
    [phases, mode],
  );

  const visible = mode === 'progress' ? phases.filter((p) => !p.is_external) : phases;

  if (visible.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">لا توجد مراحل في هذه الرحلة.</p>
    );
  }

  return (
    <div dir="rtl" className="relative space-y-3">
      {visible.map((phase, pi) => {
        const accent = accentFor(pi);
        const progress = phaseProgress(phase);
        const complete = mode === 'progress' && isPhaseComplete(phase);
        const isCurrentPhase = current?.phaseId === phase.id;
        const activities = phase.activities ?? [];

        return (
          <section key={phase.id} className="relative pb-2">
            {/* Vertical connector joining this phase's milestone to the next. */}
            {pi < visible.length - 1 && (
              <span
                className={cn(
                  'absolute right-[23px] top-14 bottom-0 w-0.5 rounded-full',
                  complete ? accent.rail : 'bg-border/70',
                )}
                aria-hidden
              />
            )}

            <header className="relative flex items-center gap-3">
              {/* The milestone node. In progress mode its ring *is* the phase's
                  completion — the number sits inside what it has earned. */}
              {mode === 'progress' ? (
                <span
                  className={cn(
                    'relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full shadow-sm transition-shadow',
                    isCurrentPhase && 'ring-4',
                    isCurrentPhase && accent.ring,
                  )}
                  style={{
                    background: `conic-gradient(${accent.raw} ${progress.percent}%, hsl(var(--border)) ${progress.percent}%)`,
                  }}
                >
                  <span className="grid h-[42px] w-[42px] place-items-center rounded-full bg-card">
                    {complete
                      ? <Check className={cn('h-5 w-5', accent.text)} strokeWidth={3} />
                      : <span className={cn('text-sm font-bold tabular-nums', accent.text)} dir="ltr">{phase.order}</span>}
                  </span>
                </span>
              ) : (
                <span
                  className={cn(
                    'relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 bg-card font-bold shadow-sm',
                    accent.border,
                  )}
                >
                  <span className={cn('text-sm tabular-nums', accent.text)} dir="ltr">{phase.order}</span>
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className={cn('truncate text-base font-bold', accent.text)}>{phase.title_ar}</h3>
                  {phase.is_external && (
                    <span className="rounded-full border border-dashed border-muted-foreground/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      خارجي
                    </span>
                  )}
                </div>

                {/* The phase's facts, as a stat row rather than muted chips.
                    No percentage here: the milestone ring already carries it, and
                    the page header above reports a *points*-based percentage — two
                    different numbers labelled "%" side by side would just read as
                    a bug. The ring shows the shape, `6/11` gives the detail. */}
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  {phase.duration_hours != null && (
                    // Number() drops the decimal cast's trailing .0 — the API sends '35.0'.
                    <PhaseStat value={Number(phase.duration_hours)} label="ساعة" />
                  )}
                  {mode === 'progress' && (
                    <PhaseStat value={`${progress.approved}/${progress.total}`} label="نشاط" />
                  )}
                </div>
              </div>
            </header>

            <div
              className={cn(
                'mr-[23px] mt-2 space-y-2 rounded-2xl border p-3 pr-6',
                accent.soft,
                phase.is_external && 'border-dashed',
              )}
            >
              {phase.stations.map((station, si) => {
                // Students only ever see one non-external phase, so cycling the
                // palette by phase would paint their whole journey a single colour.
                // Cycle by station for them; the admin, who sees every phase, keeps
                // the gold → green → teal → blue run across the phases themselves.
                const stationAccent = accentFor(mode === 'progress' ? si : pi);
                const done = mode === 'progress' && isStationComplete(station);

                return (
                  <div key={station.id} className="px-2 py-1">
                    <div className="flex items-center gap-2">
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', stationAccent.dot)} aria-hidden />
                      <h4 className="text-xs font-semibold text-foreground/85">{station.title_ar}</h4>
                      {station.duration_hours != null && (
                        <span className="text-[10px] text-muted-foreground">
                          <span className="tabular-nums" dir="ltr">{Number(station.duration_hours)}</span> ساعة
                        </span>
                      )}
                      {done && (
                        <Check className={cn('h-3 w-3 shrink-0', stationAccent.text)} strokeWidth={3} aria-label="محطة مكتملة" />
                      )}
                    </div>
                    <StepTrack
                      steps={station.steps}
                      phase={phase}
                      station={station}
                      accent={stationAccent}
                      mode={mode}
                      currentStepId={current?.stepId}
                      onStepClick={onStepClick}
                    />
                  </div>
                );
              })}

              {activities.length > 0 && (
                <div className="rounded-xl px-2 py-1">
                  {phase.stations.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', accent.dot)} aria-hidden />
                      <h4 className="text-xs font-semibold text-foreground/85">أنشطة المرحلة</h4>
                    </div>
                  )}
                  <StepTrack
                    steps={activities}
                    phase={phase}
                    accent={accent}
                    mode={mode}
                    currentStepId={current?.stepId}
                    onStepClick={onStepClick}
                  />
                </div>
              )}

              {phase.stations.length === 0 && activities.length === 0 && (
                <p className="py-3 text-center text-xs text-muted-foreground pt-2">لا توجد محطات أو أنشطة في هذه المرحلة</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
