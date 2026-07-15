import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { ThresholdTarget } from '@/lib/journey-thresholds';

/**
 * Stores the highest point total we've ever shown this student, per journey.
 *
 * Keyed by user as well as journey because this runs on shared school machines —
 * without it, the next student at the same browser inherits the previous one's mark.
 */
const celebratedKey = (journeyId: number, userId: string) =>
  `journey_celebrated_points_${journeyId}_${userId}`;

export interface ThresholdCelebration {
  tier: ThresholdTarget;
  threshold: number;
}

/**
 * Fires a celebration when the student's points cross a threshold.
 *
 * A step only counts once a facilitator approves it, so a crossing isn't observable
 * where the student submits — it surfaces as a jump in the journey payload the next
 * time this page mounts. That's what this compares against.
 *
 * A high-water mark rather than a "seen" flag, because points can go DOWN: a
 * facilitator can un-approve a step. Storing the last-seen value would let
 * 40 → 75 → 30 → 75 celebrate the same threshold twice; the max never regresses.
 */
export function useThresholdCelebration(
  journeyId: number | undefined,
  earned: number | undefined,
  passport?: number | null,
  badge?: number | null,
): { celebration: ThresholdCelebration | null; dismiss: () => void } {
  const { user } = useAuth();
  const userId = user?.id;
  const [celebration, setCelebration] = useState<ThresholdCelebration | null>(null);

  useEffect(() => {
    if (journeyId == null || earned == null || !userId) return;

    const key = celebratedKey(journeyId, userId);
    const raw = localStorage.getItem(key);
    const isFirst = raw === null;

    let prev = isFirst ? earned : Number(raw);
    if (Number.isNaN(prev)) prev = earned;

    // Write before deciding. StrictMode runs this effect twice in dev: the second
    // pass then reads the updated mark and correctly declines to re-fire.
    localStorage.setItem(key, String(Math.max(prev, earned)));

    // First sighting of this student on this browser is a snapshot, not an event. A
    // student who already qualified would otherwise be congratulated for old work on
    // every new lab machine, until they learned to dismiss it on sight.
    if (isFirst) return;

    const crossed = (t?: number | null) => t != null && prev < t && earned >= t;

    // Badge wins outright when a single jump clears both: that's one event server-side
    // (one passport record with has_badge), and the badge modal names both artifacts.
    if (crossed(badge)) setCelebration({ tier: 'badge', threshold: badge! });
    else if (crossed(passport)) setCelebration({ tier: 'passport', threshold: passport! });
  }, [journeyId, earned, passport, badge, userId]);

  return { celebration, dismiss: () => setCelebration(null) };
}
