import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardTimelinePoint } from '@/types/dashboard';

/**
 * Points-over-days progress — a single cumulative series, so no legend (the card
 * title names it) and one brand-teal hue that reads on both the light and dark card
 * surface. RTL-aware: time flows right→left (XAxis reversed) with the value axis on
 * the right. Recessive grid, hover tooltip, graceful empty state.
 */

const ACCENT = '#14b8a6'; // teal-500 — legible on light and dark surfaces alike

const fmtDay = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'short' }).format(d);
};

function TimelineTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DashboardTimelinePoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div dir="rtl" className="rounded-lg border bg-background px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground">{fmtDay(point.date)}</p>
      <p className="font-semibold text-foreground">{point.points} نقطة</p>
    </div>
  );
}

export function ProgressTimelineChart({ data }: { data: DashboardTimelinePoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">
        سيظهر تقدمك هنا بعد اعتماد أول نشاط
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="student-progress-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity={0.35} />
            <stop offset="100%" stopColor={ACCENT} stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="currentColor"
          className="text-muted-foreground/20"
          vertical={false}
        />
        <XAxis
          dataKey="date"
          reversed
          tickFormatter={fmtDay}
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          minTickGap={24}
        />
        <YAxis
          orientation="right"
          width={36}
          allowDecimals={false}
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip content={<TimelineTooltip />} />
        <Area
          type="monotone"
          dataKey="points"
          stroke={ACCENT}
          strokeWidth={2}
          fill="url(#student-progress-fill)"
          dot={false}
          activeDot={{ r: 4 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
