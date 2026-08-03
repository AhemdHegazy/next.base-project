import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Shared plumbing for worksheets that are walked one station at a time
 * (the compass, the knowledge map). Borrowed from the journey roadmap: a rail
 * that fills as you travel, and a panel that arrives from the direction you
 * came from. The sheets are RTL, so travel runs right → left.
 */
export interface Station {
  key: string;
  /** The booklet's own section heading — the label carries the meaning, so the rail names stations rather than numbering them. */
  label: string;
}

export type Heading = 'next' | 'prev';

export function useStations(total: number, start = 0) {
  const [index, setIndex] = useState(() => Math.min(Math.max(start, 0), Math.max(total - 1, 0)));
  const [heading, setHeading] = useState<Heading>('next');

  const goTo = (i: number) => {
    const target = Math.min(Math.max(i, 0), total - 1);
    if (target === index) return;
    setHeading(target > index ? 'next' : 'prev');
    setIndex(target);
  };

  return { index, heading, goTo, isLast: index === total - 1 };
}

export function StationRail({
  stations,
  current,
  onGo,
  accent,
}: {
  stations: readonly Station[];
  current: number;
  onGo: (i: number) => void;
  /** The sheet's own ink, so the rail belongs to the worksheet it sits on. */
  accent: string;
}) {
  const travelled = (current / Math.max(stations.length - 1, 1)) * 100;

  return (
    <nav aria-label="أقسام النشاط" className="px-1 pb-1 pt-2">
      <div className="relative">
        <div className="absolute inset-x-0 top-3 h-0.5 rounded-full bg-black/10" aria-hidden="true" />
        <div
          className="compass-rail-fill absolute right-0 top-3 h-0.5 rounded-full"
          style={{ width: `${travelled}%`, background: accent }}
          aria-hidden="true"
        />

        <ol className="relative flex items-start justify-between">
          {stations.map((s, i) => {
            const done = i < current;
            const here = i === current;
            const filled = here || done;

            return (
              <li key={s.key} className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onGo(i)}
                  aria-current={here ? 'step' : undefined}
                  className={cn(
                    'h-6 w-6 rounded-full border-2 text-[10px] font-bold transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
                    here && 'scale-110 text-white shadow-md motion-reduce:scale-100',
                    done && 'text-white',
                    !filled && 'border-black/20 bg-white/60 text-black/40',
                  )}
                  style={
                    filled
                      ? { borderColor: accent, background: accent, opacity: here ? 1 : 0.8 }
                      : undefined
                  }
                >
                  {i + 1}
                </button>
                <span
                  className={cn(
                    'max-w-[7rem] text-center text-[10px] leading-tight transition-colors',
                    here ? 'font-bold text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

/** Keyed on the station so the arriving panel replays its entry animation. */
export function StationPanel({
  index,
  heading,
  children,
}: {
  index: number;
  heading: Heading;
  children: React.ReactNode;
}) {
  return (
    <div key={index} className={heading === 'next' ? 'compass-panel-next' : 'compass-panel-prev'}>
      {children}
    </div>
  );
}
