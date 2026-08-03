import { describe, expect, it } from 'vitest';
import { findNextStepAfter, stepNeighbors, stepPath } from './journey-progress';
import type { JourneyPhase, JourneyStep } from '@/types/journey';

function step(id: number, patch: Partial<JourneyStep> = {}): JourneyStep {
  return {
    id,
    title_ar: `نشاط ${id}`,
    title_en: `Step ${id}`,
    type: 'attendance',
    order: id,
    is_primary: false,
    approval_indicator: 'facilitator_dropdown',
    is_locked: false,
    submission: { id, status: 'not_started' },
    ...patch,
  };
}

function phase(steps: JourneyStep[], activities: JourneyStep[] = []): JourneyPhase[] {
  return [{
    id: 1,
    title_ar: 'مرحلة',
    title_en: 'Phase',
    order: 1,
    is_external: false,
    is_locked: false,
    stations: [{
      id: 2,
      title_ar: 'محطة',
      title_en: 'Station',
      order: 1,
      is_locked: false,
      steps,
    }],
    activities,
  }];
}

describe('findNextStepAfter', () => {
  it('returns the first unlocked non-approved step after the current step', () => {
    expect(findNextStepAfter(phase([
      step(26, { submission: { id: 26, status: 'approved' } }),
      step(27),
    ]), 26)).toEqual({ stepId: 27, phaseId: 1, stationId: 2, title_ar: 'نشاط 27' });
  });

  it('skips approved and locked steps', () => {
    expect(findNextStepAfter(phase([
      step(26, { submission: { id: 26, status: 'approved' } }),
      step(27, { submission: { id: 27, status: 'approved' } }),
      step(28, { is_locked: true }),
      step(29),
    ]), 26)?.stepId).toBe(29);
  });

  it('continues into phase-direct activities', () => {
    const nextStep = findNextStepAfter(phase([
      step(26, { submission: { id: 26, status: 'approved' } }),
    ], [step(40)]), 26);

    expect(nextStep).toMatchObject({ stepId: 40, phaseId: 1 });
    expect(nextStep).not.toHaveProperty('stationId');
  });

  it('returns null when there is no next action', () => {
    expect(findNextStepAfter(phase([
      step(26, { submission: { id: 26, status: 'approved' } }),
      step(27, { submission: { id: 27, status: 'approved' } }),
    ]), 26)).toBeNull();
  });

  it('builds station-aware next paths', () => {
    expect(stepPath(27, 2)).toBe('/journey/stations/2/steps/27');
  });
});

describe('stepNeighbors', () => {
  it('walks strict journey order, not journey progress', () => {
    // 26 and 27 are both approved: the activity after 26 is 27 itself, even
    // though findNextStepAfter would skip ahead to the first unfinished one.
    const phases = phase([
      step(26, { submission: { id: 26, status: 'approved' } }),
      step(27, { submission: { id: 27, status: 'approved' } }),
      step(28),
    ]);

    expect(stepNeighbors(phases, 26).next).toMatchObject({ stepId: 27 });
    expect(stepNeighbors(phases, 27)).toMatchObject({
      prev: { stepId: 26 },
      next: { stepId: 28 },
    });
  });

  it('returns a locked neighbour, flagged rather than hidden', () => {
    const phases = phase([step(26), step(27, { is_locked: true })]);

    expect(stepNeighbors(phases, 26).next).toMatchObject({ stepId: 27, is_locked: true });
  });

  it('has no previous at the first activity and no next at the last', () => {
    const phases = phase([step(26), step(27)]);

    expect(stepNeighbors(phases, 26).prev).toBeNull();
    expect(stepNeighbors(phases, 27).next).toBeNull();
  });

  it('crosses from station steps into phase-direct activities', () => {
    const phases = phase([step(26)], [step(40)]);
    const next = stepNeighbors(phases, 26).next;

    expect(next).toMatchObject({ stepId: 40, phaseId: 1 });
    expect(next).not.toHaveProperty('stationId');
  });

  it('returns nothing for a step that is not in the journey', () => {
    expect(stepNeighbors(phase([step(26)]), 999)).toEqual({ prev: null, next: null });
  });
});
