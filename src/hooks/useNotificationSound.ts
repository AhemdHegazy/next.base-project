import { useCallback, useEffect, useRef, useState } from 'react';

const MUTE_KEY = 'rigid.notifications.muted';

/**
 * A short chime for new notifications, synthesised with the Web Audio API.
 *
 * Synthesised rather than shipped as an mp3 on purpose: no binary asset in the
 * repo, no asset-path or cache-busting problems, no 404 failure mode, and the
 * volume is ours to control. Two sine tones, ~200ms total, deliberately quiet.
 *
 * Browsers refuse to start audio before the user has interacted with the page.
 * Rather than firing a play that gets rejected (and logging a warning on every
 * poll), we wait for the first pointer or key event, create and resume the
 * context there, and stay silent until then. In practice a user clicks
 * something within seconds of loading and every chime after that works.
 */

let ctx: AudioContext | null = null;
let unlocked = false;

function unlock(): void {
  if (unlocked) return;

  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    ctx ??= new Ctor();
    void ctx.resume();
    unlocked = true;
  } catch {
    // No audio available in this browser/context — stay silent forever.
    unlocked = false;
  }
}

function playChime(): void {
  // Never call into the audio graph outside a running context: that is what
  // would produce a rejected promise and a console warning.
  if (!unlocked || !ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    // Ramp in and out so the tones don't click.
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    // A5 then D6 — a small rising two-note figure.
    [880, 1174.7].forEach((frequency, i) => {
      const osc = ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, now);
      osc.connect(gain);

      const start = now + i * 0.04;
      osc.start(start);
      osc.stop(start + 0.09);
      osc.onended = () => osc.disconnect();
    });
  } catch {
    // Audio is a nicety; never let it break the bell.
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    // Private-mode Safari throws on localStorage access.
    return false;
  }
}

/** Per-browser mute preference for the notification chime. Default: unmuted. */
export function useNotificationSoundPref() {
  const [muted, setMutedState] = useState<boolean>(readMuted);

  const setMuted = useCallback((value: boolean) => {
    setMutedState(value);
    try {
      localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      // Preference just won't persist; the in-memory toggle still works.
    }
  }, []);

  return { muted, setMuted };
}

/**
 * Plays the chime when a genuinely NEW unread notification arrives.
 *
 * Three guards, all load-bearing:
 *  - the very first effect run only primes the refs, so opening the app never
 *    chimes for notifications that were already sitting there. It's tracked
 *    with its own `primed` flag rather than inferred from "no id and count 0",
 *    which would also swallow a user's genuine first-ever notification;
 *  - the count must have gone UP, so marking something as read — which also
 *    changes the newest-unread id — stays silent;
 *  - `onArrive` fires regardless of mute, so the caller can still show a
 *    visual cue to someone who has the sound off or whose browser blocks it.
 */
export function useNotificationSound(
  newestUnreadId: string | undefined,
  unreadCount: number,
  muted: boolean,
  onArrive?: () => void,
): void {
  const lastSeenId = useRef<string | null>(null);
  const prevCount = useRef(0);
  const primed = useRef(false);

  // Kept in a ref so an inline arrow from the caller doesn't re-run the
  // arrival effect on every render and re-chime.
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;

  useEffect(() => {
    const opts = { once: true, capture: true } as const;
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('keydown', unlock, opts);

    return () => {
      window.removeEventListener('pointerdown', unlock, opts);
      window.removeEventListener('keydown', unlock, opts);
    };
  }, []);

  useEffect(() => {
    const wasPrimed = primed.current;
    primed.current = true;

    const arrived =
      wasPrimed &&
      newestUnreadId !== undefined &&
      newestUnreadId !== lastSeenId.current &&
      unreadCount > prevCount.current;

    lastSeenId.current = newestUnreadId ?? lastSeenId.current;
    prevCount.current = unreadCount;

    if (!arrived) return;

    if (!muted) playChime();
    onArriveRef.current?.();
  }, [newestUnreadId, unreadCount, muted]);
}
