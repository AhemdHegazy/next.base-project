/**
 * Employee profile → Salary tab (FEAT-003).
 *
 * Read-only "mini payroll" preview: the employee's salary computed from
 * their approved timesheet entries over a chosen month or custom date
 * range, using the SAME calculation the real payroll run uses
 * (PayrollService::computeEmployeeSalary). Viewing it creates NO
 * PayrollPeriod / SalarySlip rows.
 *
 * Gated in EmployeeDetail by `payroll.view_employee`. Adding a slip for
 * this employee requires `payroll.create` or `payroll.create_single`.
 *
 * Pagination: intentionally none. This is an aggregation report (one
 * employee's per-project salary breakdown, bounded by their project count),
 * which CLAUDE.md exempts from the DataTablePagination rule.
 */
import { useMemo, useState } from 'react';
import { CalendarRange, Plus, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useGeneratePayroll, useEmployeeSalaryPreview } from '@/hooks/usePayroll';
import { usePermission } from '@/hooks/usePermission';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatEgpFromPiasters, formatHours } from '@/utils/money';
import type { EmployeeSalaryPreviewParams } from '@/types/payroll';

type Mode = 'month' | 'range';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;

function currentMonth(): string {
  const now = new Date();
  return formatYearMonth(now.getFullYear(), now.getMonth() + 1);
}

function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function parseYearMonth(ym: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}

function yearOptions(selectedYear: number): number[] {
  const currentYear = new Date().getFullYear();
  const start = Math.min(currentYear - 4, selectedYear);
  const end = Math.max(currentYear, selectedYear);
  const years: number[] = [];
  for (let y = end; y >= start; y -= 1) years.push(y);
  return years;
}

function monthBounds(ym: string): { start: string; end: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const last = new Date(year, month, 0).getDate();
  return {
    start: `${ym}-01`,
    end: `${ym}-${String(last).padStart(2, '0')}`,
  };
}

export function SalaryTab({ employeeId }: { employeeId: string }) {
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(currentMonth);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const { year: selectedYear, month: selectedMonth } = parseYearMonth(month);
  const canCreateSlip =
    usePermission('payroll.create') || usePermission('payroll.create_single');
  const generateMutation = useGeneratePayroll();

  const params = useMemo<EmployeeSalaryPreviewParams>(
    () =>
      mode === 'month'
        ? { month }
        : { date_from: dateFrom || undefined, date_to: dateTo || undefined },
    [mode, month, dateFrom, dateTo],
  );

  const rangeIncomplete = mode === 'range' && (!dateFrom || !dateTo);

  const { data, isLoading, isError, refetch, isFetching } = useEmployeeSalaryPreview(
    employeeId,
    params,
  );

  const hasData = !!data && (data.lines.length > 0 || data.total_pay_piasters > 0);

  return (
    <div className="space-y-4">
      {/* Period picker */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex items-center rounded-md border p-0.5">
              <Button
                type="button"
                variant={mode === 'month' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-10 px-3"
                onClick={() => setMode('month')}
              >
                Month
              </Button>
              <Button
                type="button"
                variant={mode === 'range' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-10 px-3"
                onClick={() => setMode('range')}
              >
                Custom range
              </Button>
            </div>

            {mode === 'month' ? (
              <fieldset className="flex flex-wrap items-end gap-3 border-0 p-0">
                <legend className="sr-only">Payroll month</legend>
                <div className="space-y-1.5">
                  <Label htmlFor="salary-month" className="text-xs text-muted-foreground">
                    Month
                  </Label>
                  <Select
                    value={String(selectedMonth)}
                    onValueChange={value => setMonth(formatYearMonth(selectedYear, Number(value)))}
                  >
                    <SelectTrigger
                      id="salary-month"
                      aria-label="Month"
                      className="h-10 min-h-10 w-[10.5rem]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS.map(m => (
                        <SelectItem key={m.value} value={String(m.value)}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="salary-year" className="text-xs text-muted-foreground">
                    Year
                  </Label>
                  <Select
                    value={String(selectedYear)}
                    onValueChange={value => setMonth(formatYearMonth(Number(value), selectedMonth))}
                  >
                    <SelectTrigger
                      id="salary-year"
                      aria-label="Year"
                      className="h-10 min-h-10 w-[7rem]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions(selectedYear).map(y => (
                        <SelectItem key={y} value={String(y)}>
                          {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </fieldset>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground" htmlFor="salary-from">
                    From
                  </label>
                  <Input
                    id="salary-from"
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={e => setDateFrom(e.target.value)}
                    className="h-9 w-[160px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground" htmlFor="salary-to">
                    To
                  </label>
                  <Input
                    id="salary-to"
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={e => setDateTo(e.target.value)}
                    className="h-9 w-[160px]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="text-xs text-muted-foreground">
              Read-only preview — does not create a payroll slip.
            </p>
            {canCreateSlip && mode === 'month' && (
              <Button
                size="sm"
                variant="outline"
                disabled={generateMutation.isPending || !monthBounds(month)}
                onClick={() => {
                  const bounds = monthBounds(month);
                  if (!bounds) return;
                  generateMutation.mutate({
                    period_start: bounds.start,
                    period_end: bounds.end,
                    employee_ids: [employeeId],
                  });
                }}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                {generateMutation.isPending ? 'Adding slip…' : 'Add salary slip for this month'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      {rangeIncomplete ? (
        <EmptyHint icon={CalendarRange} message="Pick a start and end date to preview salary." />
      ) : isLoading ? (
        <ResultsSkeleton />
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="text-sm text-muted-foreground">Couldn't load the salary preview.</p>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !hasData ? (
        <EmptyHint
          icon={Wallet}
          message="No approved timesheet hours for this employee in the selected period."
        />
      ) : (
        <div className={cn('space-y-4', isFetching && 'opacity-70 transition-opacity')}>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              label="Regular"
              hours={formatHours(data!.regular_hours)}
              amount={formatEgpFromPiasters(data!.regular_pay_piasters)}
            />
            <SummaryCard
              label={`Overtime (×${data!.overtime_multiplier})`}
              hours={formatHours(data!.overtime_hours)}
              amount={formatEgpFromPiasters(data!.overtime_pay_piasters)}
            />
            <SummaryCard
              label="Hourly rate"
              amount={formatEgpFromPiasters(data!.hourly_rate_piasters)}
            />
            <SummaryCard
              label="Total pay"
              amount={formatEgpFromPiasters(data!.total_pay_piasters)}
              emphasis
            />
          </div>

          {/* Per-project breakdown */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Breakdown by project</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead className="text-right">Regular</TableHead>
                    <TableHead className="text-right">Overtime</TableHead>
                    <TableHead className="text-right">Total pay</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.lines.map((line, i) => (
                    <TableRow key={line.project_id ?? `unassigned-${i}`}>
                      <TableCell>
                        <div className="font-medium">{line.project_name ?? 'Unassigned'}</div>
                        {line.project_code && (
                          <div className="font-mono text-xs text-muted-foreground">
                            {line.project_code}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {line.client_name ?? '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatHours(line.regular_hours)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatHours(line.overtime_hours)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatEgpFromPiasters(line.total_pay_piasters)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  hours,
  amount,
  emphasis,
}: {
  label: string;
  hours?: string;
  amount: string;
  emphasis?: boolean;
}) {
  return (
    <Card className={cn(emphasis && 'border-primary/40 bg-primary/5')}>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn('mt-1 text-lg font-semibold tabular-nums', emphasis && 'text-primary')}>
          {amount}
        </div>
        {hours && <div className="text-xs text-muted-foreground tabular-nums">{hours}</div>}
      </CardContent>
    </Card>
  );
}

function EmptyHint({
  icon: Icon,
  message,
}: {
  icon: typeof Wallet;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <Icon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
