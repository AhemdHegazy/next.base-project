/**
 * Admin / Manager Leave Requests — the all-requests browser.
 *
 * Routes: /admin/leave and /manager/leave (same component; the backend
 * scopes managers to their direct reports automatically, so no
 * client-side scoping is needed here).
 *
 * - Filters: status, leave type, year (current ± 3), and a from/to date
 *   range. Every filter change resets to page 1.
 * - Row click opens the request detail via the role-aware area prefix.
 * - Admins get an "Export Excel" button that streams the current filter
 *   set through the gateway's `exportLeaveRequestsExcel` (direct gateway
 *   call is allowed for downloads, mirroring the payroll export buttons).
 * - Standard skeleton / empty / error states + DataTablePagination +
 *   stacked cards at the mobile breakpoint.
 */

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Download, Inbox, Loader2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DatePickerInput } from '@/components/ui/date-picker-input';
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
import { cn } from '@/lib/utils';

import { useLeaveRequestsList, useLeaveTypes } from '@/hooks/useLeave';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
// Direct gateway call is allowed here only because it's a file download —
// mirrors the existing Excel export buttons (payroll, timesheets).
import { exportLeaveRequestsExcel } from '@/services/leaveGateway';
import { apiErrorMessage, LaravelApiError } from '@/integrations/laravel/client';
import { triggerBlobDownload } from '@/utils/downloadFile';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveRequest,
  type LeaveRequestListParams,
  type LeaveRequestStatus,
} from '@/types/leave';

const CURRENT_YEAR = new Date().getFullYear();
/** Current year ± 3, newest first. */
const YEAR_OPTIONS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR + 3 - i);

function errorText(error: unknown, fallback: string): string {
  if (error instanceof LaravelApiError) return error.message;
  return apiErrorMessage(error, fallback);
}

function formatLeaveDates(request: LeaveRequest): string {
  const start = format(parseISO(request.start_date), 'MMM d, yyyy');
  const end = format(parseISO(request.end_date), 'MMM d, yyyy');
  return start === end ? start : `${start} – ${end}`;
}

export default function AdminLeaveRequestsPage() {
  const navigate = useNavigate();
  const { area } = useAreaPath();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  // Filter + pagination state
  const [status, setStatus] = useState<LeaveRequestStatus | 'all'>('all');
  const [leaveTypeId, setLeaveTypeId] = useState<string>('all');
  const [year, setYear] = useState<string>('all');
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const params = useMemo<LeaveRequestListParams>(
    () => ({
      status: status === 'all' ? undefined : status,
      leave_type_id: leaveTypeId === 'all' ? undefined : leaveTypeId,
      year: year === 'all' ? undefined : Number(year),
      from: from ? format(from, 'yyyy-MM-dd') : undefined,
      to: to ? format(to, 'yyyy-MM-dd') : undefined,
      page,
      per_page: perPage,
    }),
    [status, leaveTypeId, year, from, to, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useLeaveRequestsList(params);
  const { data: leaveTypes } = useLeaveTypes();

  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await exportLeaveRequestsExcel({
        status: status === 'all' ? undefined : status,
        leave_type_id: leaveTypeId === 'all' ? undefined : leaveTypeId,
        year: year === 'all' ? undefined : Number(year),
        from: from ? format(from, 'yyyy-MM-dd') : undefined,
        to: to ? format(to, 'yyyy-MM-dd') : undefined,
      });
      triggerBlobDownload(blob, filename || 'leave-requests.xlsx');
      toast.success('Leave requests exported.');
    } catch (error) {
      toast.error(errorText(error, 'Failed to export leave requests.'));
    } finally {
      setExporting(false);
    }
  };

  const requests = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;
  const filtered = Boolean(
    status !== 'all' || leaveTypeId !== 'all' || year !== 'all' || from || to,
  );

  const viewRequest = (request: LeaveRequest) =>
    navigate(area(`/leave/requests/${request.id}`));

  return (
    <AdminLayout title="Leave Requests">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? 'Loading…'
              : `${total} ${total === 1 ? 'request' : 'requests'} total`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link to={area('/leave/approvals')}>
                <Inbox className="mr-2 h-4 w-4" />
                Approvals inbox
              </Link>
            </Button>
            {isAdmin && (
              <Button variant="outline" onClick={handleExport} disabled={exporting}>
                {exporting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                Export Excel
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Select
                value={status}
                onValueChange={value => {
                  setStatus(value as LeaveRequestStatus | 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Filter by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {(Object.keys(LEAVE_STATUS_LABELS) as LeaveRequestStatus[]).map(value => (
                    <SelectItem key={value} value={value}>
                      {LEAVE_STATUS_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={leaveTypeId}
                onValueChange={value => {
                  setLeaveTypeId(value);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Filter by leave type">
                  <SelectValue placeholder="All leave types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All leave types</SelectItem>
                  {(leaveTypes ?? []).map(type => (
                    <SelectItem key={type.id} value={type.id}>
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: type.color }}
                          aria-hidden="true"
                        />
                        {type.name_en}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={year}
                onValueChange={value => {
                  setYear(value);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Filter by year">
                  <SelectValue placeholder="All years" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All years</SelectItem>
                  {YEAR_OPTIONS.map(option => (
                    <SelectItem key={option} value={String(option)}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <DatePickerInput
                value={from}
                onChange={date => {
                  setFrom(date ?? null);
                  setPage(1);
                }}
                placeholder="From date"
                maxDate={to ?? undefined}
              />

              <DatePickerInput
                value={to}
                onChange={date => {
                  setTo(date ?? null);
                  setPage(1);
                }}
                placeholder="To date"
                minDate={from ?? undefined}
              />
            </div>

            {(from || to) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFrom(null);
                  setTo(null);
                  setPage(1);
                }}
              >
                Clear date range
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : requests.length === 0 ? (
              <EmptyState filtered={filtered} />
            ) : (
              <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <Table className="hidden md:table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Request #</TableHead>
                      <TableHead>Employee</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead className="text-right">Days</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Reviewer</TableHead>
                      <TableHead>Submitted</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map(request => (
                      <TableRow
                        key={request.id}
                        className="cursor-pointer"
                        onClick={() => viewRequest(request)}
                      >
                        <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                          {request.request_number}
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <div className="font-medium">
                              {request.employee?.display_name ?? '—'}
                            </div>
                            <div className="font-mono text-xs text-muted-foreground">
                              {request.employee?.employee_code ?? ''}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <LeaveTypeCell request={request} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatLeaveDates(request)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {request.total_days}
                        </TableCell>
                        <TableCell>
                          <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                            {LEAVE_STATUS_LABELS[request.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {request.reviewer?.name ?? '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {request.created_at
                            ? format(parseISO(request.created_at), 'MMM d, yyyy')
                            : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {requests.map(request => (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => viewRequest(request)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium">
                            {request.employee?.display_name ?? '—'}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {request.request_number}
                          </div>
                        </div>
                        <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                          {LEAVE_STATUS_LABELS[request.status]}
                        </Badge>
                      </div>
                      <div className="mt-3 space-y-1 text-sm">
                        <div className="flex items-center gap-2">
                          <LeaveTypeCell request={request} />
                          <span className="text-muted-foreground">
                            · {request.total_days}{' '}
                            {request.total_days === 1 ? 'day' : 'days'}
                          </span>
                        </div>
                        <div className="text-muted-foreground">{formatLeaveDates(request)}</div>
                        <div className="text-xs text-muted-foreground">
                          {request.reviewer?.name
                            ? `Reviewed by ${request.reviewer.name} · `
                            : ''}
                          Submitted{' '}
                          {request.created_at
                            ? format(parseISO(request.created_at), 'MMM d, yyyy')
                            : '—'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Pagination footer */}
                <DataTablePagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPerPageChange={setPerPage}
                  itemLabel={{ singular: 'request', plural: 'requests' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

function LeaveTypeCell({ request }: { request: LeaveRequest }) {
  if (!request.leave_type) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: request.leave_type.color }}
        aria-hidden="true"
      />
      <span className="whitespace-nowrap">{request.leave_type.name_en}</span>
    </span>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load leave requests. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <CalendarDays className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">
          {filtered ? 'No requests match your filters' : 'No leave requests yet'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? 'Try clearing one of the filters above.'
            : 'Requests submitted by employees will appear here.'}
        </p>
      </div>
    </div>
  );
}
