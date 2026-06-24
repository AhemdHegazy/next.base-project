import { format, parseISO } from 'date-fns';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PayrollPeriod } from '@/types/payroll';

interface Props {
  periods: PayrollPeriod[];
}

export function PayrollTrendLineChart({ periods }: Props) {
  const data = [...periods]
    .sort((a, b) => a.period_start.localeCompare(b.period_start))
    .map(p => ({
      name: format(parseISO(p.period_start), 'MMM d'),
      'Total Pay (EGP)': Math.round((p.slips_sum_total_pay_piasters ?? 0) / 100),
    }));

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-foreground">Monthly Payroll Trend</p>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip
            formatter={(v: number) =>
              `EGP ${new Intl.NumberFormat('en-EG', { minimumFractionDigits: 2 }).format(v)}`
            }
          />
          <Line
            type="monotone"
            dataKey="Total Pay (EGP)"
            stroke="#2563eb"
            strokeWidth={2}
            dot={{ r: 4, fill: '#2563eb' }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
