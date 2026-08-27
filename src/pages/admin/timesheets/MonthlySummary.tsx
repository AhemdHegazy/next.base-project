/**
 * Phase 2 Task 02-06 — Monthly time-sheet summary report.
 *
 * Path: `/admin/timesheets/summary`
 * Gated by both `time_tracking` AND `reports` feature flags. Disabling
 * `reports` from Settings → Modules hides this page without affecting
 * the rest of Time Tracking.
 *
 * Replicates the customer's existing `25-08 Time Sheets Summary.xlsx`
 * with four tabs:
 *
 *   1. Time Sheet Summary — pivot of (project × employee) hours
 *   2. Summary            — condensed grouping by client + service
 *   3. Project            — one row per project with totals
 *   4. Client             — bar chart of client vs hours + table
 *
 * Excel + PDF export buttons live in the header. Both call the
 * server, which streams the file back through `laravelDownload`.
 */

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';

import { useAuth } from '@/contexts/AuthContext';
import { useMonthlySalaries, useMonthlySummary } from '@/hooks/useTimesheets';
import {
  downloadMonthlySummaryExcel,
  downloadMonthlySummaryPdf,
} from '@/services/timesheetsGateway';
import type { MonthlySalaryRow, MonthlySummaryRow } from '@/types/timesheet';
import { formatDuration } from '@/utils/duration';

/** Money is stored as integer piasters (1 EGP = 100 piasters). */
const formatEgp = (piasters: number): string =>
  (piasters / 100).toLocaleString('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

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
];

export default function MonthlySummaryPage() {
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data: rows = [], isLoading, isError, refetch } = useMonthlySummary(year, month);

  // Async loading flags for the export buttons.
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await downloadMonthlySummaryExcel(year, month);
      toast.success('Excel downloaded.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await downloadMonthlySummaryPdf(year, month);
      toast.success('PDF downloaded.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <AdminLayout title="Monthly summary">
      <div className="space-y-6">
        {isManager && (
          <p className="text-xs text-muted-foreground">
            Showing approved hours on projects you manage, for engineers staffed on those projects.
          </p>
        )}
        {/* Header — month/year picker + export buttons */}
        <Card>
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 sm:max-w-md">
              <div className="space-y-1.5">
                <Label className="text-xs">Year</Label>
                <Select value={String(year)} onValueChange={value => setYear(Number(value))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[year - 2, year - 1, year, year + 1].map(y => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Month</Label>
                <Select value={String(month)} onValueChange={value => setMonth(Number(value))}>
                  <SelectTrigger>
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
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={handleExportExcel}
                disabled={exportingExcel || isLoading || rows.length === 0}
              >
                {exportingExcel ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                )}
                Excel
              </Button>
              <Button
                variant="outline"
                onClick={handleExportPdf}
                disabled={exportingPdf || isLoading || rows.length === 0}
              >
                {exportingPdf ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="mr-2 h-4 w-4" />
                )}
                PDF
              </Button>
              <Button
                variant="outline"
                onClick={() => window.print()}
                disabled={isLoading || rows.length === 0}
                className="hidden sm:inline-flex"
              >
                <Printer className="mr-2 h-4 w-4" />
                Print
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Body */}
        {isLoading ? (
          <SummarySkeleton />
        ) : isError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load the monthly summary</AlertTitle>
            <AlertDescription>
              {' '}
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2"
              >
                Try again
              </button>
              .
            </AlertDescription>
          </Alert>
        ) : rows.length === 0 ? (
          <EmptyState year={year} month={month} />
        ) : (
          <SummaryTabs rows={rows} year={year} month={month} />
        )}
      </div>
    </AdminLayout>
  );
}

// ----------------------------------------------------------------
// Tabs container
// ----------------------------------------------------------------

function SummaryTabs({ rows, year, month }: { rows: MonthlySummaryRow[]; year: number; month: number }) {
  const { user } = useAuth();
  // Literal role on purpose: managers reach this report at
  // /manager/timesheets/summary and are admin-equivalent elsewhere, but no
  // pay figures are shown anywhere in Time Tracking. The backing endpoint
  // (`viewAnySalary`) enforces the same rule.
  const canSeePayroll = user?.role === 'admin';

  return (
    <Tabs defaultValue="timesheet-summary" className="space-y-4">
      <TabsList className="flex-wrap">
        <TabsTrigger value="timesheet-summary">Time Sheet Summary</TabsTrigger>
        <TabsTrigger value="summary">Summary</TabsTrigger>
        <TabsTrigger value="project">Project</TabsTrigger>
        <TabsTrigger value="client">Client</TabsTrigger>
        {canSeePayroll && <TabsTrigger value="payroll">Payroll preview</TabsTrigger>}
      </TabsList>

      <TabsContent value="timesheet-summary">
        <TimeSheetSummaryTab rows={rows} year={year} month={month} />
      </TabsContent>
      <TabsContent value="summary">
        <SummaryTab rows={rows} />
      </TabsContent>
      <TabsContent value="project">
        <ProjectTab rows={rows} />
      </TabsContent>
      <TabsContent value="client">
        <ClientTab rows={rows} />
      </TabsContent>
      {canSeePayroll && (
        <TabsContent value="payroll">
          <PayrollPreviewTab year={year} month={month} />
        </TabsContent>
      )}
    </Tabs>
  );
}

// ----------------------------------------------------------------
// Tab 5 — Payroll preview (per-employee regular + OT pay)
// ----------------------------------------------------------------

/**
 * Per-employee pay preview for the selected month: regular_pay = hours × rate,
 * overtime_pay = OT hours × rate × overtime_multiplier. Reads from approved
 * timesheets only (matches the rest of the report).
 *
 * Pagination is intentionally skipped: this is an aggregation report bounded
 * by the company's headcount (typically <30). Falls under the CLAUDE.md
 * "aggregation reports" exemption from the mandatory pagination rule.
 */
function PayrollPreviewTab({ year, month }: { year: number; month: number }) {
  const { data: rows = [], isLoading, isError, refetch } = useMonthlySalaries(year, month);

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Couldn't load payroll preview</AlertTitle>
        <AlertDescription>
          {' '}
          <button
            type="button"
            onClick={() => refetch()}
            className="underline underline-offset-2"
          >
            Try again
          </button>
          .
        </AlertDescription>
      </Alert>
    );
  }
  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          No approved timesheets — nothing to pay yet.
        </CardContent>
      </Card>
    );
  }

  const totals = rows.reduce(
    (acc, row) => ({
      regularHours: acc.regularHours + row.regular_hours,
      overtimeHours: acc.overtimeHours + row.overtime_hours,
      regularPay: acc.regularPay + row.regular_pay_piasters,
      overtimePay: acc.overtimePay + row.overtime_pay_piasters,
      totalPay: acc.totalPay + row.total_pay_piasters,
    }),
    { regularHours: 0, overtimeHours: 0, regularPay: 0, overtimePay: 0, totalPay: 0 },
  );

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead className="text-right">Reg. hours</TableHead>
              <TableHead className="text-right">OT hours</TableHead>
              <TableHead className="text-right">Hourly rate</TableHead>
              <TableHead className="text-right">Reg. pay</TableHead>
              <TableHead className="text-right">OT pay</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row: MonthlySalaryRow) => (
              <TableRow key={row.employee_id}>
                <TableCell className="font-medium">{row.employee_name}</TableCell>
                <TableCell className="text-right font-mono">
                  {formatDuration(row.regular_hours)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatDuration(row.overtime_hours)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatEgp(row.hourly_rate_piasters)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatEgp(row.regular_pay_piasters)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatEgp(row.overtime_pay_piasters)}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatEgp(row.total_pay_piasters)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatDuration(totals.regularHours)}
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatDuration(totals.overtimeHours)}
              </TableCell>
              <TableCell />
              <TableCell className="text-right font-mono font-semibold">
                {formatEgp(totals.regularPay)}
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatEgp(totals.overtimePay)}
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatEgp(totals.totalPay)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------
// Tab 1 — Time Sheet Summary (the main pivot)
// ----------------------------------------------------------------

function TimeSheetSummaryTab({
  rows,
  year,
  month,
}: {
  rows: MonthlySummaryRow[];
  year: number;
  month: number;
}) {
  // Pivot the flat rows into one row per project with a column per employee.
  const { projects, employees, totals } = useMemo(() => {
    const employeeSet = new Set<string>();
    const projectMap = new Map<string, ProjectRow>();

    for (const row of rows) {
      employeeSet.add(row.employee_name);

      const key = row.project_id ?? '__nbp__';
      if (!projectMap.has(key)) {
        projectMap.set(key, {
          id: key,
          code: row.project_code ?? '—',
          name: row.project_name ?? '—',
          client_name: row.client_name ?? '—',
          service_name: row.service_name ?? '—',
          totalHours: 0,
          totalOvertime: 0,
          engineerCount: 0,
          hoursByEmployee: {},
        });
      }
      const project = projectMap.get(key)!;
      project.totalHours += row.total_hours;
      project.totalOvertime += row.total_overtime;
      if (!(row.employee_name in project.hoursByEmployee)) {
        project.engineerCount += 1;
      }
      project.hoursByEmployee[row.employee_name] =
        (project.hoursByEmployee[row.employee_name] ?? 0) + row.total_hours;
    }

    const employees = Array.from(employeeSet).sort((a, b) => a.localeCompare(b));
    const projects = Array.from(projectMap.values()).sort((a, b) => a.code.localeCompare(b.code));

    const totals = {
      hours: rows.reduce((sum, r) => sum + r.total_hours, 0),
      overtime: rows.reduce((sum, r) => sum + r.total_overtime, 0),
      perEmployee: Object.fromEntries(
        employees.map(e => [
          e,
          rows.filter(r => r.employee_name === e).reduce((sum, r) => sum + r.total_hours, 0),
        ]),
      ),
    };

    return { projects, employees, totals };
  }, [rows]);

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table className="min-w-[900px] text-xs">
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 bg-card">Year</TableHead>
              <TableHead>Month</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Code</TableHead>
              <TableHead className="text-right">Hours</TableHead>
              <TableHead className="text-right">Eng.</TableHead>
              <TableHead className="text-right">OT</TableHead>
              {employees.map(employee => (
                <TableHead key={employee} className="text-right">
                  {employee}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map(project => (
              <TableRow key={project.id}>
                <TableCell className="sticky left-0 z-10 bg-card">{year}</TableCell>
                <TableCell>{month}</TableCell>
                <TableCell>{project.client_name}</TableCell>
                <TableCell>{project.service_name}</TableCell>
                <TableCell className="font-medium">{project.name}</TableCell>
                <TableCell className="font-mono text-[11px]">{project.code}</TableCell>
                <TableCell className="text-right font-mono">{formatDuration(project.totalHours)}</TableCell>
                <TableCell className="text-right">{project.engineerCount}</TableCell>
                <TableCell className="text-right font-mono">{formatDuration(project.totalOvertime)}</TableCell>
                {employees.map(employee => {
                  const value = project.hoursByEmployee[employee] ?? 0;
                  return (
                    <TableCell key={employee} className="text-right font-mono">
                      {value > 0 ? formatDuration(value) : ''}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={6} className="sticky left-0 z-10 text-right font-semibold">
                Grand Total
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatDuration(totals.hours)}
              </TableCell>
              <TableCell className="text-right" />
              <TableCell className="text-right font-mono font-semibold">
                {formatDuration(totals.overtime)}
              </TableCell>
              {employees.map(employee => (
                <TableCell key={employee} className="text-right font-mono font-semibold">
                  {formatDuration(totals.perEmployee[employee] ?? 0)}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}

interface ProjectRow {
  id: string;
  code: string;
  name: string;
  client_name: string;
  service_name: string;
  totalHours: number;
  totalOvertime: number;
  engineerCount: number;
  hoursByEmployee: Record<string, number>;
}

// ----------------------------------------------------------------
// Tab 2 — Summary (condensed: client + service)
// ----------------------------------------------------------------

function SummaryTab({ rows }: { rows: MonthlySummaryRow[] }) {
  const grouped = useMemo(() => {
    const map = new Map<string, { client: string; service: string; hours: number; engineers: Set<string>; projects: Set<string>; overtime: number }>();
    for (const row of rows) {
      const key = `${row.client_name ?? '—'}|${row.service_name ?? '—'}`;
      if (!map.has(key)) {
        map.set(key, {
          client: row.client_name ?? '—',
          service: row.service_name ?? '—',
          hours: 0,
          overtime: 0,
          engineers: new Set(),
          projects: new Set(),
        });
      }
      const entry = map.get(key)!;
      entry.hours += row.total_hours;
      entry.overtime += row.total_overtime;
      entry.engineers.add(row.employee_name);
      if (row.project_id) entry.projects.add(row.project_id);
    }
    return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
  }, [rows]);

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Service</TableHead>
              <TableHead className="text-right">Projects</TableHead>
              <TableHead className="text-right">Engineers</TableHead>
              <TableHead className="text-right">Hours</TableHead>
              <TableHead className="text-right">Overtime</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grouped.map((row, i) => (
              <TableRow key={i}>
                <TableCell className="font-medium">{row.client}</TableCell>
                <TableCell>
                  <Badge variant="outline">{row.service}</Badge>
                </TableCell>
                <TableCell className="text-right">{row.projects.size}</TableCell>
                <TableCell className="text-right">{row.engineers.size}</TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatDuration(row.hours)}
                </TableCell>
                <TableCell className="text-right font-mono">{formatDuration(row.overtime)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------
// Tab 3 — Project (one row per project)
// ----------------------------------------------------------------

function ProjectTab({ rows }: { rows: MonthlySummaryRow[] }) {
  const projects = useMemo(() => {
    const map = new Map<string, { code: string; name: string; client: string; service: string; hours: number; overtime: number; engineers: Set<string> }>();
    for (const row of rows) {
      const key = row.project_id ?? '—';
      if (!map.has(key)) {
        map.set(key, {
          code: row.project_code ?? '—',
          name: row.project_name ?? '—',
          client: row.client_name ?? '—',
          service: row.service_name ?? '—',
          hours: 0,
          overtime: 0,
          engineers: new Set(),
        });
      }
      const entry = map.get(key)!;
      entry.hours += row.total_hours;
      entry.overtime += row.total_overtime;
      entry.engineers.add(row.employee_name);
    }
    return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
  }, [rows]);

  const grandTotal = projects.reduce((sum, p) => sum + p.hours, 0);

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Service</TableHead>
              <TableHead className="text-right">Engineers</TableHead>
              <TableHead className="text-right">Hours</TableHead>
              <TableHead className="text-right">% of total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((p, i) => (
              <TableRow key={i}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="font-mono text-xs">{p.code}</TableCell>
                <TableCell>{p.client}</TableCell>
                <TableCell className="text-muted-foreground">{p.service}</TableCell>
                <TableCell className="text-right">{p.engineers.size}</TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatDuration(p.hours)}
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {grandTotal > 0 ? ((p.hours / grandTotal) * 100).toFixed(1) : '0.0'}%
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={5} className="text-right font-semibold">
                Grand Total
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatDuration(grandTotal)}
              </TableCell>
              <TableCell className="text-right text-xs text-muted-foreground">100%</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------
// Tab 4 — Client (bar chart + table)
// ----------------------------------------------------------------

function ClientTab({ rows }: { rows: MonthlySummaryRow[] }) {
  const clients = useMemo(() => {
    const map = new Map<string, { client: string; hours: number; projects: Set<string>; engineers: Set<string> }>();
    for (const row of rows) {
      const client = row.client_name ?? '—';
      if (!map.has(client)) {
        map.set(client, { client, hours: 0, projects: new Set(), engineers: new Set() });
      }
      const entry = map.get(client)!;
      entry.hours += row.total_hours;
      if (row.project_id) entry.projects.add(row.project_id);
      entry.engineers.add(row.employee_name);
    }
    return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
  }, [rows]);

  const grandTotal = clients.reduce((sum, c) => sum + c.hours, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 text-sm font-medium text-foreground">Hours per client</h3>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={clients} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
              <XAxis dataKey="client" stroke="#6b7280" fontSize={11} />
              <YAxis stroke="#6b7280" fontSize={11} />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  borderColor: 'hsl(var(--border))',
                  fontSize: 12,
                }}
                formatter={(value: number) => [formatDuration(value), 'Hours']}
              />
              <Bar dataKey="hours" fill="#1e3a5f" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead className="text-right">Projects</TableHead>
                <TableHead className="text-right">Engineers</TableHead>
                <TableHead className="text-right">Hours</TableHead>
                <TableHead className="text-right">% of total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((c, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{c.client}</TableCell>
                  <TableCell className="text-right">{c.projects.size}</TableCell>
                  <TableCell className="text-right">{c.engineers.size}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">
                    {formatDuration(c.hours)}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {grandTotal > 0 ? ((c.hours / grandTotal) * 100).toFixed(1) : '0.0'}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3} className="text-right font-semibold">
                  Grand Total
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatDuration(grandTotal)}
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">100%</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------
// Loading + empty
// ----------------------------------------------------------------

function SummarySkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-96" />
      <Skeleton className="h-80 w-full" />
    </div>
  );
}

function EmptyState({ year, month }: { year: number; month: number }) {
  const monthName = MONTHS.find(m => m.value === month)?.label ?? '';
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <Download className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <div>
          <h3 className="text-base font-medium text-foreground">
            No approved timesheets in {monthName} {year}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Only approved timesheets show up in the summary. Approve some from{' '}
            <a href="/admin/timesheets" className="underline underline-offset-2">
              the review queue
            </a>{' '}
            and they'll appear here.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
