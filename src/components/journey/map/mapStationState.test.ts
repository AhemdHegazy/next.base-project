import { describe, expect, it } from 'vitest';
import type { JourneyStation, JourneyStep, StepSubmissionSummary } from '@/types/journey';
import {
  MAP_LEGEND_ITEMS,
  MAP_STATE_LABEL,
  buildStationAccessibleName,
  describeMapStation,
  findActionableStep,
  findMapCurrentStep,
  isJourneyMapEmpty,
  resolveMapStationState,
  resolvePreviewPlacement,
} from './mapStationState';

/**
 * The map's state rules, pinned.
 *
 * The one these exist for is the last describe block: a station whose work is
 * all handed in and waiting on the facilitator used to render with a padlock,
 * telling the student they hadn't done work they had in fact finished.
 */

type Status = StepSubmissionSummary['status'];

function step(
  id: number,
  opts: { status?: Status; locked?: boolean; points?: number; awarded?: number } = {},
): JourneyStep {
  return {
    id,
    title_ar: `نشاط ${id}`,
    title_en: `Step ${id}`,
    type: 'step',
    order: id,
    is_primary: false,
    approval_indicator: 'submission',
    grade_upper: opts.points ?? null,
    is_locked: opts.locked ?? false,
    submission: opts.status
      ? { id, status: opts.status, grade_awarded: opts.awarded ?? null }
      : null,
  };
}

function station(id: number, steps: JourneyStep[], over: Partial<JourneyStation> = {}): JourneyStation {
  return {
    id,
    title_ar: `محطة ${id}`,
    title_en: `Station ${id}`,
    order: id,
    is_locked: false,
    steps,
    ...over,
  };
}

describe('resolveMapStationState', () => {
  it('reads a station whose every activity is approved as completed', () => {
    const s = station(1, [step(1, { status: 'approved' }), step(2, { status: 'approved' })]);

    expect(resolveMapStationState(s)).toBe('completed');
  });

  it('reads a station with everything handed in and nothing approved as awaiting', () => {
    const s = station(1, [step(1, { status: 'submitted' }), step(2, { status: 'submitted' })]);

    expect(resolveMapStationState(s)).toBe('awaiting');
  });

  it('reads a part-approved, part-submitted station with nothing left to do as awaiting', () => {
    const s = station(1, [
      step(1, { status: 'approved' }),
      step(2, { status: 'submitted' }),
      // Locked behind the submitted step, exactly as StepLockResolver leaves it.
      step(3, { locked: true }),
    ]);

    expect(resolveMapStationState(s)).toBe('awaiting');
  });

  it('reads a station with one unlocked, unstarted activity as current', () => {
    const s = station(1, [step(1, { status: 'approved' }), step(2), step(3, { locked: true })]);

    expect(resolveMapStationState(s)).toBe('current');
  });

  it('counts an in-progress draft as work the student can still act on', () => {
    const s = station(1, [step(1, { status: 'in_progress' })]);

    expect(resolveMapStationState(s)).toBe('current');
  });

  it('reads a station the backend has locked shut as locked', () => {
    const s = station(1, [step(1, { locked: true }), step(2, { locked: true })], { is_locked: true });

    expect(resolveMapStationState(s)).toBe('locked');
  });

  it('reads a station with no activities as unavailable', () => {
    expect(resolveMapStationState(station(1, []))).toBe('unavailable');
  });

  it('prefers a reachable activity over the backend station flag', () => {
    // Approvals land out of order — AttendanceController and
    // CommunityController::bulkApprove both approve without consulting a lock —
    // so a station can be flagged locked while still holding open work.
    const s = station(1, [step(1, { locked: true }), step(2)], { is_locked: true });

    expect(resolveMapStationState(s)).toBe('current');
  });
});

describe('state precedence', () => {
  it('puts unavailable above every other state', () => {
    // No steps at all: nothing to be complete, awaiting, current or locked about.
    expect(resolveMapStationState(station(1, [], { is_locked: true }))).toBe('unavailable');
  });

  it('puts completed above awaiting, even with a submitted step present', () => {
    const s = station(1, [step(1, { status: 'approved' }), step(2, { status: 'approved' })]);

    expect(resolveMapStationState(s)).toBe('completed');
  });

  it('puts current above awaiting when work remains in the same station', () => {
    const s = station(1, [step(1, { status: 'submitted' }), step(2)]);

    expect(resolveMapStationState(s)).toBe('current');
  });

  it('puts awaiting above locked', () => {
    const s = station(1, [step(1, { status: 'submitted' }), step(2, { locked: true })]);

    expect(resolveMapStationState(s)).toBe('awaiting');
  });
});

describe('a submitted station is never locked', () => {
  it('holds for every shape a waiting station can take', () => {
    const shapes: JourneyStation[] = [
      station(1, [step(1, { status: 'submitted' })]),
      station(2, [step(1, { status: 'submitted' }), step(2, { locked: true })]),
      station(3, [step(1, { status: 'approved' }), step(2, { status: 'submitted' }), step(3, { locked: true })]),
      station(4, [step(1, { status: 'submitted' }), step(2, { status: 'submitted' })], { is_locked: true }),
    ];

    for (const s of shapes) {
      expect(resolveMapStationState(s), `station ${s.id}`).not.toBe('locked');
    }
  });

  it('does not show the lock icon or a lock explanation to a waiting student', () => {
    const p = describeMapStation(station(1, [step(1, { status: 'submitted' })]));

    expect(p.state).toBe('awaiting');
    expect(p.statusLabel).toBe('قيد مراجعة الميسّر');
    expect(p.detail).not.toContain('تُفتح');
    expect(p.clickable).toBe(false);
  });
});

describe('findActionableStep / findMapCurrentStep', () => {
  it('skips submitted steps — waiting is not acting', () => {
    const s = station(1, [step(1, { status: 'submitted' }), step(2)]);

    expect(findActionableStep(s)?.id).toBe(2);
  });

  it('skips locked and approved steps', () => {
    const s = station(1, [step(1, { status: 'approved' }), step(2, { locked: true })]);

    expect(findActionableStep(s)).toBeUndefined();
  });

  it('finds the journey-wide next step, scanning stations in order', () => {
    const stations = [
      station(1, [step(1, { status: 'approved' })]),
      station(2, [step(2, { status: 'approved' }), step(3)]),
      station(3, [step(4, { locked: true })]),
    ];

    expect(findMapCurrentStep(stations)).toEqual({ stationId: 2, stepId: 3 });
  });

  it('returns null when the whole journey is waiting on the facilitator', () => {
    const stations = [
      station(1, [step(1, { status: 'approved' })]),
      station(2, [step(2, { status: 'submitted' })]),
      station(3, [step(3, { locked: true })]),
    ];

    expect(findMapCurrentStep(stations)).toBeNull();
  });
});

describe('describeMapStation metrics', () => {
  it('counts approved and submitted activities separately', () => {
    const s = station(1, [
      step(1, { status: 'approved' }),
      step(2, { status: 'submitted' }),
      step(3, { locked: true }),
    ]);

    expect(describeMapStation(s)).toMatchObject({
      approvedSteps: 1,
      submittedSteps: 1,
      totalSteps: 3,
    });
  });

  it('reports points only from approved work', () => {
    const s = station(1, [
      step(1, { status: 'approved', points: 10, awarded: 8 }),
      // Submitted but ungraded: it counts toward the total, never toward earned.
      step(2, { status: 'submitted', points: 10, awarded: 9 }),
    ]);

    expect(describeMapStation(s)).toMatchObject({ earnedPoints: 8, totalPoints: 20 });
  });

  it('omits points entirely when the payload configures none', () => {
    const p = describeMapStation(station(1, [step(1), step(2)]));

    expect(p.earnedPoints).toBeUndefined();
    expect(p.totalPoints).toBeUndefined();
  });

  it('marks «أنت هنا» on the station holding the journey-wide current step', () => {
    const here = describeMapStation(station(1, [step(7)]), { currentStepId: 7 });
    const elsewhere = describeMapStation(station(2, [step(8)]), { currentStepId: 7 });

    expect(here.isHere).toBe(true);
    expect(elsewhere.isHere).toBe(false);
  });

  it('is not clickable when the page offers nowhere to go', () => {
    const s = station(1, [step(1)]);

    expect(describeMapStation(s, { canOpen: true }).clickable).toBe(true);
    expect(describeMapStation(s, { canOpen: false }).clickable).toBe(false);
  });

  it('never offers a click on a station with nothing to open', () => {
    for (const s of [
      station(1, []),
      station(2, [step(1, { status: 'approved' })]),
      station(3, [step(1, { status: 'submitted' })]),
      station(4, [step(1, { locked: true })]),
    ]) {
      expect(describeMapStation(s).clickable, `station ${s.id}`).toBe(false);
    }
  });

  it('explains an empty station without pretending it is locked', () => {
    const p = describeMapStation(station(1, []));

    expect(p).toMatchObject({ state: 'unavailable', unavailableReason: 'no-steps' });
    expect(p.detail).toBe('لا توجد أنشطة في هذه المحطة');
  });
});

describe('buildStationAccessibleName', () => {
  it('names the station, its state and its progress', () => {
    const s = station(1, [step(1, { status: 'approved' }), step(2), step(3, { locked: true })]);
    const name = buildStationAccessibleName('الفهم والاكتساب', describeMapStation(s, { currentStepId: 2 }));

    expect(name).toBe('الفهم والاكتساب، محطتك الحالية، أنت هنا، 1 من 3 نشاط معتمد، اضغط للمتابعة');
  });

  it('says «أنت هنا» only for the station the student is on', () => {
    const s = station(1, [step(1)]);

    expect(buildStationAccessibleName('محطة', describeMapStation(s))).not.toContain('أنت هنا');
  });

  it('announces work waiting on the facilitator', () => {
    const s = station(1, [step(1, { status: 'submitted' }), step(2, { status: 'submitted' })]);

    expect(buildStationAccessibleName('محطة', describeMapStation(s)))
      .toBe('محطة، قيد مراجعة الميسّر، 0 من 2 نشاط معتمد، 2 بانتظار المراجعة');
  });

  it('never leaves a station announced by colour alone', () => {
    for (const s of [
      station(1, []),
      station(2, [step(1, { status: 'approved' })]),
      station(3, [step(1, { status: 'submitted' })]),
      station(4, [step(1, { locked: true })]),
      station(5, [step(1)]),
    ]) {
      const name = buildStationAccessibleName('محطة', describeMapStation(s));
      expect(name, `station ${s.id}`).toContain(MAP_STATE_LABEL[resolveMapStationState(s)]);
    }
  });
});

describe('the legend', () => {
  it('explains every state a station can be in, plus the two other marks', () => {
    expect(MAP_LEGEND_ITEMS.map((i) => i.state)).toEqual([
      'completed',
      'current',
      'awaiting',
      'locked',
      'unavailable',
      'here',
      'ship',
    ]);
  });

  it('uses exactly the wording the stations use', () => {
    for (const item of MAP_LEGEND_ITEMS) {
      if (item.state === 'ship' || item.state === 'here') continue;
      expect(item.label).toBe(MAP_STATE_LABEL[item.state]);
    }
  });

  it('gives every entry a hint, so no mark is left to colour alone', () => {
    for (const item of MAP_LEGEND_ITEMS) {
      expect(item.hint.length, item.state).toBeGreaterThan(0);
    }
  });

  it('is frozen against accidental mutation', () => {
    expect(Object.isFrozen(MAP_LEGEND_ITEMS)).toBe(true);
  });
});

describe('isJourneyMapEmpty', () => {
  it('is true only when there is nothing to draw', () => {
    expect(isJourneyMapEmpty([])).toBe(true);
    expect(isJourneyMapEmpty([station(1, [])])).toBe(false);
  });
});

describe('resolvePreviewPlacement', () => {
  it('opens the card away from the edge it is closest to', () => {
    expect(resolvePreviewPlacement({ x: 50, y: 14 }).card).toBe('below');
    expect(resolvePreviewPlacement({ x: 50, y: 84 }).card).toBe('above');
  });

  it('drops «أنت هنا» below the pin when there is no room above it', () => {
    expect(resolvePreviewPlacement({ x: 9, y: 14 }).badge).toBe('below');
    expect(resolvePreviewPlacement({ x: 56, y: 70 }).badge).toBe('above');
  });

  it('pins the card to the near edge so it cannot leave the frame', () => {
    expect(resolvePreviewPlacement({ x: 9, y: 14 }).align).toBe('start');
    expect(resolvePreviewPlacement({ x: 50, y: 50 }).align).toBe('center');
    expect(resolvePreviewPlacement({ x: 92, y: 50 }).align).toBe('end');
  });

  it('keeps every shipped anchor inside the frame', () => {
    // The four live anchors, from mapAnchors.ts.
    for (const a of [
      { x: 9, y: 14 },
      { x: 67, y: 21 },
      { x: 28, y: 84 },
      { x: 56, y: 70 },
    ]) {
      const p = resolvePreviewPlacement(a);
      expect(['above', 'below']).toContain(p.card);
      expect(['start', 'center', 'end']).toContain(p.align);
    }
  });
});
