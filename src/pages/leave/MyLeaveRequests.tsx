/**
 * Leave module — "My leave requests" list (`/leave/requests`).
 *
 * - Status / leave type / year filters (any change resets to page 1)
 * - Desktop table + mobile stacked cards, row click → request detail
 * - Server-side pagination via <DataTablePagination>
 * - Local skeleton / empty / error states
 *
 * The backend scopes the list to the signed-in employee for engineers,
 * so this page never needs an employee filter.
 */

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CalendarDays, Plus } from 'lucide-react';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { UserLayout } from '@/components/layout/UserLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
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
import { cn } from '@/lib/utils';

import { useAuth } from '@/contexts/AuthContext';
import { useLeaveRequestsList, useLeaveTypes } from '@/hooks/useLeave';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveRequest,
  type LeaveRequestListParams,
  type LeaveRequestStatus,
} from '@/types/leave';

const CURRENT_YEAR = new Date().getFullYear();
/** Current year ± 2, newest first. */
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR + 2 - i);

const STATUS_OPTIONS = Object.entries(LEAVE_STATUS_LABELS) as Array<
  [LeaveRequestStatus, string]
>;

/** "Mar 3, 2026 (½) – Mar 6, 2026" — collapses same-day ranges. */
function formatLeaveDates(
  request: Pick<LeaveRequest, 'start_date' | 'end_date' | 'start_half_day' | 'end_half_day'>,
): string {
  const start = format(parseISO(request.start_date), 'MMM d, yyyy');
  const end = format(parseISO(request.end_date), 'MMM d, yyyy');
  const startMark = request.start_half_day ? ' (½)' : '';
  const endMark = request.end_half_day ? ' (½)' : '';

  if (request.start_date === request.end_date) {
    return `${start}${startMark || endMark}`;
  }
  return `${start}${startMark} – ${end}${endMark}`;
}

export default function MyLeaveRequestsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Engineers get the slim self-service shell; admins/managers keep
  // their management shell when they open their own leave here.
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;

  // Filter + pagination state — every filter change resets to page 1.
  const [status, setStatus] = useState<LeaveRequestStatus | 'all'>('all');
  const [typeId, setTypeId] = useState<string>('all');
  const [year, setYear] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const params = useMemo<LeaveRequestListParams>(
    () => ({
      status: status === 'all' ? undefined : status,
      leave_type_id: typeId === 'all' ? undefined : typeId,
      year: year === 'all' ? undefined : Number(year),
      page,
      per_page: perPage,
    }),
    [status, typeId, year, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useLeaveRequestsList(params);
  const { data: leaveTypes } = useLeaveTypes();

  const requests = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;
  const filtered = status !== 'all' || typeId !== 'all' || year !== 'all';

  return (
    <Layout title="My leave requests">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading ? 'Loading…' : `${total} ${total === 1 ? 'request' : 'requests'} total`}
          </p>
          <Button asChild>
            <Link to="/leave/new">
              <Plus className="mr-2 h-4 w-4" />
              Request leave
            </Link>
          </Button>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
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
                {STATUS_OPTIONS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={typeId}
              onValueChange={value => {
                setTypeId(value);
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
              <div className={cn(isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Request #</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Dates</TableHead>
                        <TableHead className="text-right">Days</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Submitted</TableHead>
                        <TableHead>Reviewer</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {requests.map(request => (
                        <TableRow
                          key={request.id}
                          className="cursor-pointer"
                          onClick={() => navigate(`/leave/requests/${request.id}`)}
                        >
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {request.request_number}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: request.leave_type?.color }}
                                aria-hidden="true"
                              />
                              <span className="font-medium">
                                {request.leave_type?.name_en ?? '—'}
                              </span>
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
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
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {request.created_at
                              ? format(parseISO(request.created_at), 'MMM d, yyyy')
                              : '—'}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {request.reviewer?.name ?? '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {requests.map(request => (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => navigate(`/leave/requests/${request.id}`)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-xs text-muted-foreground">
                            {request.request_number}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: request.leave_type?.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate font-medium">
                              {request.leave_type?.name_en ?? 'Leave'}
                            </span>
                          </div>
                        </div>
                        <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                          {LEAVE_STATUS_LABELS[request.status]}
                        </Badge>
                      </div>
                      <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                        <div>{formatLeaveDates(request)}</div>
                        <div>
                          {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                          {request.created_at && (
                            <> · submitted {format(parseISO(request.created_at), 'MMM d, yyyy')}</>
                          )}
                          {request.reviewer && <> · reviewer {request.reviewer.name}</>}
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
    </Layout>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-32" />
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
        Couldn't load your leave requests. The server may be unreachable.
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
            : 'Submit your first leave request to get started.'}
        </p>
      </div>
      {!filtered && (
        <Button asChild>
          <Link to="/leave/new">
            <Plus className="mr-2 h-4 w-4" />
            Request leave
          </Link>
        </Button>
      )}
    </div>
  );
}
