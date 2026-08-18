/**
 * The two point targets of the journey: جواز المعرفة and شارة المؤثر.
 *
 * These are ABSOLUTE POINTS, not percentages — the backend compares them against
 * the sum of `grade_awarded` over approved phase-2 steps (see the
 * CheckPassportEligibility job). A null threshold means the admin disabled that
 * artifact's issuance, and nothing should be drawn or said about it.
 *
 * Kept apart from journey-progress.ts, which walks *steps* to answer what's done;
 * this reasons about *points*.
 */

export type ThresholdTarget = 'passport' | 'badge';

export interface NextThreshold {
  target: ThresholdTarget;
  /** The threshold's point value. */
  value: number;
  /** Points still needed to reach it. Always >= 1. */
  remaining: number;
}

/**
 * The nearest target the student hasn't reached yet, or null once they're past
 * every configured one.
 *
 * Sorts rather than assuming passport <= badge: the backend's `gte` rule doesn't
 * fire when passport_threshold is null, and seeder/tinker writes skip validation
 * entirely, so the order can't be taken on trust.
 */
export function nextThreshold(
  earned: number,
  passport?: number | null,
  badge?: number | null,
): NextThreshold | null {
  const candidates: { target: ThresholdTarget; value: number }[] = [
    { target: 'passport', value: passport ?? NaN },
    { target: 'badge', value: badge ?? NaN },
  ];

  return candidates
    .filter((c) => Number.isFinite(c.value) && c.value > earned)
    .sort((a, b) => a.value - b.value)
    .map((c) => ({ ...c, remaining: c.value - earned }))[0] ?? null;
}

/**
 * Arabic counted-noun agreement. "3 نقطة" is wrong, and this is a school app for
 * Arabic speakers, so prose is held to the real rule.
 */
function pointsLabel(n: number): string {
  if (n === 1) return 'نقطة واحدة';
  if (n === 2) return 'نقطتان';
  if (n <= 10) return `${n} نقاط`; // 3–10 جمع تكسير
  return `${n} نقطة`; // 11+ تمييز مفرد
}

/**
 * The line shown beside the journey title: how close the student is to the next
 * target, or what they've already earned. Null when there's nothing to say —
 * both thresholds disabled, or a journey worth no points.
 *
 * Digits stay Western to match the `45 / 100 نقطة` readout in the same card.
 */
export function motivationalMessage(
  earned: number,
  total: number,
  passport?: number | null,
  badge?: number | null,
): string | null {
  if (total <= 0) return null;

  const hasPassport = passport != null;
  const hasBadge = badge != null;
  if (!hasPassport && !hasBadge) return null;

  const next = nextThreshold(earned, passport, badge);
  if (next) {
    const name = next.target === 'passport' ? 'جواز المعرفة' : 'شارة المؤثر';
    const icon = next.target === 'passport' ? '🔥' : '🏅';
    return `${icon} باقي ${pointsLabel(next.remaining)} على ${name}!`;
  }

  // Everything configured has been reached. Name only what actually exists — a
  // fixed string would credit the student with an artifact the admin disabled.
  if (hasPassport && hasBadge) return '🏆 حصلت على جواز المعرفة وشارة المؤثر!';
  if (hasPassport) return '🏅 حصلت على جواز المعرفة!';
  return '🏆 حصلت على شارة المؤثر!';
}
