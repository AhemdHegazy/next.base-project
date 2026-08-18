/**
 * Every sound the app makes, and the one flag that silences them.
 *
 * No audio asset ships — both tones are synthesised with WebAudio, so they work
 * offline and add nothing to the bundle. Browsers refuse to start an AudioContext
 * outside a user gesture, so `unlockAudio()` has to run from a real interaction
 * before any poll can make a sound; SoundProvider arms it on the first one.
 *
 * To ship real audio instead, drop the file in `public/sounds/` and swap the body
 * of the relevant `play*` — the `muted` gate has to stay whatever the source.
 */

let ctx: AudioContext | null = null;

/**
 * Mirrors SoundContext's state so `play*` can gate itself. The callers are poll
 * timers that have no business reaching into React context for a boolean.
 */
let muted = false;

/** Kept in sync by SoundProvider — never write this from anywhere else. */
export function setMutedFlag(next: boolean): void {
  muted = next;
}

export function isMutedFlag(): boolean {
  return muted;
}

/**
 * Call from a user gesture. Safe to call repeatedly: later calls only resume a
 * context that a bfcache restore left suspended.
 */
export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }

  try {
    const Ctor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) ctx = new Ctor();
  } catch {
    /* no audio support — the badges still update */
  }
}

/** One short pitch-rising note. Silent when muted or before the first gesture. */
function blip(from: number, to: number, duration: number, peak: number): void {
  if (muted || !ctx) return;

  try {
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration * 0.6);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  } catch {
    /* never let a failed chirp break a poll */
  }
}

/** Notifications: brighter and higher, so it never reads as an incoming message. */
export function playNotificationTone(): void {
  blip(880, 1240, 0.3, 0.22);
}

/** Chat: the softer two-note pop messages have always used. */
export function playChatTone(): void {
  blip(620, 840, 0.22, 0.2);
}
