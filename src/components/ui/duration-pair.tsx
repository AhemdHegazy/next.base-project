/**
 * DurationPair — dual integer wells for hours and minutes.
 *
 * Used in modals and popovers where there is room for explicit h/m entry.
 * Value is decimal hours (API contract); display is whole numbers.
 */

import { useCallback, useRef } from 'react';

import { cn } from '@/lib/utils';
import { budgetLabel } from '@/utils/projectBudgetLabels';
import { decimalToParts, partsToDecimal } from '@/utils/duration';

export interface DurationPairProps {
  /** Decimal hours (0–maxHours). */
  value: number;
  onChange: (decimalHours: number) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Compact layout for tight popovers. */
  size?: 'default' | 'compact';
  /** Per-cell cap; defaults to 24. */
  maxHours?: number;
  'aria-label'?: string;
}

export function DurationPair({
  value,
  onChange,
  disabled = false,
  id,
  className,
  size = 'default',
  maxHours = 24,
  'aria-label': ariaLabel,
}: DurationPairProps) {
  const hoursRef = useRef<HTMLInputElement>(null);
  const minutesRef = useRef<HTMLInputElement>(null);

  const { hours, minutes } = decimalToParts(value);
  const hLabel = budgetLabel('hoursShort');
  const mLabel = budgetLabel('minutesShort');

  const emit = useCallback(
    (h: number, m: number) => {
      const next = partsToDecimal(h, m);
      onChange(Math.min(maxHours, next));
    },
    [maxHours, onChange],
  );

  const handleHoursChange = (raw: string) => {
    if (raw === '') {
      emit(0, minutes);
      return;
    }
    if (!/^\d+$/.test(raw)) return;
    emit(parseInt(raw, 10), minutes);
  };

  const handleMinutesChange = (raw: string) => {
    if (raw === '') {
      emit(hours, 0);
      return;
    }
    if (!/^\d{0,2}$/.test(raw)) return;
    const m = parseInt(raw, 10);
    if (m > 59) return;
    emit(hours, m);
  };

  const nudge = (field: 'hours' | 'minutes', delta: number) => {
    if (field === 'hours') {
      const nextH = Math.max(0, Math.min(maxHours, hours + delta));
      emit(nextH, minutes);
    } else {
      let nextM = minutes + delta;
      let nextH = hours;
      if (nextM >= 60) {
        nextH += Math.floor(nextM / 60);
        nextM = nextM % 60;
      } else if (nextM < 0) {
        nextH -= 1;
        nextM = 59;
        if (nextH < 0) {
          nextH = 0;
          nextM = 0;
        }
      }
      emit(nextH, nextM);
    }
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    field: 'hours' | 'minutes',
  ) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      nudge(field, 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nudge(field, -1);
    }
  };

  const isCompact = size === 'compact';

  return (
    <div
      className={cn(
        'inline-flex items-stretch overflow-hidden rounded-md border border-input bg-background shadow-sm',
        'transition-shadow focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/30',
        isCompact ? 'focus-within:ring-offset-0' : 'focus-within:ring-offset-2 ring-offset-background',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      role="group"
      aria-label={ariaLabel ?? 'Duration'}
    >
      <div
        className={cn(
          'flex flex-1 items-center gap-1 px-2',
          isCompact ? 'bg-muted/40' : 'bg-muted/20',
        )}
      >
        <input
          ref={hoursRef}
          id={id ? `${id}-hours` : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          disabled={disabled}
          value={hours > 0 || minutes > 0 ? String(hours) : ''}
          placeholder="0"
          onChange={(e) => handleHoursChange(e.target.value)}
          onKeyDown={(e) => handleKeyDown(e, 'hours')}
          className={cn(
            'w-full min-w-0 border-0 bg-transparent text-center font-mono font-semibold tabular-nums text-foreground',
            'focus:outline-none placeholder:text-muted-foreground/40',
            isCompact ? 'h-8 text-sm' : 'h-10 text-base md:text-sm',
          )}
          aria-label="Hours"
        />
        <span className="shrink-0 select-none text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {hLabel}
        </span>
      </div>

      <div className="w-px self-stretch bg-border/80" aria-hidden />

      <div
        className={cn(
          'flex flex-1 items-center gap-1 px-2',
          isCompact ? 'bg-muted/20' : 'bg-background',
        )}
      >
        <input
          ref={minutesRef}
          id={id ? `${id}-minutes` : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          disabled={disabled}
          value={minutes > 0 ? String(minutes) : ''}
          placeholder="0"
          onChange={(e) => handleMinutesChange(e.target.value)}
          onKeyDown={(e) => handleKeyDown(e, 'minutes')}
          className={cn(
            'w-full min-w-0 border-0 bg-transparent text-center font-mono font-semibold tabular-nums text-foreground',
            'focus:outline-none placeholder:text-muted-foreground/40',
            isCompact ? 'h-8 w-10 text-sm' : 'h-10 w-12 text-base md:text-sm',
          )}
          aria-label="Minutes"
        />
        <span className="shrink-0 select-none text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {mLabel}
        </span>
      </div>
    </div>
  );
}
