/**
 * Leave module — Leave balances admin (/admin/leave/balances).
 *
 * Company-wide balance ledger for a chosen year: filter by type /
 * department / search, adjust any row (with a mandatory audit reason),
 * inspect the adjustment history, and allocate — either in bulk from
 * type defaults or one employee at a time.
 */

import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  History,
  Layers,
  Loader2,
  Scale,
  Search,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import { LaravelApiError, apiErrorMessage } from '@/integrations/laravel/client';
import {
  useAdminLeaveBalances,
  useAllocateUserLeaveBalance,
  useBulkAllocateLeaveBalances,
  useLeaveBalanceAdjustments,
  useLeaveTypes,
  useUpdateLeaveBalance,
} from '@/hooks/useLeave';
import { useUserOptions } from '@/hooks/useUserOptions';
import type { UserOption, UserOptionRole } from '@/services/userOptionsGateway';
import type { AdminLeaveBalancesParams, BulkAllocateLeaveBalancesPayload, LeaveBalance, LeaveType } from '@/types/leave';

const CURRENT_YEAR = new Date().getFullYear();
// Current year ± 3 — mirrors the backend's allowed allocation window.
const YEAR_OPTIONS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR - 3 + i);

/** Normalise "21.00"-style decimals to a compact display number. */
function fmtDays(value: number | string): string {
  const n = Number(value);
  return Number.isNaN(n) ? String(value) : String(Math.round(n * 100) / 100);
}

/** Login roles offered in the leave-balance people pickers (users table). */
const LEAVE_PICKER_ROLES: UserOptionRole[] = ['user', 'manager', 'admin', 'accountant'];

/** Picker tag for the login role. `user` is shown as engineer. */
function userRoleTag(role: UserOptionRole | null | undefined): string | undefined {
  if (role === 'user') return 'engineer';
  if (role === 'manager') return 'manager';
  if (role === 'accountant') return 'accountant';
  if (role === 'admin') return 'admin';
  return undefined;
}

function toUserPickerOptions(users: UserOption[]) {
  return users.map(option => {
    const tag = userRoleTag(option.role);
    return {
      value: option.id,
      label: `${option.name} (${option.email})`,
      keywords: [option.email, option.name, tag].filter(Boolean).join(' '),
      tag,
    };
  });
}

export default function LeaveBalancesAdminPage() {
  // Filters + pagination
  const [year, setYear] = useState<number>(CURRENT_YEAR);
  const [leaveTypeId, setLeaveTypeId] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentInput, setDepartmentInput] = useState('');
  const [debouncedDepartment, setDebouncedDepartment] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // Debounce free-text filters → 300 ms, resetting to page 1 on change.
  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedDepartment(departmentInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [departmentInput]);

  const params = useMemo<AdminLeaveBalancesParams>(
    () => ({
      year,
      leave_type_id: leaveTypeId === 'all' ? undefined : leaveTypeId,
      search: debouncedSearch || undefined,
      department: debouncedDepartment || undefined,
      page,
      per_page: perPage,
    }),
    [year, leaveTypeId, debouncedSearch, debouncedDepartment, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useAdminLeaveBalances(params);
  const { data: leaveTypes } = useLeaveTypes();

  // Dialog targets
  const [adjustTarget, setAdjustTarget] = useState<LeaveBalance | null>(null);
  const [historyTarget, setHistoryTarget] = useState<LeaveBalance | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [allocateOpen, setAllocateOpen] = useState(false);

  const balances = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = data?.meta?.last_page ?? 1;
  const filtered = Boolean(debouncedSearch || debouncedDepartment || leaveTypeId !== 'all');

  return (
    <AdminLayout title="Leave balances">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading ? 'Loading…' : `${total} ${total === 1 ? 'balance' : 'balances'} for ${year}`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setBulkOpen(true)}>
              <Layers className="mr-2 h-4 w-4" />
              Bulk allocate
            </Button>
            <Button onClick={() => setAllocateOpen(true)}>
              <UserPlus className="mr-2 h-4 w-4" />
              Allocate for employee
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or code…"
                value={searchInput}
                onChange={event => setSearchInput(event.target.value)}
                className="pl-9"
                aria-label="Search balances"
              />
            </div>

            <Select
              value={String(year)}
              onValueChange={value => {
                setYear(Number(value));
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {YEAR_OPTIONS.map(y => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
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
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {(leaveTypes ?? []).map(type => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name_en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              placeholder="Department…"
              value={departmentInput}
              onChange={event => setDepartmentInput(event.target.value)}
              aria-label="Filter by department"
            />
          </CardContent>
        </Card>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : balances.length === 0 ? (
              <EmptyState filtered={filtered} onAllocate={() => setBulkOpen(true)} />
            ) : (
              <div className={cn(isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Year</TableHead>
                        <TableHead className="text-right">Allocated</TableHead>
                        <TableHead className="text-right">Carried</TableHead>
                        <TableHead className="text-right">Adjustment</TableHead>
                        <TableHead className="text-right">Used</TableHead>
                        <TableHead className="text-right">Pending</TableHead>
                        <TableHead className="text-right">Available</TableHead>
                        <TableHead className="w-[170px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {balances.map(balance => (
                        <TableRow key={rowKey(balance)}>
                          <TableCell>
                            <div className="min-w-0">
                              <div className="font-medium">
                                {balance.employee?.display_name ?? '—'}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {balance.employee?.employee_code ?? ''}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <TypeCell balance={balance} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{balance.year}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtDays(balance.allocated_days)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtDays(balance.carried_forward_days)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtDays(balance.adjustment_days)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtDays(balance.used_days)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtDays(balance.pending_days)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right font-semibold tabular-nums',
                              balance.available_days < 0 && 'text-destructive',
                            )}
                          >
                            {fmtDays(balance.available_days)}
                          </TableCell>
                          <TableCell>
                            <RowButtons
                              balance={balance}
                              onAdjust={() => setAdjustTarget(balance)}
                              onHistory={() => setHistoryTarget(balance)}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {balances.map(balance => (
                    <div key={rowKey(balance)} className="rounded-lg border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium">
                            {balance.employee?.display_name ?? '—'}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {balance.employee?.employee_code ?? ''}
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">{balance.year}</span>
                      </div>
                      <div className="mt-2">
                        <TypeCell balance={balance} />
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-1.5 text-xs">
                        <MobileStat label="Allocated" value={fmtDays(balance.allocated_days)} />
                        <MobileStat label="Carried" value={fmtDays(balance.carried_forward_days)} />
                        <MobileStat label="Adjustment" value={fmtDays(balance.adjustment_days)} />
                        <MobileStat label="Used" value={fmtDays(balance.used_days)} />
                        <MobileStat label="Pending" value={fmtDays(balance.pending_days)} />
                        <div>
                          <dt className="text-muted-foreground">Available</dt>
                          <dd
                            className={cn(
                              'font-semibold tabular-nums',
                              balance.available_days < 0 && 'text-destructive',
                            )}
                          >
                            {fmtDays(balance.available_days)}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-3 flex justify-end">
                        <RowButtons
                          balance={balance}
                          onAdjust={() => setAdjustTarget(balance)}
                          onHistory={() => setHistoryTarget(balance)}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <DataTablePagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPerPageChange={setPerPage}
                  itemLabel={{ singular: 'balance', plural: 'balances' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialogs — keyed/remounted per target so state starts fresh */}
      {adjustTarget !== null && adjustTarget.id !== null && (
        <AdjustBalanceDialog
          key={adjustTarget.id}
          balance={adjustTarget}
          onClose={() => setAdjustTarget(null)}
        />
      )}

      {historyTarget !== null && historyTarget.id !== null && (
        <BalanceHistoryDialog
          key={historyTarget.id}
          balance={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />
      )}

      {bulkOpen && (
        <BulkAllocateDialog
          leaveTypes={leaveTypes ?? []}
          defaultYear={year}
          onClose={() => setBulkOpen(false)}
        />
      )}

      {allocateOpen && (
        <AllocateEmployeeDialog
          leaveTypes={(leaveTypes ?? []).filter(t => t.is_active)}
          defaultYear={year}
          onClose={() => setAllocateOpen(false)}
        />
      )}
    </AdminLayout>
  );
}

// ---------------------------------------------------------------------------
// Row pieces
// ---------------------------------------------------------------------------

/** Rows can be zero-filled placeholders (id === null) — key on the tuple. */
function rowKey(balance: LeaveBalance): string {
  return balance.id ?? `${balance.employee_id}-${balance.leave_type_id}-${balance.year}`;
}

function TypeCell({ balance }: { balance: LeaveBalance }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
        // Leave-type accent color is admin-configured data.
        style={{ backgroundColor: balance.leave_type?.color ?? '#94a3b8' }}
        aria-hidden="true"
      />
      <span className="text-sm">{balance.leave_type?.name_en ?? '—'}</span>
    </div>
  );
}

function RowButtons({
  balance,
  onAdjust,
  onHistory,
}: {
  balance: LeaveBalance;
  onAdjust: () => void;
  onHistory: () => void;
}) {
  // Placeholder rows (no allocation row yet) can't be adjusted or audited —
  // point the admin at "Allocate for employee" instead.
  const placeholder = balance.id === null;
  const hint = placeholder ? 'No allocation row yet — use "Allocate for employee"' : undefined;

  return (
    <div className="flex justify-end gap-1" title={hint}>
      <Button variant="ghost" size="sm" disabled={placeholder} onClick={onAdjust}>
        <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
        Adjust
      </Button>
      <Button variant="ghost" size="sm" disabled={placeholder} onClick={onHistory}>
        <History className="mr-1.5 h-3.5 w-3.5" />
        History
      </Button>
    </div>
  );
}

function MobileStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Adjust dialog
// ---------------------------------------------------------------------------

function AdjustBalanceDialog({
  balance,
  onClose,
}: {
  balance: LeaveBalance;
  onClose: () => void;
}) {
  const updateMutation = useUpdateLeaveBalance();

  const [allocated, setAllocated] = useState(fmtDays(balance.allocated_days));
  const [carried, setCarried] = useState(fmtDays(balance.carried_forward_days));
  const [adjustment, setAdjustment] = useState(fmtDays(balance.adjustment_days));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = () => {
    const nextErrors: Record<string, string> = {};
    const allocatedNum = Number(allocated);
    const carriedNum = Number(carried);
    const adjustmentNum = Number(adjustment);

    if (allocated.trim() === '' || Number.isNaN(allocatedNum) || allocatedNum < 0) {
      nextErrors.allocated_days = 'Enter a non-negative number';
    }
    if (carried.trim() === '' || Number.isNaN(carriedNum) || carriedNum < 0) {
      nextErrors.carried_forward_days = 'Enter a non-negative number';
    }
    if (adjustment.trim() === '' || Number.isNaN(adjustmentNum)) {
      nextErrors.adjustment_days = 'Enter a number (negative allowed)';
    }
    if (!reason.trim()) {
      nextErrors.reason = 'A reason is required for the audit trail';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    updateMutation.mutate(
      {
        balanceId: balance.id!,
        payload: {
          allocated_days: allocatedNum,
          carried_forward_days: carriedNum,
          adjustment_days: adjustmentNum,
          reason: reason.trim(),
        },
      },
      {
        onSuccess: () => {
          toast.success(`Balance updated for ${balance.employee?.display_name ?? 'employee'}.`);
          onClose();
        },
        onError: error => {
          if (
            error instanceof LaravelApiError &&
            error.code === 'VALIDATION_ERROR' &&
            error.details
          ) {
            const details = error.details as Record<string, string[]>;
            const serverErrors: Record<string, string> = {};
            for (const [field, messages] of Object.entries(details)) {
              if (messages[0]) serverErrors[field] = messages[0];
            }
            if (Object.keys(serverErrors).length > 0) {
              setErrors(serverErrors);
              toast.error('Please fix the highlighted fields.');
              return;
            }
          }
          toast.error(apiErrorMessage(error, 'Failed to update balance.'));
        },
      },
    );
  };

  const saving = updateMutation.isPending;

  return (
    <Dialog open onOpenChange={open => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adjust balance</DialogTitle>
          <DialogDescription>
            {balance.employee?.display_name ?? 'Employee'} —{' '}
            {balance.leave_type?.name_en ?? 'leave'} · {balance.year}. Used and pending days are
            derived from requests and can't be edited here.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="adjust-allocated">Allocated</Label>
              <Input
                id="adjust-allocated"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                value={allocated}
                onChange={event => setAllocated(event.target.value)}
              />
              {errors.allocated_days && (
                <p className="text-xs text-destructive">{errors.allocated_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adjust-carried">Carried forward</Label>
              <Input
                id="adjust-carried"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                value={carried}
                onChange={event => setCarried(event.target.value)}
              />
              {errors.carried_forward_days && (
                <p className="text-xs text-destructive">{errors.carried_forward_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adjust-adjustment">Adjustment</Label>
              <Input
                id="adjust-adjustment"
                type="number"
                step={0.5}
                inputMode="decimal"
                value={adjustment}
                onChange={event => setAdjustment(event.target.value)}
              />
              {errors.adjustment_days && (
                <p className="text-xs text-destructive">{errors.adjustment_days}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adjust-reason">
              Reason<span className="ml-0.5 text-destructive">*</span>
            </Label>
            <Textarea
              id="adjust-reason"
              rows={3}
              placeholder="Why is this balance changing? Recorded in the audit history."
              value={reason}
              onChange={event => setReason(event.target.value)}
            />
            {errors.reason && <p className="text-xs text-destructive">{errors.reason}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving || !reason.trim()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save adjustment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// History dialog
// ---------------------------------------------------------------------------

const ADJUSTMENT_FIELD_LABELS: Record<string, string> = {
  allocated_days: 'Allocated',
  carried_forward_days: 'Carried forward',
  adjustment_days: 'Adjustment',
};

function BalanceHistoryDialog({
  balance,
  onClose,
}: {
  balance: LeaveBalance;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const { data, isLoading, isError, refetch, isFetching } = useLeaveBalanceAdjustments(
    balance.id ?? undefined,
    { page, per_page: perPage },
  );

  const adjustments = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = data?.meta?.last_page ?? 1;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Adjustment history</DialogTitle>
          <DialogDescription>
            {balance.employee?.display_name ?? 'Employee'} —{' '}
            {balance.leave_type?.name_en ?? 'leave'} · {balance.year}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">Couldn't load the adjustment history.</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : adjustments.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-8 text-center">
            <div className="rounded-full bg-muted p-4">
              <History className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-medium text-foreground">No adjustments yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Manual changes to this balance will be recorded here.
              </p>
            </div>
          </div>
        ) : (
          <div className={cn(isFetching && 'opacity-70 transition-opacity')}>
            <ul className="space-y-3">
              {adjustments.map(adjustment => {
                const fields = Array.from(
                  new Set([
                    ...Object.keys(adjustment.old_values ?? {}),
                    ...Object.keys(adjustment.new_values ?? {}),
                  ]),
                );
                return (
                  <li key={adjustment.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="text-sm font-medium">
                        {adjustment.actor?.name ?? 'System'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {format(parseISO(adjustment.created_at), 'MMM d, yyyy · HH:mm')}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{adjustment.reason}</p>
                    <div className="mt-2 space-y-0.5">
                      {fields.map(field => (
                        <p key={field} className="text-xs tabular-nums">
                          <span className="text-muted-foreground">
                            {ADJUSTMENT_FIELD_LABELS[field] ?? field}:
                          </span>{' '}
                          {fmtDays(adjustment.old_values?.[field] ?? 0)}
                          {' → '}
                          <span className="font-medium">
                            {fmtDays(adjustment.new_values?.[field] ?? 0)}
                          </span>
                        </p>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>

            <DataTablePagination
              page={page}
              perPage={perPage}
              total={total}
              totalPages={totalPages}
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              pageSizeOptions={[10, 25, 50]}
              itemLabel={{ singular: 'adjustment', plural: 'adjustments' }}
              disabled={isFetching}
              className="mt-3 border-t-0 px-0 pb-0"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Bulk allocate dialog
// ---------------------------------------------------------------------------

function BulkAllocateDialog({
  leaveTypes,
  defaultYear,
  onClose,
}: {
  leaveTypes: LeaveType[];
  defaultYear: number;
  onClose: () => void;
}) {
  const bulkMutation = useBulkAllocateLeaveBalances();
  const userOptionsQuery = useUserOptions(LEAVE_PICKER_ROLES);
  const users = useMemo(() => {
    return [...(userOptionsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  }, [userOptionsQuery.data]);
  const userSelectOptions = useMemo(() => toUserPickerOptions(users), [users]);
  const usersLoading = userOptionsQuery.isLoading;

  const [year, setYear] = useState<number>(defaultYear);
  const [typeId, setTypeId] = useState<string>('all');
  const [userIds, setUserIds] = useState<string[]>([]);
  const [allocated, setAllocated] = useState('');
  const [carried, setCarried] = useState('');
  const [adjustment, setAdjustment] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleTypeChange = (value: string) => {
    setTypeId(value);
    if (value === 'all') {
      setAllocated('');
      return;
    }
    const picked = leaveTypes.find(type => type.id === value);
    setAllocated(
      picked?.default_days_per_year != null ? String(picked.default_days_per_year) : '',
    );
  };

  const handleSubmit = () => {
    const nextErrors: Record<string, string> = {};
    if (allocated.trim() !== '' && (Number.isNaN(Number(allocated)) || Number(allocated) < 0)) {
      nextErrors.allocated_days = 'Enter a non-negative number';
    }
    if (carried.trim() !== '' && (Number.isNaN(Number(carried)) || Number(carried) < 0)) {
      nextErrors.carried_forward_days = 'Enter a non-negative number';
    }
    if (adjustment.trim() !== '' && Number.isNaN(Number(adjustment))) {
      nextErrors.adjustment_days = 'Enter a number (negative allowed)';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload: BulkAllocateLeaveBalancesPayload = {
      year,
      leave_type_id: typeId === 'all' ? undefined : typeId,
      ...(userIds.length > 0 ? { user_ids: userIds } : {}),
    };
    if (allocated.trim() !== '') payload.allocated_days = Number(allocated);
    if (carried.trim() !== '') payload.carried_forward_days = Number(carried);
    if (adjustment.trim() !== '') payload.adjustment_days = Number(adjustment);

    bulkMutation.mutate(payload, {
      onSuccess: result => {
        toast.success(
          result.created === 0
            ? 'Nothing to create — every matching employee already has a balance row.'
            : `${result.created} balance ${result.created === 1 ? 'row' : 'rows'} created for ${year}.`,
        );
        onClose();
      },
      onError: error => {
        toast.error(apiErrorMessage(error, 'Bulk allocation failed.'));
      },
    });
  };

  const saving = bulkMutation.isPending;

  return (
    <Dialog open onOpenChange={open => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Bulk allocate balances</DialogTitle>
          <DialogDescription>
            Creates missing balance rows for all active employees, or only the user accounts you pick
            (engineers, managers, accountants, admins). Day fields override the type default on new
            rows — existing rows are never changed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Year</Label>
              <Select value={String(year)} onValueChange={value => setYear(Number(value))}>
                <SelectTrigger aria-label="Allocation year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {YEAR_OPTIONS.map(y => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Leave type</Label>
              <Select value={typeId} onValueChange={handleTypeChange}>
                <SelectTrigger aria-label="Leave type to allocate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types with a default</SelectItem>
                  {leaveTypes.map(type => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name_en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>People</Label>
            <MultiSelect
              modal
              contentClassName="z-[200]"
              className="h-10 w-full"
              selected={userIds}
              onChange={setUserIds}
              disabled={usersLoading}
              options={userSelectOptions}
              placeholder={usersLoading ? 'Loading accounts…' : 'All active employees'}
              searchPlaceholder="Search users…"
              emptyText="No user accounts found."
              aria-label="Users to allocate"
            />
            <p className="text-xs text-muted-foreground">
              Leave empty to allocate every active employee. Search and pick specific user accounts
              — engineers, managers, accountants, or admins.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="bulk-allocated">Allocated days</Label>
              <Input
                id="bulk-allocated"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                placeholder="Type default"
                value={allocated}
                onChange={event => setAllocated(event.target.value)}
              />
              {errors.allocated_days && (
                <p className="text-xs text-destructive">{errors.allocated_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bulk-carried">Carried forward</Label>
              <Input
                id="bulk-carried"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                placeholder="0"
                value={carried}
                onChange={event => setCarried(event.target.value)}
              />
              {errors.carried_forward_days && (
                <p className="text-xs text-destructive">{errors.carried_forward_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bulk-adjustment">Adjustment</Label>
              <Input
                id="bulk-adjustment"
                type="number"
                step={0.5}
                inputMode="decimal"
                placeholder="0"
                value={adjustment}
                onChange={event => setAdjustment(event.target.value)}
              />
              {errors.adjustment_days && (
                <p className="text-xs text-destructive">{errors.adjustment_days}</p>
              )}
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Types without a default days/year value are skipped unless you pick one type and fill
          allocated days.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Run allocation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Allocate-for-employee dialog
// ---------------------------------------------------------------------------

function AllocateEmployeeDialog({
  leaveTypes,
  defaultYear,
  onClose,
}: {
  leaveTypes: LeaveType[];
  defaultYear: number;
  onClose: () => void;
}) {
  const allocateMutation = useAllocateUserLeaveBalance();

  // Users table — same people as /admin/users, tagged by login role.
  const userOptionsQuery = useUserOptions(LEAVE_PICKER_ROLES);

  const users = useMemo(() => {
    return [...(userOptionsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  }, [userOptionsQuery.data]);

  const userSelectOptions = useMemo(() => toUserPickerOptions(users), [users]);

  const usersLoading = userOptionsQuery.isLoading;

  const [userId, setUserId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [year, setYear] = useState<number>(defaultYear);
  const [allocated, setAllocated] = useState('');
  const [carried, setCarried] = useState('');
  const [adjustment, setAdjustment] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Prefill allocated days from the picked type's default.
  const handleTypeChange = (value: string) => {
    setLeaveTypeId(value);
    if (allocated.trim() === '') {
      const picked = leaveTypes.find(type => type.id === value);
      if (picked?.default_days_per_year != null) {
        setAllocated(String(picked.default_days_per_year));
      }
    }
  };

  const handleSubmit = () => {
    const nextErrors: Record<string, string> = {};
    const allocatedNum = Number(allocated);

    if (!userId) nextErrors.user_id = 'Pick a user';
    if (!leaveTypeId) nextErrors.leave_type_id = 'Pick a leave type';
    if (allocated.trim() === '' || Number.isNaN(allocatedNum) || allocatedNum < 0) {
      nextErrors.allocated_days = 'Enter a non-negative number';
    }
    if (carried.trim() !== '' && (Number.isNaN(Number(carried)) || Number(carried) < 0)) {
      nextErrors.carried_forward_days = 'Enter a non-negative number';
    }
    if (adjustment.trim() !== '' && Number.isNaN(Number(adjustment))) {
      nextErrors.adjustment_days = 'Enter a number (negative allowed)';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    allocateMutation.mutate(
      {
        userId,
        payload: {
          leave_type_id: leaveTypeId,
          year,
          allocated_days: allocatedNum,
          carried_forward_days: carried.trim() === '' ? undefined : Number(carried),
          adjustment_days: adjustment.trim() === '' ? undefined : Number(adjustment),
        },
      },
      {
        onSuccess: () => {
          const name = users.find(option => option.id === userId)?.name;
          toast.success(`Balance allocated${name ? ` for ${name}` : ''}.`);
          onClose();
        },
        onError: error => {
          if (error instanceof LaravelApiError && error.code === 'BALANCE_EXISTS') {
            toast.error(error.message);
            return;
          }
          if (
            error instanceof LaravelApiError &&
            error.code === 'VALIDATION_ERROR' &&
            error.details
          ) {
            const details = error.details as Record<string, string[]>;
            const serverErrors: Record<string, string> = {};
            for (const [field, messages] of Object.entries(details)) {
              if (messages[0]) serverErrors[field] = messages[0];
            }
            if (Object.keys(serverErrors).length > 0) {
              setErrors(serverErrors);
              toast.error('Please fix the highlighted fields.');
              return;
            }
          }
          toast.error(apiErrorMessage(error, 'Failed to allocate balance.'));
        },
      },
    );
  };

  const saving = allocateMutation.isPending;
  const canSubmit = Boolean(userId && leaveTypeId && allocated.trim() !== '');

  return (
    <Dialog open onOpenChange={open => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Allocate for employee</DialogTitle>
          <DialogDescription>
            Creates one balance row for a single user account, type and year.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              User<span className="ml-0.5 text-destructive">*</span>
            </Label>
            <SearchableSelect
              modal
              contentClassName="z-[200]"
              value={userId}
              onChange={setUserId}
              disabled={usersLoading}
              options={userSelectOptions}
              placeholder={usersLoading ? 'Loading accounts…' : 'Pick a user'}
              searchPlaceholder="Search users…"
              emptyText="No user accounts found."
              aria-label="Pick a user"
            />
            {errors.user_id && <p className="text-xs text-destructive">{errors.user_id}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>
                Leave type<span className="ml-0.5 text-destructive">*</span>
              </Label>
              <Select value={leaveTypeId} onValueChange={handleTypeChange}>
                <SelectTrigger aria-label="Pick a leave type">
                  <SelectValue placeholder="Pick a type" />
                </SelectTrigger>
                <SelectContent>
                  {leaveTypes.map(type => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name_en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.leave_type_id && (
                <p className="text-xs text-destructive">{errors.leave_type_id}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Year</Label>
              <Select value={String(year)} onValueChange={value => setYear(Number(value))}>
                <SelectTrigger aria-label="Allocation year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {YEAR_OPTIONS.map(y => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.year && <p className="text-xs text-destructive">{errors.year}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="allocate-allocated">
                Allocated days<span className="ml-0.5 text-destructive">*</span>
              </Label>
              <Input
                id="allocate-allocated"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                value={allocated}
                onChange={event => setAllocated(event.target.value)}
              />
              {errors.allocated_days && (
                <p className="text-xs text-destructive">{errors.allocated_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="allocate-carried">Carried forward</Label>
              <Input
                id="allocate-carried"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                placeholder="0"
                value={carried}
                onChange={event => setCarried(event.target.value)}
              />
              {errors.carried_forward_days && (
                <p className="text-xs text-destructive">{errors.carried_forward_days}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="allocate-adjustment">Adjustment</Label>
              <Input
                id="allocate-adjustment"
                type="number"
                step={0.5}
                inputMode="decimal"
                placeholder="0"
                value={adjustment}
                onChange={event => setAdjustment(event.target.value)}
              />
              {errors.adjustment_days && (
                <p className="text-xs text-destructive">{errors.adjustment_days}</p>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving || !canSubmit}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Allocate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Local states
// ---------------------------------------------------------------------------

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-32" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load leave balances. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ filtered, onAllocate }: { filtered: boolean; onAllocate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <Scale className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">
          {filtered ? 'No balances match your filters' : 'No balances for this year yet'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? 'Try clearing one of the filters above.'
            : 'Run a bulk allocation to create rows from the leave-type defaults.'}
        </p>
      </div>
      {!filtered && (
        <Button onClick={onAllocate}>
          <Layers className="mr-2 h-4 w-4" />
          Bulk allocate
        </Button>
      )}
    </div>
  );
}
