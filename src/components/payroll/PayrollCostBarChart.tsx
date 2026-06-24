import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PayrollBreakdownRow, SalarySlipLine } from '@/types/payroll';

interface Props {
  lines?: SalarySlipLine[];
  breakdownRows?: PayrollBreakdownRow[];
}

export function PayrollCostBarChart({ lines, breakdownRows }: Props) {
  const source = breakdownRows ?? lines ?? [];

  const data = source
    .filter(r => r.total_pay_piasters > 0)
    .map(r => ({
      name: r.project_code ?? r.project_name?.slice(0, 12) ?? 'N/A',
      'Total Pay (EGP)': Math.round(r.total_pay_piasters / 100),
    }));

  if (data.length === 0) {
    return <div className="flex h-48 items-center justify-center text-muted-foreground">No data</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip
          formatter={(v: number) =>
            `EGP ${new Intl.NumberFormat('en-EG', { minimumFractionDigits: 2 }).format(v)}`
          }
        />
        <Bar dataKey="Total Pay (EGP)" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
