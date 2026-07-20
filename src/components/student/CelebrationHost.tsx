import { useCallback, useEffect, useRef } from 'react';
import { useAchievement } from '@/contexts/AchievementContext';
import { PassportCelebrationDialog } from './PassportCelebrationDialog';
import { BadgeCelebrationDialog } from './BadgeCelebrationDialog';

/**
 * The single celebration host for the whole student area. Mounted once inside
 * StudentLayout, so whichever page the student lands on first — dashboard OR
 * journey — fires whatever the server gate (`celebration_level`, via C1) still owes.
 *
 * `pending` already encodes badge precedence: a jump that clears both thresholds
 * reports 'badge' (not 'passport'), so the badge popup shows and `acknowledge(2)`
 * advances the gate past the passport in one step — the popup names both artifacts.
 */
export function CelebrationHost() {
  const { pending, acknowledge, refresh } = useAchievement();

  // A queued job (e.g. the passport issued right after an assessment) can land the
  // artifact a beat after this page's initial fetch. Re-check when the tab regains
  // focus so the celebration surfaces without waiting for the next navigation.
  useEffect(() => {
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  // `acknowledge` is optimistic, so `pending` clears on the next render — but guard
  // against a second onClose (double click / ESC race) firing acknowledge twice
  // before that render lands.
  const ackInFlight = useRef(false);

  const handleClose = useCallback(
    (level: 1 | 2) => {
      if (ackInFlight.current) return;
      ackInFlight.current = true;
      void Promise.resolve(acknowledge(level)).finally(() => {
        ackInFlight.current = false;
      });
    },
    [acknowledge],
  );

  return (
    <>
      <PassportCelebrationDialog open={pending === 'passport'} onClose={() => handleClose(1)} />
      <BadgeCelebrationDialog open={pending === 'badge'} onClose={() => handleClose(2)} />
    </>
  );
}
