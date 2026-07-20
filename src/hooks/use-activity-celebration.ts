import { useEffect } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { fireRealistic } from '@/lib/confetti';
import type { JourneyData, JourneyStep } from '@/types/journey';

/**
 * The small celebration tier — a nice burst when a facilitator freshly approves an
 * activity. Kept deliberately separate from the passport/badge tiers:
 *
 * - Its gate is localStorage (a per-user "already celebrated" step-id set), because
 *   approvals are frequent, low-stakes, and per-device is fine — only the
 *   passport/badge gate needs the DB (`celebration_level`, C1).
 * - It excludes the artifact/auto step types below so it never double-celebrates a
 *   single moment: `passport`/`badge` belong to the big/huge tier, and the
 *   assessment steps are celebrated on submit (AssessmentTakePage), not on approval.
 */
const NON_ACTIVITY_TYPES = new Set<string>([
  'passport',
  'badge',
  'assessment_pre',
  'assessment_post',
  'progress_report',
  'nominations_view',
  'final_report',
]);

const seenKey = (journeyId: number, userId: string) =>
  `journey_celebrated_steps_${journeyId}_${userId}`;

/** All genuine-activity step ids currently approved, across phases/stations/activities. */
function collectApprovedIds(data: JourneyData): number[] {
  const ids: number[] = [];
  for (const phase of data.phases) {
    const steps: JourneyStep[] = [
      ...phase.stations.flatMap((s) => s.steps),
      ...(phase.activities ?? []),
    ];
    for (const step of steps) {
      if (NON_ACTIVITY_TYPES.has(step.type)) continue;
      if (step.submission?.status === 'approved') ids.push(step.id);
    }
  }
  return ids;
}

/**
 * Fires a small burst + toast when the journey payload reveals newly-approved
 * activities since the last time this student saw it on this browser.
 *
 * A "seen ids" set rather than a count, because approvals can be revoked and
 * re-granted; a set only ever celebrates an id the first time it appears approved.
 * The first ever sighting on a browser is snapshotted silently — otherwise a
 * student with existing approvals would be congratulated for old work on every new
 * lab machine.
 */
export function useActivityCelebration(
  data: JourneyData | null | undefined,
  journeyId: number | undefined,
): void {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!data || journeyId == null || !userId) return;

    const key = seenKey(journeyId, userId);
    const raw = localStorage.getItem(key);
    const isFirst = raw === null;

    let stored: Set<string>;
    try {
      stored = new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      stored = new Set();
    }

    const approved = collectApprovedIds(data).map(String);

    // Write before deciding. StrictMode runs this effect twice in dev: the second
    // pass then reads the updated set and correctly declines to re-fire.
    localStorage.setItem(key, JSON.stringify(approved));

    // First sighting is a snapshot, not an event.
    if (isFirst) return;

    const fresh = approved.filter((id) => !stored.has(id));
    if (fresh.length === 0) return;

    void fireRealistic();
    toast.success(
      fresh.length === 1
        ? '👏 تم اعتماد نشاطك! أحسنت'
        : `👏 اعتُمدت ${fresh.length} أنشطة! أحسنت`,
    );
  }, [data, journeyId, userId]);
}
