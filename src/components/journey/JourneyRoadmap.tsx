import { useMemo } from 'react';
import { Lock, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { JourneyPhase, JourneyStation, JourneyStep } from '@/types/journey';
import {
  findCurrentStep,
  isPhaseComplete,
  phaseProgress,
  stepVisualState,
  type StepVisualState,
} from '@/lib/journey-progress';

/**
 * Per-phase accent, echoing the gold → green → teal → blue run of the program's
 * printed infographic. Cycled by phase index so any number of phases stays legible.
 */
const PHASE_ACCENTS = [
  { ring: 'ring-amber-400/40', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', soft: 'bg-amber-50 dark:bg-amber-950/20', border: 'border-amber-300/60', line: 'bg-amber-400' },
  { ring: 'ring-emerald-400/40', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400', soft: 'bg-emerald-50 dark:bg-emerald-950/20', border: 'border-emerald-300/60', line: 'bg-emerald-400' },
  { ring: 'ring-teal-400/40', dot: 'bg-teal-500', text: 'text-teal-700 dark:text-teal-400', soft: 'bg-teal-50 dark:bg-teal-950/20', border: 'border-teal-300/60', line: 'bg-teal-400' },
  { ring: 'ring-sky-400/40', dot: 'bg-sky-500', text: 'text-sky-700 dark:text-sky-400', soft: 'bg-sky-50 dark:bg-sky-950/20', border: 'border-sky-300/60', line: 'bg-sky-400' },
] as const;

const accentFor = (index: number) => PHASE_ACCENTS[index % PHASE_ACCENTS.length];

export interface JourneyRoadmapProps {
  phases: JourneyPhase[];
  /** admin = structure (no locks/progress); student = progress. */
  mode: 'structure' | 'progress';
  onStepClick?: (step: JourneyStep, ctx: { phase: JourneyPhase; station?: JourneyStation }) => void;
}

function StepNodeIcon({ state }: { state: StepVisualState }) {
  switch (state) {
    case 'done':
      return <CheckCircle className="h-5 w-5 text-green-600" />;
    case 'current':
      return (
        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50 motion-reduce:hidden" />
          <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-primary ring-2 ring-primary/25" />
        </span>
      );
    case 'submitted':
      return <Clock className="h-5 w-5 text-amber-500" />;
    case 'locked':
      return <Lock className="h-4 w-4 text-muted-foreground" />;
    case 'available':
      return <AlertCircle className="h-5 w-5 text-blue-500" />;
    default:
      return <span className="block h-4 w-4 rounded-full border-2 border-muted-foreground/30" />;
  }
}

/** One step = a circular marker + its title beneath, laid along a connector track. */
function StepNode({
  step,
  state,
  accentIndex,
  index,
  onClick,
}: {
  step: JourneyStep;
  state: StepVisualState;
  accentIndex: number;
  index: number;
  onClick?: () => void;
}) {
  const accent = accentFor(accentIndex);
  const isDim = state === 'locked' || state === 'upcoming';

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${index * 40}ms` }}
      className={cn(
        // w-32 is load-bearing: StepTrack's connector offsets are derived from it.
        'group relative flex w-32 shrink-0 flex-col items-center gap-1.5 rounded-lg p-2 text-center',
        'admin-row-in transition-transform duration-200',
        'hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
        isDim && 'opacity-55',
      )}
      aria-label={step.title_ar}
    >
      <span
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded-full border-2 bg-card shadow-sm transition-shadow',
          'group-hover:shadow-md',
          state === 'done' ? 'border-green-400 bg-green-50 dark:bg-green-950/30' : accent.border,
          state === 'current' && 'border-primary ring-2 ring-primary/25',
        )}
      >
        <StepNodeIcon state={state} />
      </span>

      <span className="line-clamp-2 text-[11px] font-medium leading-tight text-foreground/90">
        {step.title_ar}
      </span>

      {step.grade_upper != null && (
        <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">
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
 * Change StepNode's w-32 and these must be re-derived together, or the track will
 * detach from the circles.
 * Edge-to-edge rather than centre-to-centre (100px): the latter would cross the
 * previous circle and, since later siblings paint over earlier ones, draw on top
 * of it — which would then need z-index juggling.
 */
function StepTrack({
  steps,
  phase,
  station,
  accentIndex,
  mode,
  currentStepId,
  onStepClick,
}: {
  steps: JourneyStep[];
  phase: JourneyPhase;
  station?: JourneyStation;
  accentIndex: number;
  mode: 'structure' | 'progress';
  currentStepId?: number;
  onStepClick?: JourneyRoadmapProps['onStepClick'];
}) {
  if (steps.length === 0) return null;

  const accent = accentFor(accentIndex);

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
    // py-2 is load-bearing: overflow-x:auto makes overflow-y compute to auto, which
    // would otherwise clip the focus ring (ring-2 + ring-offset-1), the hover lift,
    // and admin-row-in's transient translateY.
    <div className="flex flex-nowrap items-stretch justify-start gap-1 overflow-x-auto py-2">
      {steps.map((step, i) => (
        // The segment hangs off this wrapper, not the button: the button carries a
        // hover lift and dims to opacity-55 when locked, and the track must not
        // ride either — the node should lift off a static line.
        <div key={step.id} className="relative flex shrink-0">
          {i > 0 && (
            <span
              aria-hidden
              className={cn(
                // top-7 = p-2 (8) + half the circle (20) = the circle's centre; the
                // rule is 2px tall, so -translate-y-1/2 sits it ON 28, not 28–30.
                // -start-8 is a logical inset, so it flips under dir="rtl" with no
                // second code path.
                'pointer-events-none absolute top-7 -start-12 h-0.5 w-[92px] -translate-y-1/2 rounded-full',
                // Each completed step lights the edge leaving it, so the fill stops
                // at the current node. Kept local rather than a prefix scan: on
                // out-of-order data it still tells the truth about finished work.
                states[i - 1] === 'done' ? accent.line : 'bg-border',
              )}
            />
          )}
          <StepNode
            step={step}
            state={states[i]}
            accentIndex={accentIndex}
            index={i}
            onClick={onStepClick ? () => onStepClick(step, { phase, station }) : undefined}
          />
        </div>
      ))}
    </div>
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
    <div dir="rtl" className="relative space-y-2">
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
                  'absolute right-[22px] top-12 bottom-0 w-0.5',
                  complete ? accent.line : 'bg-border',
                )}
                aria-hidden
              />
            )}

            <header className="relative flex items-center gap-3">
              {/* The milestone node. */}
              <span
                className={cn(
                  'relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 bg-card font-bold shadow-sm',
                  accent.border,
                  isCurrentPhase && 'ring-4',
                  isCurrentPhase && accent.ring,
                )}
              >
                {complete
                  ? <CheckCircle className="h-5 w-5 text-green-600" />
                  : <span className={cn('text-sm', accent.text)} dir="ltr">{phase.order}</span>}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={cn('truncate text-base font-bold', accent.text)}>{phase.title_ar}</h3>
                  {phase.duration_hours != null && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {/* Number() drops the decimal cast's trailing .0 — the API sends '35.0'. */}
                      <span dir="ltr">{Number(phase.duration_hours)}</span> ساعة
                    </span>
                  )}
                  {phase.is_external && (
                    <span className="rounded-full border border-dashed border-muted-foreground/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      خارجي
                    </span>
                  )}
                  {mode === 'progress' && (
                    <span className="text-[11px] font-medium text-muted-foreground">
                      <span dir="ltr">{progress.approved} / {progress.total}</span> خطوة
                    </span>
                  )}
                </div>
              </div>
            </header>

            <div
              className={cn(
                'mr-[22px] mt-2 space-y-3 rounded-xl border p-3 pr-6',
                accent.soft,
                phase.is_external && 'border-dashed',
              )}
            >
              {phase.stations.map((station, si) => {
                // Students only ever see one non-external phase, so cycling the
                // palette by phase would paint their whole journey a single colour.
                // Cycle by station for them; the admin, who sees every phase, keeps
                // the gold → green → teal → blue run across the phases themselves.
                const stationAccentIndex = mode === 'progress' ? si : pi;
                const stationAccent = accentFor(stationAccentIndex);

                return (
                  <div key={station.id} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className={cn('h-1.5 w-1.5 rounded-full', stationAccent.dot)} aria-hidden />
                      <h4 className="text-xs font-semibold text-foreground/80">{station.title_ar}</h4>
                      {station.duration_hours != null && (
                        <span className="text-[10px] text-muted-foreground">
                          <span dir="ltr">{Number(station.duration_hours)}</span> ساعة
                        </span>
                      )}
                    </div>
                    <StepTrack
                      steps={station.steps}
                      phase={phase}
                      station={station}
                      accentIndex={stationAccentIndex}
                      mode={mode}
                      currentStepId={current?.stepId}
                      onStepClick={onStepClick}
                    />
                  </div>
                );
              })}

              {activities.length > 0 && (
                <div className="space-y-1.5">
                  {phase.stations.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className={cn('h-1.5 w-1.5 rounded-full', accent.dot)} aria-hidden />
                      <h4 className="text-xs font-semibold text-foreground/80">أنشطة المرحلة</h4>
                    </div>
                  )}
                  <StepTrack
                    steps={activities}
                    phase={phase}
                    accentIndex={pi}
                    mode={mode}
                    currentStepId={current?.stepId}
                    onStepClick={onStepClick}
                  />
                </div>
              )}

              {phase.stations.length === 0 && activities.length === 0 && (
                <p className="py-3 text-center text-xs text-muted-foreground">لا توجد محطات أو أنشطة في هذه المرحلة</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
