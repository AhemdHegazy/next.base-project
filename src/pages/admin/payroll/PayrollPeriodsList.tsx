import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CalendarDays, Download, Loader2, Plus, Trash2 } from 'lucide-react';

import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { formatEgpFromPiasters } from '@/utils/money';
import {
  useDeletePayrollPeriod,
  useDownloadBulkExcel,
  usePayrollPeriods,
} from '@/hooks/usePayroll';
import type { PayrollPeriod } from '@/types/payroll';
import { GeneratePayrollDialog } from './GeneratePayrollDialog';
import { PayrollTrendLineChart } from '@/components/payroll/PayrollTrendLineChart';
import { usePayrollArea } from './usePayrollArea';

function statusBadge(status: PayrollPeriod['status']) {
  return status === 'paid' ? (
    <Badge className="bg-green-100 text-green-800">Paid</Badge>
  ) : (
    <Badge className="bg-blue-100 text-blue-800">Generated</Badge>
  );
}

export default function PayrollPeriodsList() {
  const navigate = useNavigate();
  const { canGenerate, canManage, basePath, Layout } = usePayrollArea();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data, isLoading, isError } = usePayrollPeriods({ year, page, per_page: perPage });
  const deleteMutation = useDeletePayrollPeriod();
  const downloadMutation = useDownloadBulkExcel();

  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  function handleDelete() {
    if (!deletingId) return;
    deleteMutation.mutate(deletingId, { onSuccess: () => setDeletingId(null) });
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <CalendarDays className="h-7 w-7 text-primary" />
            <div>
              <h1 className="text-2xl font-bold text-foreground">Payroll</h1>
              <p className="text-sm text-muted-foreground">Monthly salary periods</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(year)} onValueChange={v => { setYear(Number(v)); setPage(1); }}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canGenerate && (
              <Button onClick={() => setGenerateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Generate Payroll
              </Button>
            )}
          </div>
        </div>

        {/* Trend chart if enough periods */}
        {data && data.data.length >= 2 && (
          <Card>
            <CardContent className="pt-4">
              <PayrollTrendLineChart periods={data.data} />
            </CardContent>
          </Card>
        )}

        {/* Periods table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-6">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : isError ? (
              <div className="flex items-center justify-center py-16 text-red-500">
                Failed to load payroll periods.
              </div>
            ) : !data || data.data.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <CalendarDays className="mb-3 h-10 w-10 opacity-30" />
                <p className="font-medium">No payroll periods for {year}</p>
                <p className="text-sm">
                  {canGenerate
                    ? 'Click "Generate Payroll" to create one.'
                    : 'No periods have been generated yet.'}
                </p>
              </div>
            ) : (
              <>
                <div className="scrollbar-thin overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Period Start</TableHead>
                        <TableHead>Period End</TableHead>
                        <TableHead>Pay Day</TableHead>
                        <TableHead className="text-right">Employees</TableHead>
                        <TableHead className="text-right">Total Pay</TableHead>
                        <TableHead>Status</TableHead>
                        {canManage && <TableHead className="text-right">Actions</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.data.map(period => (
                        <TableRow
                          key={period.id}
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => navigate(`${basePath}/${period.id}`)}
                        >
                          <TableCell className="font-medium">
                            {format(parseISO(period.period_start), 'MMM d, yyyy')}
                          </TableCell>
                          <TableCell>
                            {format(parseISO(period.period_end), 'MMM d, yyyy')}
                          </TableCell>
                          <TableCell>{period.payday}</TableCell>
                          <TableCell className="text-right">
                            {period.slips_count ?? '—'}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatEgpFromPiasters(period.slips_sum_total_pay_piasters ?? null)}
                          </TableCell>
                          <TableCell>{statusBadge(period.status)}</TableCell>
                          {canManage && (
                            <TableCell className="text-right">
                              <div
                                className="flex justify-end gap-1"
                                onClick={e => e.stopPropagation()}
                              >
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Download bulk Excel"
                                  disabled={downloadMutation.isPending}
                                  onClick={() => downloadMutation.mutate({ periodId: period.id })}
                                >
                                  {downloadMutation.isPending ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Download className="h-4 w-4" />
                                  )}
                                </Button>
                                {period.status !== 'paid' && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Delete period"
                                    className="text-red-500 hover:text-red-700"
                                    onClick={() => setDeletingId(period.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="border-t px-4 py-3">
                  <DataTablePagination
                    page={data.meta.page}
                    perPage={data.meta.per_page}
                    total={data.meta.total}
                    totalPages={data.meta.last_page}
                    onPageChange={setPage}
                    onPerPageChange={v => { setPerPage(v); setPage(1); }}
                    disabled={isLoading}
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <GeneratePayrollDialog open={generateOpen} onOpenChange={setGenerateOpen} />

      <AlertDialog
        open={!!deletingId}
        dismissible={!deleteMutation.isPending}
        onOpenChange={open => !open && setDeletingId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete payroll period?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the period and all salary slips. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
