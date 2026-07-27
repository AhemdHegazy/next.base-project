/**
 * Employee "My Leave" dashboard — `/leave`.
 *
 * Shows the engineer's balance cards for the current year, upcoming
 * approved leave, and their last few requests, with a primary
 * "Request leave" action.
 *
 * Pagination is intentionally skipped here: `/my-leave-summary` is an
 * aggregation endpoint that returns bounded sets (per-type balances,
 * a handful of upcoming approvals, and the last 5 requests).
 */

import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  Inbox,
  ListChecks,
  Plus,
  UserX,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

import { UserLayout } from '@/components/layout/UserLayout';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useMyLeaveSummary } from '@/hooks/useLeave';
import { LaravelApiError } from '@/integrations/laravel/client';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveBalance,
  type LeaveRequest,
} from '@/types/leave';
import { cn } from '@/lib/utils';

export default function MyLeavePage() {
  const { user } = useAuth();
  // Engineers get the slim self-service shell; admins/managers keep their
  // management shell (AdminLayout delegates to the manager shell itself).
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;
  return (
    <Layout title="My leave">
      <MyLeaveContent />
    </Layout>
  );
}

function MyLeaveContent() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useMyLeaveSummary();

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError) {
    if (error instanceof LaravelApiError && error.code === 'EMPLOYEE_NOT_PROVISIONED') {
      return <NotProvisionedCard />;
    }
    return <ErrorState onRetry={() => refetch()} />;
  }

  if (!data) {
    return <ErrorState onRetry={() => refetch()} />;
  }

  const recent = data.recent.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-display font-bold text-foreground">My leave</h2>
          <p className="text-sm text-muted-foreground">
            Balances and requests for {data.year}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/leave/requests">
              <ListChecks className="mr-2 h-4 w-4" />
              All requests
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/leave/calendar">
              <CalendarDays className="mr-2 h-4 w-4" />
              Calendar
            </Link>
          </Button>
          <Button onClick={() => navigate('/leave/new')}>
            <Plus className="mr-2 h-4 w-4" />
            Request leave
          </Button>
        </div>
      </div>

      {/* Balance cards */}
      {data.balances.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No leave balances have been allocated for {data.year} yet. Ask an
            administrator if you were expecting an allocation.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.balances.map(balance => (
            <BalanceCard
              key={balance.id ?? `placeholder-${balance.leave_type_id}`}
              balance={balance}
              year={data.year}
            />
          ))}
        </div>
      )}

      {/* Upcoming + recent */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Upcoming leave</CardTitle>
            <CardDescription>Approved time off that hasn't started yet.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.upcoming.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                No upcoming approved leave.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.upcoming.map(request => (
                  <UpcomingRow key={request.id} request={request} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recent requests</CardTitle>
            <CardDescription>Your latest leave requests and their status.</CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <RecentEmptyState onRequest={() => navigate('/leave/new')} />
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {recent.map(request => (
                    <RecentRow key={request.id} request={request} />
                  ))}
                </ul>
                <div className="mt-3 text-right">
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/leave/requests">
                      View all requests
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Balance card
// ---------------------------------------------------------------------------

function BalanceCard({ balance, year }: { balance: LeaveBalance; year: number }) {
  const type = balance.leave_type;
  // Zero-filled placeholder — no allocation row exists for this type yet.
  const notAllocated = balance.id === null;
  const total = Number(balance.total_entitlement);
  const usedPct = total > 0 ? Math.min(100, (Number(balance.used_days) / total) * 100) : 0;
  const pendingPct =
    total > 0 ? Math.min(100 - usedPct, (Number(balance.pending_days) / total) * 100) : 0;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2">
          <span
            className={cn('h-2.5 w-2.5 shrink-0 rounded-full', !type && 'bg-muted-foreground')}
            style={type ? { backgroundColor: type.color } : undefined}
            aria-hidden="true"
          />
          <p className="truncate text-sm font-medium text-foreground">
            {type?.name_en ?? 'Leave'}
          </p>
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold text-foreground">
            {formatDays(notAllocated ? 0 : balance.available_days)}
          </span>
          <span className="text-sm text-muted-foreground">days available</span>
        </div>

        {notAllocated ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Not allocated yet — no {year} balance has been set for this type.
          </p>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              Allocated {formatDays(balance.allocated_days)} · Carried{' '}
              {formatDays(balance.carried_forward_days)}
              {Number(balance.adjustment_days) !== 0 && (
                <>
                  {' '}
                  · Adjustment {Number(balance.adjustment_days) > 0 ? '+' : ''}
                  {formatDays(balance.adjustment_days)}
                </>
              )}
            </p>
            <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Used{' '}
                <span className="font-medium text-foreground">
                  {formatDays(balance.used_days)}
                </span>
              </span>
              <span>
                Pending{' '}
                <span className="font-medium text-foreground">
                  {formatDays(balance.pending_days)}
                </span>
              </span>
            </div>
            {/* Proportion bar: solid = used, faded = pending, track = remaining */}
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${usedPct}%` }} />
              <div className="h-full bg-primary/30" style={{ width: `${pendingPct}%` }} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Request rows
// ---------------------------------------------------------------------------

function UpcomingRow({ request }: { request: LeaveRequest }) {
  return (
    <li>
      <Link
        to={`/leave/requests/${request.id}`}
        className="flex items-center gap-3 py-2.5 transition-colors hover:bg-muted/50"
      >
        <span
          className={cn(
            'h-2.5 w-2.5 shrink-0 rounded-full',
            !request.leave_type && 'bg-muted-foreground',
          )}
          style={request.leave_type ? { backgroundColor: request.leave_type.color } : undefined}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {formatDateRange(request.start_date, request.end_date)}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {request.leave_type?.name_en ?? 'Leave'}
          </p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {formatDays(request.total_days)} {Number(request.total_days) === 1 ? 'day' : 'days'}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

function RecentRow({ request }: { request: LeaveRequest }) {
  return (
    <li>
      <Link
        to={`/leave/requests/${request.id}`}
        className="flex items-center gap-3 py-2.5 transition-colors hover:bg-muted/50"
      >
        <span
          className={cn(
            'h-2.5 w-2.5 shrink-0 rounded-full',
            !request.leave_type && 'bg-muted-foreground',
          )}
          style={request.leave_type ? { backgroundColor: request.leave_type.color } : undefined}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {formatDateRange(request.start_date, request.end_date)}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {request.request_number} · {request.leave_type?.name_en ?? 'Leave'} ·{' '}
            {formatDays(request.total_days)} {Number(request.total_days) === 1 ? 'day' : 'days'}
          </p>
        </div>
        <Badge variant={LEAVE_STATUS_VARIANTS[request.status]} className="shrink-0">
          {LEAVE_STATUS_LABELS[request.status]}
        </Badge>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Local states
// ---------------------------------------------------------------------------

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-lg" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load your leave summary. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** Friendly card for EMPLOYEE_NOT_PROVISIONED — the user has no employee row. */
function NotProvisionedCard() {
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <div className="rounded-full bg-muted p-4">
          <UserX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-medium text-foreground">
            Your account has no employee record
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Leave balances and requests are tied to an employee profile. Ask an
            administrator to link your account to an employee record, then check
            back here.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function RecentEmptyState({ onRequest }: { onRequest: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <div className="rounded-full bg-muted p-4">
        <Inbox className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">No leave requests yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          When you request time off it will show up here.
        </p>
      </div>
      <Button onClick={onRequest}>
        <Plus className="mr-2 h-4 w-4" />
        Request leave
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

/** "21" for whole days, "2.5" for half-day totals. */
function formatDays(value: number): string {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** "Mar 3 – Mar 7, 2026", collapsing single-day ranges to one date. */
function formatDateRange(start: string, end: string): string {
  const s = parseISO(start);
  const e = parseISO(end);
  if (start === end) return format(s, 'MMM d, yyyy');
  if (s.getFullYear() !== e.getFullYear()) {
    return `${format(s, 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`;
  }
  return `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`;
}
