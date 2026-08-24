import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SalarySlip } from '@/types/payroll';
import { formatHours } from '@/utils/money';

interface Props {
  slips: SalarySlip[];
}

export function PayrollHoursBarChart({ slips }: Props) {
  const data = slips.map(slip => ({
    name: slip.employee?.full_name_en?.split(' ')[0] ?? slip.employee_id.slice(0, 8),
    'Regular Hours': Math.round((slip.regular_hours + Number.EPSILON) * 10) / 10,
    'Overtime Hours': Math.round((slip.overtime_hours + Number.EPSILON) * 10) / 10,
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} unit="h" />
        <Tooltip formatter={(v: number) => formatHours(v)} />
        <Legend />
        <Bar dataKey="Regular Hours" fill="#2563eb" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Overtime Hours" fill="#f59e0b" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
