import type { JourneyPhase, JourneyStation, JourneyStep } from '@/types/journey';

/**
 * Shared journey progress logic.
 *
 * Extracted out of StudentJourneyPage so the list view and the roadmap/map views
 * cannot drift on what counts as "done" or which step is "current" — the two
 * would otherwise disagree in front of the student.
 */

export type CurrentStepRef = {
  stepId: number;
  phaseId: number;
  stationId?: number;
};

export type NextStepRef = CurrentStepRef & {
  title_ar: string;
};

/** A step counts as finished only once the facilitator has approved it. */
export function isActivityFinished(step: JourneyStep): boolean {
  return step.submission?.status === 'approved';
}

export function isStationComplete(station: JourneyStation): boolean {
  if (station.steps.length === 0) return false;
  return station.steps.every(isActivityFinished);
}

export function isPhaseComplete(phase: JourneyPhase): boolean {
  const activities = phase.activities ?? [];
  const stationSteps = phase.stations.flatMap((s) => s.steps);
  const allSteps = [...stationSteps, ...activities];
  if (allSteps.length === 0) return false;
  return allSteps.every(isActivityFinished);
}

/** The first non-locked, non-approved step, scanning phases in order. */
export function findCurrentStep(phases: JourneyPhase[]): CurrentStepRef | null {
  for (const phase of phases.filter((p) => !p.is_external)) {
    for (const station of phase.stations) {
      for (const step of station.steps) {
        if (!step.is_locked && step.submission?.status !== 'approved') {
          return { stepId: step.id, phaseId: phase.id, stationId: station.id };
        }
      }
    }
    for (const step of phase.activities ?? []) {
      if (!step.is_locked && step.submission?.status !== 'approved') {
        return { stepId: step.id, phaseId: phase.id };
      }
    }
  }
  return null;
}

/** The first unlocked, not-approved step after the current step in journey order. */
export function findNextStepAfter(phases: JourneyPhase[], currentStepId: number): NextStepRef | null {
  let seenCurrent = false;

  for (const phase of phases.filter((p) => !p.is_external)) {
    for (const station of phase.stations) {
      for (const step of station.steps) {
        if (step.id === currentStepId) {
          seenCurrent = true;
          continue;
        }
        if (seenCurrent && !step.is_locked && step.submission?.status !== 'approved') {
          return { stepId: step.id, phaseId: phase.id, stationId: station.id, title_ar: step.title_ar };
        }
      }
    }
    for (const step of phase.activities ?? []) {
      if (step.id === currentStepId) {
        seenCurrent = true;
        continue;
      }
      if (seenCurrent && !step.is_locked && step.submission?.status !== 'approved') {
        return { stepId: step.id, phaseId: phase.id, title_ar: step.title_ar };
      }
    }
  }

  return null;
}

/** Every step of a phase, station-nested and phase-direct alike. */
export function phaseSteps(phase: JourneyPhase): JourneyStep[] {
  return [...phase.stations.flatMap((s) => s.steps), ...(phase.activities ?? [])];
}

export type NeighborStepRef = NextStepRef & { is_locked: boolean };

/** Every step of the journey, flattened in the order the student walks them. */
export function orderedSteps(phases: JourneyPhase[]): NeighborStepRef[] {
  const out: NeighborStepRef[] = [];

  for (const phase of phases.filter((p) => !p.is_external)) {
    for (const station of phase.stations) {
      for (const step of station.steps) {
        out.push({
          stepId: step.id,
          phaseId: phase.id,
          stationId: station.id,
          title_ar: step.title_ar,
          is_locked: !!step.is_locked,
        });
      }
    }
    for (const step of phase.activities ?? []) {
      out.push({
        stepId: step.id,
        phaseId: phase.id,
        title_ar: step.title_ar,
        is_locked: !!step.is_locked,
      });
    }
  }

  return out;
}

/**
 * The activities either side of `stepId` in journey order.
 *
 * Strictly positional, unlike findNextStepAfter: from an approved activity the
 * next one is the activity that literally follows it on the sheet, not the
 * journey's current step. A locked neighbour is still returned — the sequence
 * reads better when the student can see what comes next — flagged so the caller
 * can present it without linking to it.
 */
export function stepNeighbors(
  phases: JourneyPhase[],
  stepId: number,
): { prev: NeighborStepRef | null; next: NeighborStepRef | null } {
  const all = orderedSteps(phases);
  const at = all.findIndex((s) => s.stepId === stepId);

  if (at === -1) return { prev: null, next: null };

  return {
    prev: all[at - 1] ?? null,
    next: all[at + 1] ?? null,
  };
}

export type StepVisualState = 'done' | 'current' | 'available' | 'submitted' | 'locked' | 'upcoming';

/**
 * How one step should read on a map/roadmap node.
 *
 * Order matters: 'done' outranks 'current' (an approved step is never the current
 * one anyway), and 'current' outranks 'locked' so the pulsing marker always wins.
 */
export function stepVisualState(step: JourneyStep, isCurrent: boolean): StepVisualState {
  if (step.submission?.status === 'approved') return 'done';
  if (isCurrent) return 'current';
  if (step.is_locked) return 'locked';
  if (step.submission?.status === 'submitted') return 'submitted';
  return 'available';
}

/** Progress of a single phase, used by the map hotspots and the roadmap headers. */
export function phaseProgress(phase: JourneyPhase): { approved: number; total: number; percent: number } {
  const steps = phaseSteps(phase);
  const total = steps.length;
  const approved = steps.filter(isActivityFinished).length;

  return {
    approved,
    total,
    percent: total === 0 ? 0 : Math.round((approved / total) * 100),
  };
}

/**
 * The route for a step. Station-nested steps carry their station in the URL —
 * dropping it lands the student on a page that cannot resolve its own context.
 */
export function stepPath(stepId: number, stationId?: number | null): string {
  return stationId != null
    ? `/journey/stations/${stationId}/steps/${stepId}`
    : `/journey/steps/${stepId}`;
}
