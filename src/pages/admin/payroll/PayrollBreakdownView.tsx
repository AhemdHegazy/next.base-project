import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, BarChart3, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { usePayrollBreakdown, usePayrollPeriod } from '@/hooks/usePayroll';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { PayrollCostBarChart } from '@/components/payroll/PayrollCostBarChart';
import { usePayrollArea } from './usePayrollArea';

export default function PayrollBreakdownView() {
  const { periodId } = useParams<{ periodId: string }>();
  const { basePath, Layout } = usePayrollArea();
  const [projectFilter, setProjectFilter] = useState('');

  const { data: period } = usePayrollPeriod(periodId);
  const { data: rows, isLoading, isError } = usePayrollBreakdown(periodId);

  useSetBreadcrumb([
    {
      match: periodId,
      label: period
        ? `${format(parseISO(period.period_start), 'MMM d')} – ${format(parseISO(period.period_end), 'MMM d, yyyy')}`
        : undefined,
    },
  ]);

  const filtered = rows
    ? rows.filter(row => {
        const search = projectFilter.toLowerCase();
        if (!search) return true;
        return (
          row.project_name?.toLowerCase().includes(search) ||
          row.project_code?.toLowerCase().includes(search) ||
          row.client_name?.toLowerCase().includes(search)
        );
      })
    : [];

  const totalPay = filtered.reduce((sum, r) => sum + r.total_pay_piasters, 0);

  return (
    <Layout>
      <div className="space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to={basePath} className="hover:text-foreground">Payroll</Link>
          <span>/</span>
          {period && (
            <>
              <Link to={`${basePath}/${periodId}`} className="hover:text-foreground">
                {format(parseISO(period.period_start), 'MMM d')} –{' '}
                {format(parseISO(period.period_end), 'MMM d, yyyy')}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="text-foreground">Project Breakdown</span>
        </div>

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-7 w-7 text-primary" />
            <div>
              <h1 className="text-2xl font-bold text-foreground">Project Breakdown</h1>
              <p className="text-sm text-muted-foreground">Engineering cost per project</p>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Filter by project or client…"
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
            />
          </div>
        </div>

        {/* Chart */}
        {filtered.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cost by Project</CardTitle>
            </CardHeader>
            <CardContent>
              <PayrollCostBarChart breakdownRows={filtered} />
            </CardContent>
          </Card>
        )}

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-6">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : isError ? (
              <div className="flex items-center justify-center py-16 text-red-500">
                Failed to load breakdown data.
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <BarChart3 className="mb-3 h-10 w-10 opacity-30" />
                <p>No projects found{projectFilter ? ' matching your filter' : ''}.</p>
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
                    {filtered.map((row, i) => (
                      <TableRow key={row.project_id ?? `nb-${i}`} className="hover:bg-muted/50">
                        <TableCell className="font-medium">
                          {row.project_name ?? '— Non-Billable —'}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{row.project_code ?? ''}</TableCell>
                        <TableCell className="text-muted-foreground">{row.client_name ?? ''}</TableCell>
                        <TableCell className="text-right">{formatHours(row.regular_hours)}</TableCell>
                        <TableCell className="text-right">{formatHours(row.overtime_hours)}</TableCell>
                        <TableCell className="text-right">{formatEgpFromPiasters(row.regular_pay_piasters)}</TableCell>
                        <TableCell className="text-right">{formatEgpFromPiasters(row.overtime_pay_piasters)}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatEgpFromPiasters(row.total_pay_piasters)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} className="font-semibold">Grand Total</TableCell>
                      <TableCell className="text-right font-semibold text-primary">
                        {formatEgpFromPiasters(totalPay)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
