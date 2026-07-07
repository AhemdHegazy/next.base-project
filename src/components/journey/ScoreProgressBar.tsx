import { cn } from '@/lib/utils';

export function clampPct(pct: number) {
  return Math.min(100, Math.max(0, Number(pct) || 0));
}

export function ScoreProgressBar({
  pct,
  color,
  className,
}: {
  pct: number;
  color?: string;
  className?: string;
}) {
  const value = clampPct(pct);
  const fill = color && /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : 'hsl(var(--primary))';

  return (
    <div
      className={cn('relative h-2.5 w-full rounded-full bg-muted/80 overflow-hidden', className)}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="absolute inset-y-0 right-0 rounded-full transition-all duration-500 ease-out"
        style={{ width: `${value}%`, backgroundColor: fill }}
      />
    </div>
  );
}
