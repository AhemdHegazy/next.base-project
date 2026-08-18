import type { ReactNode } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface ReflectionChartRow {
  name: string;
  value: number;
  color: string;
}

/** Approx. advance width of one Arabic character at fontSize 12. */
const TICK_CHAR_W = 8.2;
const TICK_PAD = 16;

export function truncateChartLabel(full: string, maxChars: number): string {
  if (full.length <= maxChars) return full;
  return `${full.slice(0, maxChars)}…`;
}

function maxCharsForWidth(labelWidth: number): number {
  return Math.max(8, Math.floor((labelWidth - TICK_PAD) / TICK_CHAR_W));
}

/**
 * Category-axis tick parked in the right-hand gutter. The surrounding dialog is
 * RTL; SVG `text-anchor` follows the inline direction, so without `dir="ltr"`
 * the label grows left over the axis line and the hover tooltip sits on top of
 * the words. Native `<title>` shows the full name under the truncated label.
 */
function GutterTick({
  x = 0,
  y = 0,
  payload,
  labelWidth,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
  labelWidth: number;
}) {
  const full = String(payload?.value ?? '');
  const text = truncateChartLabel(full, maxCharsForWidth(labelWidth));
  return (
    <g transform={`translate(${x},${y})`} style={{ direction: 'ltr' }}>
      <title>{full}</title>
      <text x={8} y={0} dy={4} textAnchor="start" fontSize={12} className="fill-foreground">
        {text}
      </text>
    </g>
  );
}

function ResultsTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}) {
  if (!active || payload?.[0]?.value == null) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-1.5 text-sm shadow-md" dir="rtl">
      <p className="font-medium leading-snug">{label}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">{payload[0].value}%</p>
    </div>
  );
}

/**
 * Horizontal bars with labels in a right gutter. Wrapped in LTR so Recharts'
 * anchoring maths match the SVG coordinate space — same reason report charts
 * and `JourneyFlow` opt out of the app RTL shell.
 */
export function ReflectionResultsBarChart({
  data,
  labelWidth,
  minHeight = 180,
}: {
  data: ReflectionChartRow[];
  labelWidth: number;
  minHeight?: number;
}): ReactNode {
  return (
    <div dir="ltr" data-label-side="right">
      <ResponsiveContainer width="100%" height={Math.max(minHeight, data.length * 44)}>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <XAxis type="number" domain={[0, 100]} hide />
          <YAxis
            type="category"
            dataKey="name"
            width={labelWidth}
            orientation="right"
            axisLine={false}
            tickLine={false}
            interval={0}
            tick={(props) => <GutterTick {...props} labelWidth={labelWidth} />}
          />
          <Tooltip
            content={<ResultsTooltip />}
            cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.35 }}
          />
          <Bar dataKey="value" radius={[6, 6, 6, 6]} maxBarSize={22}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
