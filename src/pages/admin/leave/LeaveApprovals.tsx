/**
 * Leave Approvals — reviewer inbox for managers and admins.
 *
 * Routes: /admin/leave/approvals and /manager/leave/approvals (same
 * component; AdminLayout delegates to the manager shell for managers and
 * useAreaPath builds the right link prefix).
 *
 * - Lists requests awaiting a decision via usePendingLeaveReview
 *   (pending / resubmitted / cancellation_requested — server-scoped for
 *   managers to their direct reports).
 * - Filters: debounced employee search, status, leave type, and — for
 *   admins only — department. Every filter change resets to page 1.
 * - Balance column reads the per-year `balance_snapshot` the pending
 *   endpoint embeds: "requested / available", red when overdrawn.
 * - Actions render strictly from `allowed_actions` (mirrors the backend
 *   policy): Approve (confirm), Reject (required reason), Request
 *   changes (required message); cancellation_requested rows instead get
 *   Approve cancellation (confirm, notes balance restore) / Reject
 *   cancellation (optional note).
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ClipboardCheck,
  Eye,
  MessageSquare,
  MoreHorizontal,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

import {
  useApproveLeaveCancellation,
  useApproveLeaveRequest,
  useLeaveTypes,
  usePendingLeaveReview,
  useRejectLeaveCancellation,
  useRejectLeaveRequest,
  useRequestLeaveModification,
} from '@/hooks/useLeave';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
import { apiErrorMessage, LaravelApiError } from '@/integrations/laravel/client';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveRequest,
  type PendingReviewParams,
} from '@/types/leave';

type ReviewStatusFilter = 'all' | 'pending' | 'resubmitted' | 'cancellation_requested';

/** Confirm-style decisions (no text input needed). */
type ConfirmKind = 'approve' | 'approve-cancel';
/** Decisions that open a Dialog with a Textarea. */
type NoteKind = 'reject' | 'modify' | 'reject-cancel';

const NOTE_DIALOG_COPY: Record<
  NoteKind,
  {
    title: string;
    description: (request: LeaveRequest) => string;
    label: string;
    placeholder: string;
    submit: string;
    submitting: string;
    required: boolean;
    destructive: boolean;
  }
> = {
  reject: {
    title: 'Reject leave request',
    description: request =>
      `Explain why ${request.employee?.display_name ?? 'the employee'}'s request ${request.request_number} is being rejected. The employee will see this reason.`,
    label: 'Rejection reason',
    placeholder: 'e.g. Overlaps with the project delivery deadline…',
    submit: 'Reject request',
    submitting: 'Rejecting…',
    required: true,
    destructive: true,
  },
  modify: {
    title: 'Request changes',
    description: request =>
      `Tell ${request.employee?.display_name ?? 'the employee'} what to change on ${request.request_number} before resubmitting.`,
    label: 'Message to employee',
    placeholder: 'e.g. Please shift the start date to after the site visit…',
    submit: 'Request changes',
    submitting: 'Sending…',
    required: true,
    destructive: false,
  },
  'reject-cancel': {
    title: 'Reject cancellation request',
    description: request =>
      `The approved leave ${request.request_number} stays in place and returns to Approved. You can add an optional note for the employee.`,
    label: 'Note (optional)',
    placeholder: 'e.g. The replacement engineer is already booked…',
    submit: 'Reject cancellation',
    submitting: 'Rejecting…',
    required: false,
    destructive: true,
  },
};

function errorText(error: unknown, fallback: string): string {
  if (error instanceof LaravelApiError) return error.message;
  return apiErrorMessage(error, fallback);
}

function formatLeaveDates(request: LeaveRequest): string {
  const start = format(parseISO(request.start_date), 'MMM d, yyyy');
  const end = format(parseISO(request.end_date), 'MMM d, yyyy');
  return start === end ? start : `${start} – ${end}`;
}

function halfDayHint(request: LeaveRequest): string | null {
  const parts = [
    request.start_half_day ? 'half-day start' : null,
    request.end_half_day ? 'half-day end' : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export default function LeaveApprovalsPage() {
  const navigate = useNavigate();
  const { area } = useAreaPath();
  const { user } = useAuth();
  // Managers only see their reports server-side; the department filter is
  // an admin-only convenience (a manager's inbox is one team anyway).
  const isAdmin = user?.role === 'admin';

  // Filter + pagination state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentInput, setDepartmentInput] = useState('');
  const [debouncedDepartment, setDebouncedDepartment] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('all');
  const [leaveTypeId, setLeaveTypeId] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // Debounce free-text filters → 300 ms, resetting to page 1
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

  const params = useMemo<PendingReviewParams>(
    () => ({
      status: statusFilter === 'all' ? undefined : statusFilter,
      leave_type_id: leaveTypeId === 'all' ? undefined : leaveTypeId,
      search: debouncedSearch || undefined,
      department: isAdmin && debouncedDepartment ? debouncedDepartment : undefined,
      page,
      per_page: perPage,
    }),
    [statusFilter, leaveTypeId, debouncedSearch, debouncedDepartment, isAdmin, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = usePendingLeaveReview(params);
  const { data: leaveTypes } = useLeaveTypes();

  const approveMutation = useApproveLeaveRequest();
  const rejectMutation = useRejectLeaveRequest();
  const modifyMutation = useRequestLeaveModification();
  const approveCancellationMutation = useApproveLeaveCancellation();
  const rejectCancellationMutation = useRejectLeaveCancellation();

  const decisionPending =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    modifyMutation.isPending ||
    approveCancellationMutation.isPending ||
    rejectCancellationMutation.isPending;

  // Dialog state — confirm dialogs (AlertDialog) vs note dialogs (Dialog+Textarea)
  const [confirmAction, setConfirmAction] = useState<{
    kind: ConfirmKind;
    request: LeaveRequest;
  } | null>(null);
  const [noteAction, setNoteAction] = useState<{ kind: NoteKind; request: LeaveRequest } | null>(
    null,
  );
  const [note, setNote] = useState('');

  const openNoteDialog = (kind: NoteKind, request: LeaveRequest) => {
    setNote('');
    setNoteAction({ kind, request });
  };

  const handleConfirm = () => {
    if (!confirmAction) return;
    const { kind, request } = confirmAction;

    if (kind === 'approve') {
      approveMutation.mutate(request.id, {
        onSuccess: () => {
          toast.success(`Leave request ${request.request_number} approved.`);
          setConfirmAction(null);
        },
        onError: error => {
          toast.error(errorText(error, 'Failed to approve the leave request.'));
        },
      });
    } else {
      approveCancellationMutation.mutate(request.id, {
        onSuccess: () => {
          toast.success(
            `Cancellation approved — ${request.request_number} is cancelled and the balance restored.`,
          );
          setConfirmAction(null);
        },
        onError: error => {
          toast.error(errorText(error, 'Failed to approve the cancellation.'));
        },
      });
    }
  };

  const handleNoteSubmit = () => {
    if (!noteAction) return;
    const { kind, request } = noteAction;
    const trimmed = note.trim();

    if (kind === 'reject') {
      if (!trimmed) return;
      rejectMutation.mutate(
        { id: request.id, reason: trimmed },
        {
          onSuccess: () => {
            toast.success(`Leave request ${request.request_number} rejected.`);
            setNoteAction(null);
          },
          onError: error => {
            toast.error(errorText(error, 'Failed to reject the leave request.'));
          },
        },
      );
    } else if (kind === 'modify') {
      if (!trimmed) return;
      modifyMutation.mutate(
        { id: request.id, message: trimmed },
        {
          onSuccess: () => {
            toast.success(`Changes requested on ${request.request_number}.`);
            setNoteAction(null);
          },
          onError: error => {
            toast.error(errorText(error, 'Failed to request changes.'));
          },
        },
      );
    } else {
      rejectCancellationMutation.mutate(
        { id: request.id, note: trimmed || undefined },
        {
          onSuccess: () => {
            toast.success(
              `Cancellation rejected — ${request.request_number} stays approved.`,
            );
            setNoteAction(null);
          },
          onError: error => {
            toast.error(errorText(error, 'Failed to reject the cancellation.'));
          },
        },
      );
    }
  };

  const requests = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;
  const filtered = Boolean(
    debouncedSearch || debouncedDepartment || statusFilter !== 'all' || leaveTypeId !== 'all',
  );

  const noteCopy = noteAction ? NOTE_DIALOG_COPY[noteAction.kind] : null;
  const noteSubmitDisabled =
    decisionPending || Boolean(noteCopy?.required && note.trim().length === 0);

  const viewRequest = (request: LeaveRequest) =>
    navigate(area(`/leave/requests/${request.id}`));

  return (
    <AdminLayout title="Leave Approvals">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? 'Loading…'
              : `${total} ${total === 1 ? 'request' : 'requests'} awaiting your decision`}
          </p>
        </div>

        {/* Filters */}
        <Card>
          <CardContent
            className={cn(
              'grid gap-3 p-4 sm:grid-cols-2',
              isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
            )}
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by employee name or code…"
                value={searchInput}
                onChange={event => setSearchInput(event.target.value)}
                className="pl-9"
                aria-label="Search leave requests by employee"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={value => {
                setStatusFilter(value as ReviewStatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">{LEAVE_STATUS_LABELS.pending}</SelectItem>
                <SelectItem value="resubmitted">{LEAVE_STATUS_LABELS.resubmitted}</SelectItem>
                <SelectItem value="cancellation_requested">
                  {LEAVE_STATUS_LABELS.cancellation_requested}
                </SelectItem>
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

            {isAdmin && (
              <Input
                placeholder="Filter by department…"
                value={departmentInput}
                onChange={event => setDepartmentInput(event.target.value)}
                aria-label="Filter by department"
              />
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
                      <TableHead>Employee</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead className="text-right">Days</TableHead>
                      <TableHead>Balance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="w-[60px]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map(request => (
                      <TableRow
                        key={request.id}
                        className="cursor-pointer"
                        onClick={() => viewRequest(request)}
                      >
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
                        <TableCell className="text-muted-foreground">
                          {request.employee?.department ?? '—'}
                        </TableCell>
                        <TableCell>
                          <LeaveTypeCell request={request} />
                        </TableCell>
                        <TableCell>
                          <div>{formatLeaveDates(request)}</div>
                          {halfDayHint(request) && (
                            <div className="text-xs text-muted-foreground">
                              {halfDayHint(request)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {request.total_days}
                        </TableCell>
                        <TableCell>
                          <BalanceSnapshotCell request={request} />
                        </TableCell>
                        <TableCell>
                          <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                            {LEAVE_STATUS_LABELS[request.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {request.created_at
                            ? formatDistanceToNow(parseISO(request.created_at), {
                                addSuffix: true,
                              })
                            : '—'}
                        </TableCell>
                        <TableCell onClick={event => event.stopPropagation()}>
                          <RowActions
                            request={request}
                            onView={() => viewRequest(request)}
                            onApprove={() => setConfirmAction({ kind: 'approve', request })}
                            onReject={() => openNoteDialog('reject', request)}
                            onModify={() => openNoteDialog('modify', request)}
                            onApproveCancellation={() =>
                              setConfirmAction({ kind: 'approve-cancel', request })
                            }
                            onRejectCancellation={() => openNoteDialog('reject-cancel', request)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {requests.map(request => (
                    <div
                      key={request.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => viewRequest(request)}
                      onKeyDown={event => {
                        if (event.key === 'Enter') viewRequest(request);
                      }}
                      className="w-full cursor-pointer rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium">
                            {request.employee?.display_name ?? '—'}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {request.employee?.employee_code ?? ''}
                            {request.employee?.department
                              ? ` · ${request.employee.department}`
                              : ''}
                          </div>
                        </div>
                        <div
                          className="flex items-center gap-1"
                          onClick={event => event.stopPropagation()}
                        >
                          <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                            {LEAVE_STATUS_LABELS[request.status]}
                          </Badge>
                          <RowActions
                            request={request}
                            onView={() => viewRequest(request)}
                            onApprove={() => setConfirmAction({ kind: 'approve', request })}
                            onReject={() => openNoteDialog('reject', request)}
                            onModify={() => openNoteDialog('modify', request)}
                            onApproveCancellation={() =>
                              setConfirmAction({ kind: 'approve-cancel', request })
                            }
                            onRejectCancellation={() =>
                              openNoteDialog('reject-cancel', request)
                            }
                          />
                        </div>
                      </div>
                      <div className="mt-3 space-y-1 text-sm">
                        <div className="flex items-center gap-2">
                          <LeaveTypeCell request={request} />
                          <span className="text-muted-foreground">
                            · {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                          </span>
                        </div>
                        <div className="text-muted-foreground">{formatLeaveDates(request)}</div>
                        {halfDayHint(request) && (
                          <div className="text-xs text-muted-foreground">
                            {halfDayHint(request)}
                          </div>
                        )}
                        <BalanceSnapshotCell request={request} />
                        <div className="text-xs text-muted-foreground">
                          Submitted{' '}
                          {request.created_at
                            ? formatDistanceToNow(parseISO(request.created_at), {
                                addSuffix: true,
                              })
                            : '—'}
                        </div>
                      </div>
                    </div>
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

      {/* Approve / approve-cancellation confirmation */}
      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={open => !open && setConfirmAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.kind === 'approve-cancel'
                ? 'Approve cancellation?'
                : 'Approve leave request?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.kind === 'approve-cancel' ? (
                <>
                  This cancels the approved leave{' '}
                  <strong>{confirmAction?.request.request_number}</strong> for{' '}
                  <strong>{confirmAction?.request.employee?.display_name ?? 'the employee'}</strong>{' '}
                  and restores the deducted days back to their balance.
                </>
              ) : confirmAction ? (
                <>
                  Approve <strong>{confirmAction.request.request_number}</strong> —{' '}
                  <strong>{confirmAction.request.employee?.display_name ?? 'the employee'}</strong>,{' '}
                  {formatLeaveDates(confirmAction.request)} ({confirmAction.request.total_days}{' '}
                  {confirmAction.request.total_days === 1 ? 'day' : 'days'})? The decision is final
                  and any balance deduction is applied immediately.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={decisionPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm} disabled={decisionPending}>
              {decisionPending
                ? 'Approving…'
                : confirmAction?.kind === 'approve-cancel'
                  ? 'Approve cancellation'
                  : 'Approve request'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject / request-changes / reject-cancellation with note */}
      <Dialog open={noteAction !== null} onOpenChange={open => !open && setNoteAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{noteCopy?.title}</DialogTitle>
            <DialogDescription>
              {noteAction && noteCopy ? noteCopy.description(noteAction.request) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="leave-decision-note">{noteCopy?.label}</Label>
            <Textarea
              id="leave-decision-note"
              value={note}
              onChange={event => setNote(event.target.value)}
              placeholder={noteCopy?.placeholder}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNoteAction(null)}
              disabled={decisionPending}
            >
              Cancel
            </Button>
            <Button
              variant={noteCopy?.destructive ? 'destructive' : 'default'}
              onClick={handleNoteSubmit}
              disabled={noteSubmitDisabled}
            >
              {decisionPending ? noteCopy?.submitting : noteCopy?.submit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

/** Per-year "requested / available" from the pending endpoint's snapshot. */
function BalanceSnapshotCell({ request }: { request: LeaveRequest }) {
  const snapshot = request.balance_snapshot ?? [];
  if (snapshot.length === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="space-y-0.5">
      {snapshot.map(entry => {
        const overdrawn = entry.requested_days > entry.available_days;
        return (
          <div
            key={entry.year}
            className={cn(
              'whitespace-nowrap text-xs',
              overdrawn ? 'font-medium text-destructive' : 'text-muted-foreground',
            )}
          >
            {entry.year}: {entry.requested_days} / {entry.available_days} available
          </div>
        );
      })}
    </div>
  );
}

function RowActions({
  request,
  onView,
  onApprove,
  onReject,
  onModify,
  onApproveCancellation,
  onRejectCancellation,
}: {
  request: LeaveRequest;
  onView: () => void;
  onApprove: () => void;
  onReject: () => void;
  onModify: () => void;
  onApproveCancellation: () => void;
  onRejectCancellation: () => void;
}) {
  const actions = request.allowed_actions;
  const isCancellation = request.status === 'cancellation_requested';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open request actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onView}>
          <Eye className="mr-2 h-4 w-4" />
          View
        </DropdownMenuItem>
        {/* Only render actions the backend policy allows (allowed_actions). */}
        {isCancellation
          ? actions?.can_decide_cancellation && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onApproveCancellation}>
                  <Undo2 className="mr-2 h-4 w-4" />
                  Approve cancellation
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onRejectCancellation}
                  className="text-destructive focus:text-destructive"
                >
                  <X className="mr-2 h-4 w-4" />
                  Reject cancellation
                </DropdownMenuItem>
              </>
            )
          : actions?.can_review && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onApprove}>
                  <Check className="mr-2 h-4 w-4" />
                  Approve
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onModify}>
                  <MessageSquare className="mr-2 h-4 w-4" />
                  Request changes
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onReject}
                  className="text-destructive focus:text-destructive"
                >
                  <X className="mr-2 h-4 w-4" />
                  Reject
                </DropdownMenuItem>
              </>
            )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-8 w-8 rounded" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load the review inbox. The server may be unreachable.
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
        <ClipboardCheck className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">
          {filtered ? 'No requests match your filters' : 'Nothing waiting for review 🎉'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? 'Try clearing one of the filters above.'
            : 'New leave requests from your team will land here.'}
        </p>
      </div>
    </div>
  );
}
