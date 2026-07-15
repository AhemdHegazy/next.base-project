import { useEffect, useMemo, useState } from 'react';
import { Brain, MonitorSmartphone, User, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The four domains on the compass rose, matching the البوصلة المهارية artwork:
 * الذهنية = N, الرقمية = E, الشخصية = S, الاجتماعية = W.
 *
 * `bearing` is degrees clockwise from north — what the needle rotates to.
 * Matched on the domain's Arabic name; an unmatched domain simply gets no
 * cardinal seat and the needle falls back to north.
 */
export interface CompassDomain {
  match: string;
  label: string;
  bearing: number;
  icon: LucideIcon;
  /** Where the label sits around the rose. */
  pos: string;
}

export const COMPASS_DOMAINS: CompassDomain[] = [
  { match: 'الذهنية', label: 'المهارات الذهنية', bearing: 0, icon: Brain, pos: 'top-1 left-1/2 -translate-x-1/2' },
  { match: 'الرقمية', label: 'المهارات الرقمية', bearing: 90, icon: MonitorSmartphone, pos: 'right-1 top-1/2 -translate-y-1/2' },
  { match: 'الشخصية', label: 'المهارات الشخصية', bearing: 180, icon: User, pos: 'bottom-1 left-1/2 -translate-x-1/2' },
  { match: 'الاجتماعية', label: 'المهارات الاجتماعية', bearing: 270, icon: Users, pos: 'left-1 top-1/2 -translate-y-1/2' },
];

export function domainFor(name?: string | null): CompassDomain | undefined {
  if (!name) return undefined;
  return COMPASS_DOMAINS.find((d) => name.includes(d.match));
}

interface Props {
  /** The domain the needle should settle on. */
  targetName?: string | null;
  className?: string;
}

/**
 * A live compass rose whose needle spins on load and settles pointing at the
 * student's strongest domain — the «البوصلة أداة لتحديد اتجاهك المهاري» slide,
 * made real.
 *
 * Under prefers-reduced-motion the needle is simply placed at its final bearing
 * with no spin.
 */
export function SkillCompassRose({ targetName, className }: Props) {
  const [reduced, setReduced] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const target = useMemo(() => domainFor(targetName), [targetName]);
  const bearing = target?.bearing ?? 0;

  // Two extra turns before landing, so the needle visibly sweeps rather than
  // snapping — and re-points whenever the chosen domain changes.
  const [angle, setAngle] = useState(() => bearing);

  useEffect(() => {
    if (reduced) {
      setAngle(bearing);
      setSettled(true);
      return;
    }

    setSettled(false);
    const spin = window.setTimeout(() => setAngle(bearing + 720), 60);
    const done = window.setTimeout(() => setSettled(true), 1700);

    return () => {
      window.clearTimeout(spin);
      window.clearTimeout(done);
    };
  }, [bearing, reduced]);

  return (
    <div className={cn('relative mx-auto aspect-square w-full max-w-[240px]', className)}>
      {COMPASS_DOMAINS.map((d) => {
        const active = settled && d.match === target?.match;
        const Icon = d.icon;

        return (
          <span
            key={d.match}
            className={cn(
              'absolute z-10 flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold transition-all duration-500',
              d.pos,
              active
                ? 'border-[#86A15A] bg-[#86A15A] text-white shadow-md scale-105'
                : 'border-[#3E3A2F]/20 bg-white/80 text-[#3E3A2F]/70',
            )}
          >
            <Icon className="h-2.5 w-2.5 shrink-0" />
            {d.label}
          </span>
        );
      })}

      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={target ? `البوصلة تشير إلى ${target.label}` : 'البوصلة المهارية'}>
        <circle cx="50" cy="50" r="34" fill="#F3EAD8" stroke="#3E3A2F" strokeWidth="1.5" />
        <circle cx="50" cy="50" r="29" fill="none" stroke="#3E3A2F" strokeWidth="0.4" strokeDasharray="1 2" />

        {/* The eight-point star of the reference art. */}
        <g>
          {[0, 90, 180, 270].map((r) => (
            <polygon key={r} points="50,20 54,50 50,80 46,50" fill="#F7F2E4" stroke="#3E3A2F" strokeWidth="0.6" transform={`rotate(${r} 50 50)`} />
          ))}
          {[45, 135].map((r) => (
            <polygon key={r} points="50,30 52.5,50 50,70 47.5,50" fill="#3E3A2F" opacity="0.85" transform={`rotate(${r} 50 50)`} />
          ))}
        </g>

        {/* The needle. */}
        <g
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: '50px 50px',
            transition: reduced ? undefined : 'transform 1.6s cubic-bezier(.17,.67,.21,1)',
          }}
        >
          <polygon points="50,17 45,50 50,54 55,50" fill="#CF4B4B" />
          <polygon points="50,83 45,50 50,46 55,50" fill="#EFECD6" stroke="#3E3A2F" strokeWidth="0.4" />
        </g>

        <circle cx="50" cy="50" r="2.6" fill="#3E3A2F" />
      </svg>
    </div>
  );
}
