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

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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
  const [month, setMonth] = useState(currentMonth());
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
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
                variant={mode === 'month' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8"
                onClick={() => setMode('month')}
              >
                Month
              </Button>
              <Button
                variant={mode === 'range' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8"
                onClick={() => setMode('range')}
              >
                Custom range
              </Button>
            </div>

            {mode === 'month' ? (
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="salary-month">
                  Month
                </label>
                <Input
                  id="salary-month"
                  type="month"
                  value={month}
                  onChange={e => setMonth(e.target.value)}
                  className="h-9 w-[180px]"
                />
              </div>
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
