import { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MAP_LEGEND_ITEMS, type JourneyMapStationState } from './mapStationState';
import { MAP_STATE_STYLE } from './mapStateStyles';
import { SHIP_ARTWORK } from './mapAssets';

/**
 * What the marks on the map mean.
 *
 * Expanded on desktop, where there is room for it, and collapsed behind a
 * toggle on mobile, where the map is barely 220px tall and a five-row key would
 * outsize the artwork it explains. The open/closed state is component state
 * only — a legend is not worth a storage key.
 */

function LegendSwatch({ state }: { state: JourneyMapStationState | 'ship' | 'here' }) {
  if (state === 'ship') {
    return (
      <img
        src={SHIP_ARTWORK.src}
        alt=""
        aria-hidden
        className="h-5 w-5 shrink-0 object-contain"
        draggable={false}
      />
    );
  }

  if (state === 'here') {
    return (
      <span className="flex h-5 shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary px-1.5 text-[8px] font-bold text-primary-foreground">
        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-white" />
        أنت
      </span>
    );
  }

  const { Icon, swatch } = MAP_STATE_STYLE[state];

  return (
    <span
      className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', swatch)}
      aria-hidden
    >
      <Icon className="h-3 w-3" strokeWidth={state === 'completed' ? 3 : undefined} />
    </span>
  );
}

export function JourneyMapLegend({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div dir="rtl" className={cn('rounded-xl border bg-card/80 px-3 py-2 backdrop-blur', className)}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        aria-controls="journey-map-legend-items"
        // Hidden from sm up, where the list is always shown: a control that
        // cannot change anything should not be reachable.
        className="flex w-full items-center justify-between gap-2 text-right text-xs font-semibold sm:hidden"
      >
        <span className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          دليل الرموز
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      <p className="hidden items-center gap-1.5 text-xs font-semibold sm:flex">
        <Info className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        دليل الرموز
      </p>

      <ul
        id="journey-map-legend-items"
        className={cn(
          'mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-4',
          open ? 'grid' : 'hidden sm:grid',
        )}
      >
        {MAP_LEGEND_ITEMS.map((item) => (
          <li key={item.state} className="flex items-center gap-2">
            <LegendSwatch state={item.state} />
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-medium leading-tight">{item.label}</span>
              <span className="block truncate text-[10px] leading-tight text-muted-foreground">{item.hint}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
