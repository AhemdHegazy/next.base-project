import { Link, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

import { formatEgpFromPiasters, formatHours } from '@/utils/money';
import { useDownloadSlipExcel, usePayrollPeriod, usePayrollSlip } from '@/hooks/usePayroll';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { PayrollCostBarChart } from '@/components/payroll/PayrollCostBarChart';
import { usePayrollArea } from './usePayrollArea';

export default function SalarySlipDetail() {
  const { periodId, slipId } = useParams<{ periodId: string; slipId: string }>();
  const { canManage, basePath, Layout } = usePayrollArea();

  const { data: slip, isLoading, isError } = usePayrollSlip(periodId, slipId);
  // Period is needed only to label the `:periodId` breadcrumb crumb —
  // it's already cached from the period page in the normal nav flow.
  const { data: period } = usePayrollPeriod(periodId);
  const downloadMutation = useDownloadSlipExcel();

  useSetBreadcrumb([
    {
      match: periodId,
      label: period
        ? `${format(parseISO(period.period_start), 'MMM d')} – ${format(parseISO(period.period_end), 'MMM d, yyyy')}`
        : undefined,
    },
    {
      match: slipId,
      label: slip?.employee?.display_name ?? slip?.employee?.full_name_en,
    },
  ]);

  if (isLoading) {
    return (
      <Layout>
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-32" />
          <Skeleton className="h-64" />
        </div>
      </Layout>
    );
  }

  if (isError || !slip) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20 text-red-500">
          Failed to load salary slip.
        </div>
      </Layout>
    );
  }

  const employeeName =
    slip.employee?.display_name ?? slip.employee?.full_name_en ?? slip.employee_id;
  const lines = slip.lines ?? [];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to={basePath} className="hover:text-foreground">Payroll</Link>
          <span>/</span>
          <Link to={`${basePath}/${periodId}`} className="hover:text-foreground">Period</Link>
          <span>/</span>
          <span className="text-foreground">{employeeName}</span>
        </div>

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-foreground">{employeeName}</h1>
              {slip.status === 'paid' ? (
                <Badge className="bg-green-100 text-green-800">Paid</Badge>
              ) : (
                <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>
              )}
            </div>
            {slip.employee?.employee_code && (
              <p className="text-sm text-muted-foreground">{slip.employee.employee_code}</p>
            )}
          </div>
          {canManage && (
            <Button
              onClick={() => downloadMutation.mutate({ periodId: periodId!, slipId: slipId! })}
              disabled={downloadMutation.isPending}
            >
              {downloadMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Download Excel
            </Button>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">Hourly Rate</p>
              <p className="mt-1 text-lg font-semibold">
                {formatEgpFromPiasters(slip.hourly_rate_piasters)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">OT Multiplier</p>
              <p className="mt-1 text-lg font-semibold">{slip.overtime_multiplier}×</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">Total Hours</p>
              <p className="mt-1 text-lg font-semibold">
                {formatHours(slip.regular_hours + slip.overtime_hours)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">Total Pay</p>
              <p className="mt-1 text-lg font-semibold text-primary">
                {formatEgpFromPiasters(slip.total_pay_piasters)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Project breakdown table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Project Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {lines.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-muted-foreground">
                No project entries.
              </div>
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Project</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead className="text-right">Regular Hours</TableHead>
                      <TableHead className="text-right">OT Hours</TableHead>
                      <TableHead className="text-right">Regular Pay</TableHead>
                      <TableHead className="text-right">OT Pay</TableHead>
                      <TableHead className="text-right">Total Pay</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map(line => (
                      <TableRow key={line.id} className="hover:bg-muted/50">
                        <TableCell>{line.project_name ?? '— Non-Billable —'}</TableCell>
                        <TableCell className="text-muted-foreground">{line.project_code ?? ''}</TableCell>
                        <TableCell className="text-muted-foreground">{line.client_name ?? ''}</TableCell>
                        <TableCell className="text-right">{formatHours(line.regular_hours)}</TableCell>
                        <TableCell className="text-right">{formatHours(line.overtime_hours)}</TableCell>
                        <TableCell className="text-right">{formatEgpFromPiasters(line.regular_pay_piasters)}</TableCell>
                        <TableCell className="text-right">{formatEgpFromPiasters(line.overtime_pay_piasters)}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatEgpFromPiasters(line.total_pay_piasters)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3} className="font-semibold">Grand Total</TableCell>
                      <TableCell className="text-right font-semibold">{formatHours(slip.regular_hours)}</TableCell>
                      <TableCell className="text-right font-semibold">{formatHours(slip.overtime_hours)}</TableCell>
                      <TableCell className="text-right font-semibold">{formatEgpFromPiasters(slip.regular_pay_piasters)}</TableCell>
                      <TableCell className="text-right font-semibold">{formatEgpFromPiasters(slip.overtime_pay_piasters)}</TableCell>
                      <TableCell className="text-right font-semibold text-primary">
                        {formatEgpFromPiasters(slip.total_pay_piasters)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chart */}
        {lines.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cost by Project</CardTitle>
            </CardHeader>
            <CardContent>
              <PayrollCostBarChart lines={lines} />
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
