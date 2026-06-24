/**
 * AnimatedNumber
 *
 * Counts from 0 (or the previous value) up to `value` over `duration`
 * milliseconds using `requestAnimationFrame`. The interpolated number
 * is passed through `format` for display, so callers can apply any
 * formatter (currency, hours, percent) without bypassing the animation.
 *
 * Honours `prefers-reduced-motion`: if the user has it set, the final
 * value is shown immediately with no tween.
 */

import { useEffect, useRef, useState } from 'react';

export interface AnimatedNumberProps {
  /** The numeric target. Re-tweens when this changes. */
  value: number;
  /** Render the live tween into a string. */
  format: (value: number) => string;
  /** Animation length in ms. Defaults to 800. */
  duration?: number;
  /** Optional class name on the wrapping span. */
  className?: string;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function AnimatedNumber({
  value,
  format,
  duration = 800,
  className,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const previousRef = useRef(0);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    // Respect the user's reduced-motion preference — no tween.
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setDisplay(value);
      previousRef.current = value;
      return;
    }

    const start = performance.now();
    const from = previousRef.current;
    const to = value;
    if (from === to) return;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(elapsed / duration, 1);
      const eased = easeOutCubic(t);
      setDisplay(from + (to - from) * eased);

      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        previousRef.current = to;
        frameRef.current = null;
      }
    };

    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [value, duration]);

  return <span className={className}>{format(display)}</span>;
}
