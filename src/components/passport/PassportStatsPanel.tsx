import type { ReactNode } from 'react';
import { Award, BadgeCheck } from 'lucide-react';
import type { PassportStatsData } from '@/types/passport';
import { PASSPORT_FALLBACK_COLOR } from '@/types/passport';
import { cn } from '@/lib/utils';

/**
 * Passport & badge counters for a journey overview: two headline stat tiles
 * (total passports / total badges) and a per-skill-domain breakdown. Each domain
 * carries its own colour as the single accent (a dot + a proportional bar); the
 * numbers themselves stay in ink so they read cleanly in light and dark. Shared
 * by the admin, manager and teacher journey pages.
 */
export function PassportStatsPanel({
  stats,
  className,
}: {
  stats?: PassportStatsData | null;
  className?: string;
}) {
  if (!stats) return null;

  const { passports_total, badges_total } = stats.totals;
  const categories = stats.categories ?? [];
  // Scale the per-domain bars to the busiest domain so the longest fills the track.
  const maxPassports = categories.reduce((m, c) => Math.max(m, c.passports_count), 0) || 1;

  return (
    <div className={cn('space-y-4', className)} dir="rtl">
      {/* Headline tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <StatTile
          icon={<BadgeCheck className="h-5 w-5 text-primary" />}
          value={passports_total}
          label="حاصلون على جواز المعرفة"
        />
        <StatTile
          icon={<Award className="h-5 w-5 text-amber-600" />}
          value={badges_total}
          label="حاصلون على المعرفة بمهارات المستقبل"
        />
      </div>

      {/* Per-domain breakdown */}
      {categories.length > 0 && (
        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold mb-3">التوزيع حسب المجال</p>
          <ul className="space-y-3">
            {categories.map((c) => {
              const color = c.color || PASSPORT_FALLBACK_COLOR;
              const width = Math.round((c.passports_count / maxPassports) * 100);
              return (
                <li key={c.category_id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-medium truncate">{c.name_ar}</span>
                    </span>
                    <span className="flex items-center gap-3 shrink-0 text-muted-foreground">
                      <span>الجواز: <span className="font-semibold text-foreground">{c.passports_count}</span></span>
                      <span className="flex items-center gap-1">
                        <Award className="h-3.5 w-3.5 text-amber-600" />
                        <span className="font-semibold text-foreground">{c.badges_count}</span>
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${width}%`, backgroundColor: color }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function StatTile({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <div className="rounded-lg bg-muted p-2.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-none">{value}</p>
        <p className="text-xs text-muted-foreground pt-2mt-1 truncate">{label}</p>
      </div>
    </div>
  );
}
