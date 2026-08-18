import type { ReactNode } from 'react';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, Legend,
  CartesianGrid, ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  REPORT_COLORS, FALLBACK_CATEGORY_COLOR,
  type CategoryStat, type ComparisonRow, type CrossTabUnit, type FilterOption,
} from './types';

/** Titled card wrapper so pages compose charts without repeating Card boilerplate. */
export function ChartCard({ title, description, children, className, action }: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    // `min-w-0` is load-bearing: as a grid/flex item this card defaults to
    // `min-width: auto`, so the chart's own min-content width propagated out and
    // forced a single-column track *wider than the viewport* — the card then
    // overhung the page edge instead of the chart shrinking to fit.
    <Card className={cn('min-w-0', className)}>
      <CardHeader className="pb-2">
        {/* Wraps: an `action` is usually a 2–3 button metric switch, which cannot
            share one row with the title on a phone. */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base">{title}</CardTitle>
            {description && <CardDescription className="text-xs">{description}</CardDescription>}
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function EmptyChart({ height = 160 }: { height?: number }) {
  return (
    <div className="flex items-center justify-center text-sm text-muted-foreground" style={{ height }}>
      لا توجد بيانات
    </div>
  );
}

/** Gutter reserved on the category axis for labels. `BgTick` never draws past it. */
const Y_LABEL_WIDTH = 168;

/** Approx. advance width of one character at fontSize 11 in the UI font. */
const TICK_CHAR_W = 7.4;
/** Chip padding + the 4px gap between the chip and the axis line. */
const TICK_PAD = 12;
const TICK_CHIP_MAX = Y_LABEL_WIDTH - 8;
const TICK_MAX_CHARS = Math.floor((TICK_CHIP_MAX - TICK_PAD) / TICK_CHAR_W);

/**
 * Category-axis tick with a solid background chip behind the (often long, Arabic)
 * label so it stays readable and never gets lost over the bars.
 *
 * Two things keep the label inside its gutter, and both are load-bearing:
 *
 * 1. `direction: ltr`. SVG resolves `text-anchor` against the *inline base
 *    direction*, and these charts render inside the app's `dir="rtl"` shell — so
 *    `end` flipped to mean "left edge" and the label grew rightwards, straight
 *    over the bars. The chip is a `<rect>` in SVG user space and does not flip,
 *    which is why the two came apart. The chart is wrapped in `dir="ltr"` too;
 *    this is belt-and-braces for the text run itself.
 * 2. Clamping to `TICK_CHIP_MAX`. The chip width was previously capped at 150
 *    against a 140px gutter, so long labels spilled under the plot area no
 *    matter the direction. Over-long labels are now truncated to match.
 */
function BgTick({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value?: string | number } }) {
  const full = String(payload?.value ?? '');
  const text = full.length > TICK_MAX_CHARS ? `${full.slice(0, TICK_MAX_CHARS - 1)}…` : full;
  const w = Math.min(TICK_CHIP_MAX, text.length * TICK_CHAR_W + TICK_PAD);
  return (
    <g transform={`translate(${x},${y})`} style={{ direction: 'ltr' }}>
      {text !== full && <title>{full}</title>}
      <rect x={-w - 4} y={-9} width={w} height={18} rx={4} className="fill-background" opacity={0.9} />
      <text x={-8} y={0} dy={4} textAnchor="end" fontSize={11} className="fill-foreground">{text}</text>
    </g>
  );
}

/**
 * recharts computes its geometry in LTR SVG space, so any chart of ours that
 * renders axis text has to opt out of the surrounding RTL context. Arabic labels
 * still shape and read right-to-left inside it — bidi handles the run — but the
 * anchoring maths now matches what recharts assumed. Same reason `JourneyFlow`
 * wraps its React Flow canvas.
 */
function ChartLtr({ children }: { children: ReactNode }) {
  return <div dir="ltr">{children}</div>;
}

/** N-slice donut with an optional big number in the middle + a wrapping legend. */
export function DonutChart({ slices, centerValue, centerLabel, height = 190 }: {
  slices: { name: string; value: number; color: string }[];
  centerValue?: ReactNode;
  centerLabel?: string;
  height?: number;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total === 0) return <EmptyChart height={height} />;

  return (
    <div>
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={slices.length > 1 ? 2 : 0}
              startAngle={90}
              endAngle={-270}
              stroke="none"
            >
              {slices.map((s, i) => <Cell key={i} fill={s.color} />)}
            </Pie>
            <Tooltip formatter={(v: number, n) => [v, n]} />
          </PieChart>
        </ResponsiveContainer>
        {centerValue != null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-3xl font-bold leading-none">{centerValue}</span>
            {centerLabel && <span className="mt-1 text-[11px] text-muted-foreground">{centerLabel}</span>}
          </div>
        )}
      </div>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {slices.map((s, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            <span className="text-muted-foreground">{s.name}</span>
            <span className="font-semibold">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Passport vs badge per skill domain — horizontal grouped bars (RTL-friendly). */
export function CategoryBars({ categories }: { categories: CategoryStat[] }) {
  if (!categories.length) return <EmptyChart />;
  const data = categories.map((c) => ({
    name: c.name_ar,
    الجواز: c.passports_count,
    الشارة: c.badges_count,
  }));

  return (
    <ChartLtr>
      <ResponsiveContainer width="100%" height={Math.max(150, data.length * 58)}>
        <BarChart data={data} layout="vertical" margin={{ right: 16, left: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={Y_LABEL_WIDTH} tick={<BgTick />} />
          <Tooltip />
          <Legend />
          <Bar dataKey="الجواز" fill={REPORT_COLORS.passport} radius={[0, 4, 4, 0]} barSize={12} />
          <Bar dataKey="الشارة" fill={REPORT_COLORS.badge} radius={[0, 4, 4, 0]} barSize={12} />
        </BarChart>
      </ResponsiveContainer>
    </ChartLtr>
  );
}

/** Bucketed distribution (vertical bars). `banded` cycles the 5-band palette. */
export function DistributionBars({ data, color = REPORT_COLORS.students, banded = false, height = 190 }: {
  data: { bucket?: string; label?: string; count: number }[];
  color?: string;
  banded?: boolean;
  height?: number;
}) {
  const rows = data.map((d) => ({ name: d.bucket ?? d.label ?? '', count: d.count }));
  if (!rows.some((r) => r.count > 0)) return <EmptyChart height={height} />;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
        <Tooltip formatter={(v: number) => [v, 'طلاب']} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={44}>
          {rows.map((_, i) => (
            <Cell key={i} fill={banded ? REPORT_COLORS.bands[i % REPORT_COLORS.bands.length] : color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Per-unit (area / manager / teacher) grouped comparison bars. */
export function ComparisonBars({ rows, metrics }: {
  rows: ComparisonRow[];
  metrics: { key: keyof ComparisonRow; label: string; color: string }[];
}) {
  if (!rows.length) return <EmptyChart />;
  const data = rows.map((r) => {
    const row: Record<string, string | number> = { name: r.name };
    metrics.forEach((m) => { row[m.label] = r[m.key] as number; });
    return row;
  });

  return (
    <ChartLtr>
      <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 46)}>
        <BarChart data={data} layout="vertical" margin={{ right: 16, left: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={Y_LABEL_WIDTH} tick={<BgTick />} />
          <Tooltip />
          <Legend />
          {metrics.map((m) => (
            <Bar key={m.label} dataKey={m.label} fill={m.color} radius={[0, 4, 4, 0]} barSize={10} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartLtr>
  );
}

/** Per-unit passport/badge counts stacked by skill domain. */
export function CategoryCrossTab({ units, categories, metric }: {
  units: CrossTabUnit[];
  categories: FilterOption[];
  metric: 'passports' | 'badges';
}) {
  if (!units.length) return <EmptyChart />;

  const data = units.map((u) => {
    const row: Record<string, string | number> = { name: u.unit_name };
    u.categories.forEach((c) => { row[c.name_ar] = c[metric]; });
    return row;
  });

  return (
    <ChartLtr>
      <ResponsiveContainer width="100%" height={Math.max(160, units.length * 46)}>
        <BarChart data={data} layout="vertical" margin={{ right: 16, left: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={Y_LABEL_WIDTH} tick={<BgTick />} />
          <Tooltip />
          <Legend />
          {categories.map((c, i) => (
            <Bar
              key={c.id}
              dataKey={c.name_ar ?? ''}
              stackId="a"
              fill={c.color ?? REPORT_COLORS.bands[i % REPORT_COLORS.bands.length] ?? FALLBACK_CATEGORY_COLOR}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartLtr>
  );
}

export interface StudentStat { id: number; name: string; completed_activities: number; points: number }

/**
 * Per-student vertical bars — student name on the X axis, the chosen metric on
 * the Y axis. Scrolls horizontally so a large cohort stays readable.
 */
export function PerStudentBars({ students, metric, label, color }: {
  students: StudentStat[];
  metric: 'completed_activities' | 'points';
  label: string;
  color: string;
}) {
  if (!students.length) return <EmptyChart />;
  const data = students.map((s) => ({ name: s.name, value: s[metric] }));
  const width = Math.max(320, data.length * 54);

  return (
    <div className="overflow-x-auto">
      <div style={{ width, minWidth: '100%' }}>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ bottom: 24 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={70} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} />
            <Tooltip formatter={(v: number) => [v, label]} />
            <Bar dataKey="value" name={label} fill={color} radius={[4, 4, 0, 0]} barSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
