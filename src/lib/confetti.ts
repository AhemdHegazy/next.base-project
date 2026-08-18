import type { CreateTypes } from 'canvas-confetti';

/**
 * Celebration bursts for the journey's two point thresholds.
 *
 * canvas-confetti is loaded on demand, so its weight lands only on the student who
 * actually crosses a threshold, and only at the moment they do.
 */

/** Teal echoes the student primary, amber the badge chip. canvas-confetti takes
 *  hex only — it can't read the --primary CSS var. */
const COLORS = ['#0d9488', '#f59e0b', '#ffffff'];

const SCHOOL_PRIDE_MS = 2800;
const FIREWORKS_MS = 6000; // huge, but not an obstruction

let instance: Promise<CreateTypes> | null = null;

/**
 * Our own full-screen canvas, because the library's default one is created with
 * `z-index: 100` — below DialogContent's z-[111], which would hide every burst
 * behind the very modal it's celebrating. 250 clears AlertDialog's z-[201] too.
 *
 * It cannot live inside DialogContent: that's `relative` and `overflow-hidden`, so
 * the canvas would both clip and trap itself in the dialog's stacking context.
 */
function getConfetti(): Promise<CreateTypes> {
  if (!instance) {
    instance = import('canvas-confetti').then(({ default: confetti }) => {
      const canvas = document.createElement('canvas');
      canvas.style.cssText = [
        'position:fixed',
        'inset:0',
        'width:100%',
        'height:100%',
        // Without this the canvas swallows every click on the page, including the
        // modal's own close button.
        'pointer-events:none',
        'z-index:250',
      ].join(';');
      document.body.appendChild(canvas);

      return confetti.create(canvas, { resize: true, useWorker: true });
    });
  }

  return instance;
}

/**
 * Read at fire time rather than through a matchMedia listener: unlike the map's
 * continuous animations, a burst is a one-shot at an instant — there's no running
 * animation for a `change` event to stop. Gated here, inside the one chokepoint, so
 * no caller can forget it.
 */
const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** canvas-confetti's "Realistic Look" recipe. */
export async function fireRealistic(): Promise<void> {
  if (prefersReducedMotion()) return;

  const confetti = await getConfetti();
  const count = 200;
  const defaults = { origin: { y: 0.7 }, colors: COLORS };

  const burst = (ratio: number, opts: Record<string, unknown>) => {
    void confetti({ ...defaults, ...opts, particleCount: Math.floor(count * ratio) });
  };

  burst(0.25, { spread: 26, startVelocity: 55 });
  burst(0.2, { spread: 60 });
  burst(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
  burst(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
  burst(0.1, { spread: 120, startVelocity: 45 });
}

/**
 * canvas-confetti's "School Pride" recipe — two side cannons on a rAF loop.
 *
 * Shortened from the recipe's 15s: that long over a modal stops reading as a
 * celebration and starts reading as an obstruction.
 *
 * Returns a stop function. The caller MUST call it on close/unmount, or the loop
 * keeps firing over a dismissed dialog.
 */
export async function fireSchoolPride(): Promise<() => void> {
  if (prefersReducedMotion()) return () => {};

  const confetti = await getConfetti();
  const end = Date.now() + SCHOOL_PRIDE_MS;
  let frame = 0;
  let stopped = false;

  const tick = () => {
    if (stopped) return;

    void confetti({ particleCount: 2, angle: 60, spread: 55, origin: { x: 0 }, colors: COLORS });
    void confetti({ particleCount: 2, angle: 120, spread: 55, origin: { x: 1 }, colors: COLORS });

    if (Date.now() < end) frame = requestAnimationFrame(tick);
  };

  tick();

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}

/**
 * canvas-confetti's "Fireworks" recipe — random shells raining across the whole
 * screen for FIREWORKS_MS. The top tier, reserved for earning شارة المؤثر المهاري.
 *
 * Like fireSchoolPride, this returns a stop function the caller MUST invoke on
 * close/unmount, or the shells keep launching over a dismissed popup.
 */
export async function fireFireworks(): Promise<() => void> {
  if (prefersReducedMotion()) return () => {};

  const confetti = await getConfetti();
  const end = Date.now() + FIREWORKS_MS;
  let frame = 0;
  let stopped = false;

  const rand = (min: number, max: number) => Math.random() * (max - min) + min;

  const tick = () => {
    if (stopped) return;

    const left = end - Date.now();
    if (left <= 0) return;

    // Thin the shells out as the finale approaches, so it winds down rather than
    // cutting off mid-burst.
    const particleCount = 50 * (left / FIREWORKS_MS);
    void confetti({ startVelocity: 30, spread: 360, ticks: 60, particleCount,
      origin: { x: rand(0.1, 0.3), y: Math.random() - 0.2 }, colors: COLORS });
    void confetti({ startVelocity: 30, spread: 360, ticks: 60, particleCount,
      origin: { x: rand(0.7, 0.9), y: Math.random() - 0.2 }, colors: COLORS });

    frame = requestAnimationFrame(tick);
  };

  tick();

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}
