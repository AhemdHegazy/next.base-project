import { useEffect, useMemo, useState } from 'react';

/**
 * A brief confetti burst for the moments worth celebrating — a worksheet sent for
 * review, a step approved, the passport earned.
 *
 * Deliberately dependency-free: a handful of absolutely-positioned CSS shapes beats
 * pulling a canvas library in for ~1.4s of animation. It renders nothing at all
 * under prefers-reduced-motion, and unmounts itself when the animation ends, so it
 * never sits in the tree eating paints.
 */

const COLORS = ['#86A15A', '#E9D24E', '#E8965A', '#3E8E8E', '#CF4B4B'];
const PIECES = 18;
const DURATION_MS = 1400;

export function CelebrationBurst({ show, onDone }: { show: boolean; onDone?: () => void }) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  // Fixed per mount: re-rolling on every render would restart the animation.
  const pieces = useMemo(
    () => Array.from({ length: PIECES }, (_, i) => ({
      color: COLORS[i % COLORS.length],
      left: 8 + ((i * 37) % 84),
      delay: (i % 6) * 60,
      drift: ((i % 5) - 2) * 18,
      rotate: (i % 4) * 90,
      size: 6 + (i % 3) * 3,
    })),
    [],
  );

  useEffect(() => {
    if (!show || reduced) return;
    const t = window.setTimeout(() => onDone?.(), DURATION_MS);
    return () => window.clearTimeout(t);
  }, [show, reduced, onDone]);

  if (!show || reduced) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-[18%] rounded-[1px]"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 1.6,
            background: p.color,
            animation: `celebrate-fall ${DURATION_MS}ms cubic-bezier(.2,.6,.4,1) ${p.delay}ms both`,
            ['--drift' as string]: `${p.drift}vw`,
            ['--spin' as string]: `${p.rotate + 540}deg`,
          }}
        />
      ))}

      <style>{`
        @keyframes celebrate-fall {
          0%   { transform: translate(0, -10vh) rotate(0deg); opacity: 0; }
          15%  { opacity: 1; }
          100% { transform: translate(var(--drift), 78vh) rotate(var(--spin)); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
