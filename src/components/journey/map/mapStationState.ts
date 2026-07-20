/**
 * What a station on the world map is *doing*, derived from the journey payload
 * and nothing else.
 *
 * The payload the student endpoint actually sends (see
 * `Api\Student\JourneyController::index`) is the whole input:
 *
 *   station : id, title_ar, title_en, order, duration_hours, is_locked, steps[]
 *   step    : id, title_ar, order, is_primary, grade_upper, grade_lower,
 *             is_locked, submission { status, grade_awarded, … } | null
 *   status  : 'not_started' | 'in_progress' | 'submitted' | 'approved'
 *
 * There is no per-station status field, no "awaiting review" flag and no
 * unlock-requirement text. Everything below is computed from the four facts
 * above; nothing here invents a field, and nothing here re-implements the
 * backend's unlock rule — it only reads the `is_locked` the backend already
 * resolved.
 *
 * WHY THIS MODULE EXISTS. The backend unlocks a step exactly when its immediate
 * predecessor is approved, so a **submitted** step is itself unlocked while
 * everything after it stays locked. The map used to sort stations into
 * done / current / locked only, which meant a station whose work was all handed
 * in and waiting on the facilitator rendered with a padlock — telling the
 * student they had not done work they had in fact finished. `awaiting` is that
 * missing state.
 */

import type { JourneyStation, JourneyStep } from '@/types/journey';
import { isStationComplete } from '@/lib/journey-progress';

export type JourneyMapStationState =
  | 'completed'
  | 'current'
  | 'awaiting'
  | 'locked'
  | 'unavailable';

/** Why a station cannot be represented. Only reasons the payload can prove. */
export type JourneyMapUnavailableReason = 'no-steps';

export interface JourneyMapStationPresentation {
  state: JourneyMapStationState;
  clickable: boolean;
  statusLabel: string;
  approvedSteps: number;
  submittedSteps: number;
  totalSteps: number;
  /** Omitted unless the payload carries real grades — never a fabricated zero. */
  earnedPoints?: number;
  totalPoints?: number;
  /**
   * The one station holding the journey's next actionable step: where «أنت هنا»
   * is drawn and where the ship moors. At most one station is ever `here`.
   */
  isHere: boolean;
  /** The step opening this station would land on, when it has one. */
  actionableStepId?: number;
  /** One short Arabic line, derived from payload data only. */
  detail?: string;
  unavailableReason?: JourneyMapUnavailableReason;
}

/** The student-facing name of each state. Also the legend's wording. */
export const MAP_STATE_LABEL: Record<JourneyMapStationState, string> = {
  completed: 'مكتملة',
  current: 'محطتك الحالية',
  awaiting: 'قيد مراجعة الميسّر',
  locked: 'مقفلة',
  unavailable: 'غير متاحة',
};

export function isMapStepApproved(step: JourneyStep): boolean {
  return step.submission?.status === 'approved';
}

export function isMapStepSubmitted(step: JourneyStep): boolean {
  return step.submission?.status === 'submitted';
}

/**
 * A step the student can actually work on right now: the backend has unlocked
 * it, and it is neither handed in nor approved.
 *
 * Deliberately stricter than `findCurrentStep()` in @/lib/journey-progress,
 * which counts a submitted step as current because the list view wants
 * somewhere to scroll to. The map needs the distinction: a submitted step is
 * not something the student can act on, it is something they are waiting for.
 */
export function findActionableStep(station: JourneyStation): JourneyStep | undefined {
  return station.steps.find(
    (step) => !step.is_locked && !isMapStepApproved(step) && !isMapStepSubmitted(step),
  );
}

/** The journey's next actionable step, scanning stations in the given order. */
export function findMapCurrentStep(
  stations: readonly JourneyStation[],
): { stationId: number; stepId: number } | null {
  for (const station of stations) {
    const step = findActionableStep(station);
    if (step) return { stationId: station.id, stepId: step.id };
  }

  return null;
}

/**
 * One station's state.
 *
 * PRECEDENCE — first match wins, and each rule is exclusive of the ones above:
 *
 *   1. `unavailable`  the station carries no steps, so there is nothing to show
 *   2. `completed`    it has steps and every one of them is approved
 *   3. `awaiting`     not completed, at least one step submitted, and no step
 *                     left that the student could act on — the ball is with the
 *                     facilitator
 *   4. `current`      it holds a step that is unlocked, unsubmitted and
 *                     unapproved: work the student can do now
 *   5. `locked`       everything else — steps exist but none is reachable
 *
 * `station.is_locked` (the backend's own flag, true when the station's first
 * step is locked) is honoured through rule 5 rather than short-circuiting rule
 * 4: if the backend has unlocked some step inside the station, that step is
 * real and the student should be able to reach it. Approvals can land out of
 * order — AttendanceController and CommunityController::bulkApprove both
 * approve without consulting a lock — so a station can be flagged locked and
 * still hold reachable work.
 */
export function resolveMapStationState(station: JourneyStation): JourneyMapStationState {
  if (station.steps.length === 0) return 'unavailable';
  if (isStationComplete(station)) return 'completed';

  const actionable = findActionableStep(station);
  const submitted = station.steps.filter(isMapStepSubmitted).length;

  if (!actionable && submitted > 0) return 'awaiting';
  if (actionable) return 'current';

  return 'locked';
}

/**
 * Everything the map needs to draw and announce one station.
 *
 * `currentStepId` is the journey-wide actionable step from `findMapCurrentStep`;
 * it decides which station wears «أنت هنا», not which states get resolved.
 */
export function describeMapStation(
  station: JourneyStation,
  { currentStepId, canOpen = true }: { currentStepId?: number; canOpen?: boolean } = {},
): JourneyMapStationPresentation {
  const state = resolveMapStationState(station);
  const actionable = findActionableStep(station);

  const totalSteps = station.steps.length;
  const approvedSteps = station.steps.filter(isMapStepApproved).length;
  const submittedSteps = station.steps.filter(isMapStepSubmitted).length;

  // grade_upper is nullable per step, so a station can legitimately have no
  // points configured. Report points only when the payload actually has them —
  // a "0 / 0 نقطة" line would be noise dressed as information.
  const totalPoints = station.steps.reduce((sum, s) => sum + (s.grade_upper ?? 0), 0);
  const earnedPoints = station.steps.reduce(
    (sum, s) => sum + (isMapStepApproved(s) ? (s.submission?.grade_awarded ?? 0) : 0),
    0,
  );

  const isHere = currentStepId != null && station.steps.some((s) => s.id === currentStepId);

  return {
    state,
    clickable: state === 'current' && canOpen,
    statusLabel: MAP_STATE_LABEL[state],
    approvedSteps,
    submittedSteps,
    totalSteps,
    ...(totalPoints > 0 ? { earnedPoints, totalPoints } : {}),
    isHere,
    ...(actionable ? { actionableStepId: actionable.id } : {}),
    ...(describeDetail(state, submittedSteps) ?? {}),
    ...(state === 'unavailable' ? { unavailableReason: 'no-steps' as const } : {}),
  };
}

/**
 * The one explanatory line under the status.
 *
 * The locked line restates the unlock rule the backend already enforces and the
 * list view already shows; nothing here describes a requirement the API has not
 * expressed.
 */
function describeDetail(
  state: JourneyMapStationState,
  submittedSteps: number,
): { detail: string } | null {
  switch (state) {
    case 'awaiting':
      return { detail: `${submittedSteps} نشاط بانتظار اعتماد الميسّر` };
    case 'locked':
      return { detail: 'تُفتح بعد اعتماد النشاط الذي قبلها' };
    case 'unavailable':
      return { detail: 'لا توجد أنشطة في هذه المحطة' };
    default:
      return null;
  }
}

/**
 * What a screen reader hears instead of seeing the pin, its colour and its icon.
 *
 * e.g. «الفهم والاكتساب، محطتك الحالية، أنت هنا، ٢ من ٤ أنشطة معتمدة».
 */
export function buildStationAccessibleName(
  title: string,
  presentation: JourneyMapStationPresentation,
): string {
  const parts = [title, presentation.statusLabel];

  if (presentation.isHere) parts.push('أنت هنا');

  if (presentation.totalSteps > 0) {
    parts.push(`${presentation.approvedSteps} من ${presentation.totalSteps} نشاط معتمد`);
  }

  if (presentation.submittedSteps > 0) {
    parts.push(`${presentation.submittedSteps} بانتظار المراجعة`);
  }

  if (presentation.clickable) parts.push('اضغط للمتابعة');

  return parts.join('، ');
}

/** True when there is nothing to draw a map from. */
export function isJourneyMapEmpty(stations: readonly JourneyStation[]): boolean {
  return stations.length === 0;
}

export interface MapLegendItem {
  state: JourneyMapStationState | 'ship' | 'here';
  label: string;
  /** What the mark means, for the legend's second line and its accessible name. */
  hint: string;
}

/**
 * The legend, in the order the journey walks: what you have done, where you
 * are, what is waiting, what is closed, what is not there — then the two marks
 * that are not station states.
 */
export const MAP_LEGEND_ITEMS: readonly MapLegendItem[] = Object.freeze([
  { state: 'completed', label: MAP_STATE_LABEL.completed, hint: 'كل أنشطتها معتمدة' },
  { state: 'current', label: MAP_STATE_LABEL.current, hint: 'فيها نشاط يمكنك العمل عليه الآن' },
  { state: 'awaiting', label: MAP_STATE_LABEL.awaiting, hint: 'سلّمت أنشطتها وتنتظر الاعتماد' },
  { state: 'locked', label: MAP_STATE_LABEL.locked, hint: 'تُفتح بعد اعتماد ما قبلها' },
  { state: 'unavailable', label: MAP_STATE_LABEL.unavailable, hint: 'لا توجد أنشطة فيها' },
  { state: 'here', label: 'أنت هنا', hint: 'العلامة بجوار محطتك الحالية' },
  { state: 'ship', label: 'السفينة', hint: 'ترسو عند محطتك الحالية' },
] satisfies MapLegendItem[]);

export interface MapPreviewPlacement {
  /** Which side of the pin the preview card opens on. */
  card: 'above' | 'below';
  /** Which side of the pin the «أنت هنا» badge sits on. */
  badge: 'above' | 'below';
  /** How the card is pinned horizontally so it cannot leave the frame. */
  align: 'start' | 'center' | 'end';
}

/**
 * Where a station's preview card and «أنت هنا» badge go, from the anchor's
 * position alone — so both stay inside the map and never sit on top of each
 * other.
 *
 * Pure and coordinate-driven rather than measured at runtime: the frame is a
 * fixed 16:9 and the anchors are fixed percentages, so the answer is knowable
 * without touching the DOM, and testable without a browser.
 */
export function resolvePreviewPlacement(anchor: { x: number; y: number }): MapPreviewPlacement {
  // Near the top there is no room above the pin; near the bottom, none below.
  const badge: MapPreviewPlacement['badge'] = anchor.y < 20 ? 'below' : 'above';
  const card: MapPreviewPlacement['card'] = anchor.y > 62 ? 'above' : 'below';

  const align: MapPreviewPlacement['align'] =
    anchor.x < 22 ? 'start' : anchor.x > 78 ? 'end' : 'center';

  return { card, badge, align };
}
