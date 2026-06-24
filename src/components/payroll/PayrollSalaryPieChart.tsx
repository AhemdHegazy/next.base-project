import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { SalarySlip } from '@/types/payroll';

const COLORS = [
  '#1e3a5f', '#2563eb', '#3b82f6', '#60a5fa', '#93c5fd',
  '#1d4ed8', '#1e40af', '#1e3a8a', '#172554', '#bfdbfe',
];

interface Props {
  slips: SalarySlip[];
}

export function PayrollSalaryPieChart({ slips }: Props) {
  const total = slips.reduce((sum, s) => sum + s.total_pay_piasters, 0);

  const data = slips
    .filter(s => s.total_pay_piasters > 0)
    .map(s => ({
      name: s.employee?.full_name_en?.split(' ')[0] ?? s.employee_id.slice(0, 8),
      value: s.total_pay_piasters,
      pct: total > 0 ? Math.round((s.total_pay_piasters / total) * 100) : 0,
    }));

  if (data.length === 0) {
    return <div className="flex h-48 items-center justify-center text-muted-foreground">No data</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          outerRadius={100}
          label={({ name, pct }: { name: string; pct: number }) => `${name} ${pct}%`}
          labelLine={false}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(v: number) =>
            `EGP ${new Intl.NumberFormat('en-EG', { minimumFractionDigits: 2 }).format(v / 100)}`
          }
        />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}
