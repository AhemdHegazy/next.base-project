/**
 * Leave module — request detail + full workflow
 * (`/leave/requests/:id`, `/admin/leave/requests/:id`,
 *  `/manager/leave/requests/:id` — one component for all three).
 *
 * Renders the request header, summary, reason, attachment, review notes,
 * balance snapshot and audit timeline, plus every workflow action the
 * backend policy allows (`allowed_actions` mirrors LeaveRequestPolicy —
 * we only render honest buttons):
 *
 *   employee  → edit / edit-and-resubmit, cancel, request cancellation,
 *               manage attachment
 *   reviewer  → approve, reject, request changes,
 *               approve / reject cancellation
 */

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Download,
  FileText,
  History,
  MessageSquare,
  MinusCircle,
  Paperclip,
  Pencil,
  PlusCircle,
  RotateCcw,
  Send,
  Trash2,
  Undo2,
  Upload,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { UserLayout } from '@/components/layout/UserLayout';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import {
  useApproveLeaveCancellation,
  useApproveLeaveRequest,
  useCancelLeaveRequest,
  useDeleteLeaveAttachment,
  useLeaveDurationPreview,
  useLeaveRequest,
  useLeaveTypes,
  useRejectLeaveCancellation,
  useRejectLeaveRequest,
  useRequestLeaveCancellation,
  useRequestLeaveModification,
  useResubmitLeaveRequest,
  useUpdateLeaveRequest,
  useUploadLeaveAttachment,
} from '@/hooks/useLeave';
import { apiErrorMessage } from '@/integrations/laravel/client';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveActionType,
  type LeaveRequest,
  type UpdateLeaveRequestPayload,
} from '@/types/leave';

// ---------------------------------------------------------------------------
// Display helpers (page-local)
// ---------------------------------------------------------------------------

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

const HISTORY_LABELS: Record<LeaveActionType, string> = {
  submitted: 'Submitted',
  updated: 'Updated',
  approved: 'Approved',
  rejected: 'Rejected',
  modification_requested: 'Changes requested',
  resubmitted: 'Resubmitted',
  cancelled: 'Cancelled',
  cancellation_requested: 'Cancellation requested',
  cancellation_rejected: 'Cancellation rejected',
  balance_deducted: 'Balance deducted',
  balance_restored: 'Balance restored',
};

const HISTORY_ICONS: Record<LeaveActionType, LucideIcon> = {
  submitted: Send,
  updated: Pencil,
  approved: CheckCircle2,
  rejected: XCircle,
  modification_requested: MessageSquare,
  resubmitted: RotateCcw,
  cancelled: Ban,
  cancellation_requested: Undo2,
  cancellation_rejected: XCircle,
  balance_deducted: MinusCircle,
  balance_restored: PlusCircle,
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function LeaveRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { user } = useAuth();
  const { area } = useAreaPath();
  // Engineers get the slim self-service shell; admins/managers keep
  // their management shell (AdminLayout auto-delegates for managers).
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;

  // Admin/manager arriving via /admin/... or /manager/... goes back to the
  // area leave hub; the employee-facing route goes back to the own list.
  const inManagementArea =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/manager');
  const backPath = inManagementArea ? area('/leave') : '/leave/requests';

  const { data: request, isLoading, isError, refetch } = useLeaveRequest(id);
  const actions = request?.allowed_actions;

  // Mutations — toasts live here in the mutate() callbacks.
  const cancelMutation = useCancelLeaveRequest();
  const requestCancellationMutation = useRequestLeaveCancellation();
  const uploadAttachmentMutation = useUploadLeaveAttachment();
  const deleteAttachmentMutation = useDeleteLeaveAttachment();
  const approveMutation = useApproveLeaveRequest();
  const rejectMutation = useRejectLeaveRequest();
  const modificationMutation = useRequestLeaveModification();
  const approveCancellationMutation = useApproveLeaveCancellation();
  const rejectCancellationMutation = useRejectLeaveCancellation();

  // Dialog state
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellationRequestOpen, setCancellationRequestOpen] = useState(false);
  const [cancellationReason, setCancellationReason] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [modificationOpen, setModificationOpen] = useState(false);
  const [modificationMessage, setModificationMessage] = useState('');
  const [approveCancellationOpen, setApproveCancellationOpen] = useState(false);
  const [rejectCancellationOpen, setRejectCancellationOpen] = useState(false);
  const [rejectCancellationNote, setRejectCancellationNote] = useState('');
  const [removeAttachmentOpen, setRemoveAttachmentOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const handleCancel = () => {
    if (!request) return;
    cancelMutation.mutate(
      { id: request.id, reason: cancelReason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('Leave request cancelled.');
          setCancelOpen(false);
          setCancelReason('');
        },
        onError: error => toast.error(apiErrorMessage(error, 'Failed to cancel the request.')),
      },
    );
  };

  const handleRequestCancellation = () => {
    if (!request || !cancellationReason.trim()) return;
    requestCancellationMutation.mutate(
      { id: request.id, reason: cancellationReason.trim() },
      {
        onSuccess: () => {
          toast.success('Cancellation requested — your reviewer will decide.');
          setCancellationRequestOpen(false);
          setCancellationReason('');
        },
        onError: error =>
          toast.error(apiErrorMessage(error, 'Failed to request cancellation.')),
      },
    );
  };

  const handleFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset so re-picking the same file re-triggers change.
    event.target.value = '';
    if (!file || !request) return;
    uploadAttachmentMutation.mutate(
      { id: request.id, file },
      {
        onSuccess: () => toast.success('Attachment uploaded.'),
        onError: error =>
          toast.error(apiErrorMessage(error, 'Failed to upload the attachment.')),
      },
    );
  };

  const handleRemoveAttachment = () => {
    if (!request) return;
    deleteAttachmentMutation.mutate(request.id, {
      onSuccess: () => {
        toast.success('Attachment removed.');
        setRemoveAttachmentOpen(false);
      },
      onError: error =>
        toast.error(apiErrorMessage(error, 'Failed to remove the attachment.')),
    });
  };

  const handleApprove = () => {
    if (!request) return;
    approveMutation.mutate(request.id, {
      onSuccess: () => {
        toast.success('Leave request approved.');
        setApproveOpen(false);
      },
      onError: error => toast.error(apiErrorMessage(error, 'Failed to approve the request.')),
    });
  };

  const handleReject = () => {
    if (!request || !rejectReason.trim()) return;
    rejectMutation.mutate(
      { id: request.id, reason: rejectReason.trim() },
      {
        onSuccess: () => {
          toast.success('Leave request rejected.');
          setRejectOpen(false);
          setRejectReason('');
        },
        onError: error => toast.error(apiErrorMessage(error, 'Failed to reject the request.')),
      },
    );
  };

  const handleRequestModification = () => {
    if (!request || !modificationMessage.trim()) return;
    modificationMutation.mutate(
      { id: request.id, message: modificationMessage.trim() },
      {
        onSuccess: () => {
          toast.success('Changes requested — the employee has been notified.');
          setModificationOpen(false);
          setModificationMessage('');
        },
        onError: error => toast.error(apiErrorMessage(error, 'Failed to request changes.')),
      },
    );
  };

  const handleApproveCancellation = () => {
    if (!request) return;
    approveCancellationMutation.mutate(request.id, {
      onSuccess: () => {
        toast.success('Cancellation approved — the leave balance was restored.');
        setApproveCancellationOpen(false);
      },
      onError: error =>
        toast.error(apiErrorMessage(error, 'Failed to approve the cancellation.')),
    });
  };

  const handleRejectCancellation = () => {
    if (!request) return;
    rejectCancellationMutation.mutate(
      { id: request.id, note: rejectCancellationNote.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('Cancellation rejected — the leave stays approved.');
          setRejectCancellationOpen(false);
          setRejectCancellationNote('');
        },
        onError: error =>
          toast.error(apiErrorMessage(error, 'Failed to reject the cancellation.')),
      },
    );
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const daysByYear = request ? Object.entries(request.days_by_year ?? {}) : [];
  const hasReviewInfo = Boolean(
    request &&
      (request.reviewer ||
        request.reviewed_at ||
        request.rejection_reason ||
        request.modification_message ||
        request.employee_response ||
        request.cancellation_reason ||
        request.cancelled_at),
  );
  const editMode: 'update' | 'resubmit' = actions?.can_resubmit ? 'resubmit' : 'update';

  return (
    <Layout title={request?.request_number ?? 'Leave request'}>
      <div className="space-y-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit">
          <Link to={backPath}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {inManagementArea ? 'Back to leave' : 'Back to my requests'}
          </Link>
        </Button>

        {isLoading ? (
          <DetailSkeleton />
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !request ? (
          <EmptyState />
        ) : (
          <>
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-mono text-lg font-semibold text-foreground">
                    {request.request_number}
                  </h1>
                  <Badge variant={LEAVE_STATUS_VARIANTS[request.status]}>
                    {LEAVE_STATUS_LABELS[request.status]}
                  </Badge>
                </div>
                <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: request.leave_type?.color }}
                    aria-hidden="true"
                  />
                  {request.leave_type?.name_en ?? 'Leave'}
                </div>
              </div>

              {/* Action buttons — strictly gated by allowed_actions. */}
              {actions && (
                <div className="flex flex-wrap items-center gap-2">
                  {actions.can_review && (
                    <>
                      <Button onClick={() => setApproveOpen(true)}>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Approve
                      </Button>
                      <Button variant="destructive" onClick={() => setRejectOpen(true)}>
                        <XCircle className="mr-2 h-4 w-4" />
                        Reject
                      </Button>
                      <Button variant="outline" onClick={() => setModificationOpen(true)}>
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Request changes
                      </Button>
                    </>
                  )}
                  {actions.can_decide_cancellation && (
                    <>
                      <Button onClick={() => setApproveCancellationOpen(true)}>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Approve cancellation
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setRejectCancellationOpen(true)}
                      >
                        <XCircle className="mr-2 h-4 w-4" />
                        Reject cancellation
                      </Button>
                    </>
                  )}
                  {(actions.can_update || actions.can_resubmit) && (
                    <Button
                      variant={actions.can_resubmit ? 'default' : 'outline'}
                      onClick={() => setEditOpen(true)}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      {actions.can_resubmit ? 'Edit & resubmit' : 'Edit'}
                    </Button>
                  )}
                  {actions.can_request_cancellation && (
                    <Button
                      variant="outline"
                      onClick={() => setCancellationRequestOpen(true)}
                    >
                      <Undo2 className="mr-2 h-4 w-4" />
                      Request cancellation
                    </Button>
                  )}
                  {actions.can_cancel && (
                    <Button variant="destructive" onClick={() => setCancelOpen(true)}>
                      <Ban className="mr-2 h-4 w-4" />
                      Cancel request
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left column */}
              <div className="space-y-6 lg:col-span-2">
                {/* Summary */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Details</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                      <SummaryItem label="Employee">
                        {request.employee ? (
                          <>
                            <span className="font-medium">
                              {request.employee.display_name}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {request.employee.employee_code} ·{' '}
                              {request.employee.department}
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </SummaryItem>
                      <SummaryItem label="Leave type">
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: request.leave_type?.color }}
                            aria-hidden="true"
                          />
                          {request.leave_type?.name_en ?? '—'}
                        </span>
                      </SummaryItem>
                      <SummaryItem label="Dates">{formatLeaveDates(request)}</SummaryItem>
                      <SummaryItem label="Total days">
                        {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                        {daysByYear.length > 1 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {daysByYear.map(([year, days]) => (
                              <Badge key={year} variant="outline" className="font-normal">
                                {year}: {days}
                              </Badge>
                            ))}
                          </span>
                        )}
                      </SummaryItem>
                      <SummaryItem label="Submitted">
                        {request.created_at
                          ? format(parseISO(request.created_at), 'MMM d, yyyy · h:mm a')
                          : '—'}
                      </SummaryItem>
                    </dl>
                  </CardContent>
                </Card>

                {/* Reason */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Reason</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-wrap text-sm text-foreground">
                      {request.reason || '—'}
                    </p>
                  </CardContent>
                </Card>

                {/* Attachment */}
                {(request.attachment || actions?.can_manage_attachment) && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Attachment</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {request.attachment ? (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-2 text-sm">
                            <Paperclip
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {request.attachment.name ?? 'Attachment'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                // 15-minute signed URL — always open fresh.
                                window.open(request.attachment!.download_url, '_blank')
                              }
                            >
                              <Download className="mr-2 h-4 w-4" />
                              Download
                            </Button>
                            {actions?.can_manage_attachment && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => fileInputRef.current?.click()}
                                  disabled={uploadAttachmentMutation.isPending}
                                >
                                  <Upload className="mr-2 h-4 w-4" />
                                  {uploadAttachmentMutation.isPending
                                    ? 'Uploading…'
                                    : 'Replace'}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => setRemoveAttachmentOpen(true)}
                                  disabled={deleteAttachmentMutation.isPending}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Remove
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm text-muted-foreground">No attachment.</p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploadAttachmentMutation.isPending}
                          >
                            <Upload className="mr-2 h-4 w-4" />
                            {uploadAttachmentMutation.isPending
                              ? 'Uploading…'
                              : 'Add attachment'}
                          </Button>
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={handleFileSelected}
                        aria-label="Upload attachment"
                      />
                    </CardContent>
                  </Card>
                )}

                {/* Review notes */}
                {hasReviewInfo && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Review</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                        {request.reviewer && (
                          <SummaryItem label="Reviewer">{request.reviewer.name}</SummaryItem>
                        )}
                        {request.reviewed_at && (
                          <SummaryItem label="Reviewed">
                            {format(parseISO(request.reviewed_at), 'MMM d, yyyy · h:mm a')}
                          </SummaryItem>
                        )}
                        {request.rejection_reason && (
                          <SummaryItem label="Rejection reason" wide>
                            <span className="whitespace-pre-wrap text-destructive">
                              {request.rejection_reason}
                            </span>
                          </SummaryItem>
                        )}
                        {request.modification_message && (
                          <SummaryItem label="Changes requested" wide>
                            <span className="whitespace-pre-wrap">
                              {request.modification_message}
                            </span>
                          </SummaryItem>
                        )}
                        {request.employee_response && (
                          <SummaryItem label="Employee response" wide>
                            <span className="whitespace-pre-wrap">
                              {request.employee_response}
                            </span>
                          </SummaryItem>
                        )}
                        {request.cancellation_reason && (
                          <SummaryItem label="Cancellation reason" wide>
                            <span className="whitespace-pre-wrap">
                              {request.cancellation_reason}
                            </span>
                          </SummaryItem>
                        )}
                        {request.cancelled_at && (
                          <SummaryItem label="Cancelled">
                            {format(parseISO(request.cancelled_at), 'MMM d, yyyy · h:mm a')}
                            {request.cancelled_by && (
                              <span className="block text-xs text-muted-foreground">
                                by {request.cancelled_by.name}
                              </span>
                            )}
                          </SummaryItem>
                        )}
                      </dl>
                    </CardContent>
                  </Card>
                )}

                {/* Balance snapshot (pending-review payloads only) */}
                {request.balance_snapshot && request.balance_snapshot.length > 0 && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Balance check</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Year</TableHead>
                              <TableHead className="text-right">Requested</TableHead>
                              <TableHead className="text-right">Available</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {request.balance_snapshot.map(entry => (
                              <TableRow key={entry.year}>
                                <TableCell>{entry.year}</TableCell>
                                <TableCell className="text-right">
                                  {entry.requested_days}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'text-right font-medium',
                                    entry.available_days < entry.requested_days &&
                                      'text-destructive',
                                  )}
                                >
                                  {entry.available_days}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right column — timeline */}
              <Card className="h-fit">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {request.history && request.history.length > 0 ? (
                    <ol>
                      {request.history.map((entry, index) => {
                        const Icon = HISTORY_ICONS[entry.action] ?? History;
                        const isLast = index === request.history!.length - 1;
                        return (
                          <li key={entry.id} className={cn('relative flex gap-3', !isLast && 'pb-6')}>
                            {!isLast && (
                              <span
                                className="absolute left-4 top-8 h-[calc(100%-1rem)] w-px bg-border"
                                aria-hidden="true"
                              />
                            )}
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                              <Icon
                                className="h-4 w-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </span>
                            <div className="min-w-0 pt-1">
                              <p className="text-sm font-medium text-foreground">
                                {HISTORY_LABELS[entry.action] ?? entry.action}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {entry.actor?.name ?? 'System'} ·{' '}
                                {formatDistanceToNow(parseISO(entry.created_at), {
                                  addSuffix: true,
                                })}
                              </p>
                              {entry.comment && (
                                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                                  {entry.comment}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">No history recorded yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Dialogs                                                      */}
            {/* ----------------------------------------------------------- */}

            {/* Cancel request (optional reason) */}
            <AlertDialog
              open={cancelOpen}
              onOpenChange={open => {
                if (!open && cancelMutation.isPending) return;
                setCancelOpen(open);
                if (!open) setCancelReason('');
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this leave request?</AlertDialogTitle>
                  <AlertDialogDescription>
                    <strong>{request.request_number}</strong> will be withdrawn. You can
                    optionally leave a note explaining why.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Textarea
                  value={cancelReason}
                  onChange={event => setCancelReason(event.target.value)}
                  placeholder="Reason (optional)"
                  rows={3}
                  disabled={cancelMutation.isPending}
                  aria-label="Cancellation reason"
                />
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={cancelMutation.isPending}>
                    Keep request
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleCancel}
                    disabled={cancelMutation.isPending}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {cancelMutation.isPending ? 'Cancelling…' : 'Cancel request'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Request cancellation (required reason) */}
            <Dialog
              open={cancellationRequestOpen}
              onOpenChange={open => {
                if (!open && requestCancellationMutation.isPending) return;
                setCancellationRequestOpen(open);
                if (!open) setCancellationReason('');
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Request cancellation</DialogTitle>
                  <DialogDescription>
                    This leave is already approved, so cancelling it needs your reviewer's
                    sign-off. Explain why you want to cancel.
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  value={cancellationReason}
                  onChange={event => setCancellationReason(event.target.value)}
                  placeholder="Reason for cancelling (required)"
                  rows={3}
                  disabled={requestCancellationMutation.isPending}
                  aria-label="Reason for cancellation"
                />
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setCancellationRequestOpen(false)}
                    disabled={requestCancellationMutation.isPending}
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleRequestCancellation}
                    disabled={
                      !cancellationReason.trim() || requestCancellationMutation.isPending
                    }
                  >
                    {requestCancellationMutation.isPending
                      ? 'Submitting…'
                      : 'Request cancellation'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Approve (confirm) */}
            <AlertDialog open={approveOpen} onOpenChange={setApproveOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Approve this leave request?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {request.total_days} {request.total_days === 1 ? 'day' : 'days'} of{' '}
                    {request.leave_type?.name_en ?? 'leave'} for{' '}
                    <strong>{request.employee?.display_name ?? 'this employee'}</strong>{' '}
                    will be approved and deducted from their balance.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={approveMutation.isPending}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleApprove}
                    disabled={approveMutation.isPending}
                  >
                    {approveMutation.isPending ? 'Approving…' : 'Approve'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Reject (required reason) */}
            <Dialog
              open={rejectOpen}
              onOpenChange={open => {
                if (!open && rejectMutation.isPending) return;
                setRejectOpen(open);
                if (!open) setRejectReason('');
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Reject this leave request</DialogTitle>
                  <DialogDescription>
                    The employee will see this reason on their request.
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  value={rejectReason}
                  onChange={event => setRejectReason(event.target.value)}
                  placeholder="Rejection reason (required)"
                  rows={3}
                  disabled={rejectMutation.isPending}
                  aria-label="Rejection reason"
                />
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setRejectOpen(false)}
                    disabled={rejectMutation.isPending}
                  >
                    Back
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={handleReject}
                    disabled={!rejectReason.trim() || rejectMutation.isPending}
                  >
                    {rejectMutation.isPending ? 'Rejecting…' : 'Reject request'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Request changes (required message) */}
            <Dialog
              open={modificationOpen}
              onOpenChange={open => {
                if (!open && modificationMutation.isPending) return;
                setModificationOpen(open);
                if (!open) setModificationMessage('');
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Request changes</DialogTitle>
                  <DialogDescription>
                    Tell the employee what to change — they can then edit and resubmit
                    this request.
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  value={modificationMessage}
                  onChange={event => setModificationMessage(event.target.value)}
                  placeholder="What should the employee change? (required)"
                  rows={3}
                  disabled={modificationMutation.isPending}
                  aria-label="Modification message"
                />
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setModificationOpen(false)}
                    disabled={modificationMutation.isPending}
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleRequestModification}
                    disabled={!modificationMessage.trim() || modificationMutation.isPending}
                  >
                    {modificationMutation.isPending ? 'Sending…' : 'Request changes'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Approve cancellation (confirm — restores balance) */}
            <AlertDialog
              open={approveCancellationOpen}
              onOpenChange={setApproveCancellationOpen}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Approve the cancellation?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The approved leave will be cancelled and the {request.total_days}{' '}
                    deducted {request.total_days === 1 ? 'day' : 'days'} will be restored
                    to the employee's balance.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={approveCancellationMutation.isPending}>
                    Back
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleApproveCancellation}
                    disabled={approveCancellationMutation.isPending}
                  >
                    {approveCancellationMutation.isPending
                      ? 'Approving…'
                      : 'Approve cancellation'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Reject cancellation (optional note) */}
            <Dialog
              open={rejectCancellationOpen}
              onOpenChange={open => {
                if (!open && rejectCancellationMutation.isPending) return;
                setRejectCancellationOpen(open);
                if (!open) setRejectCancellationNote('');
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Reject the cancellation</DialogTitle>
                  <DialogDescription>
                    The leave stays approved and the balance deduction remains. You can
                    optionally add a note for the employee.
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  value={rejectCancellationNote}
                  onChange={event => setRejectCancellationNote(event.target.value)}
                  placeholder="Note (optional)"
                  rows={3}
                  disabled={rejectCancellationMutation.isPending}
                  aria-label="Rejection note"
                />
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setRejectCancellationOpen(false)}
                    disabled={rejectCancellationMutation.isPending}
                  >
                    Back
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={handleRejectCancellation}
                    disabled={rejectCancellationMutation.isPending}
                  >
                    {rejectCancellationMutation.isPending
                      ? 'Rejecting…'
                      : 'Reject cancellation'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Remove attachment (confirm) */}
            <AlertDialog
              open={removeAttachmentOpen}
              dismissible={!deleteAttachmentMutation.isPending}
              onOpenChange={setRemoveAttachmentOpen}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove the attachment?</AlertDialogTitle>
                  <AlertDialogDescription>
                    <strong>{request.attachment?.name ?? 'The attachment'}</strong> will be
                    deleted from this request. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleteAttachmentMutation.isPending}>
                    Keep it
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleRemoveAttachment}
                    disabled={deleteAttachmentMutation.isPending}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {deleteAttachmentMutation.isPending ? 'Removing…' : 'Remove'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Edit / edit-and-resubmit */}
            {(actions?.can_update || actions?.can_resubmit) && (
              <EditRequestDialog
                request={request}
                mode={editMode}
                open={editOpen}
                onOpenChange={setEditOpen}
              />
            )}
          </>
        )}
      </div>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Edit / resubmit dialog (page-local)
// ---------------------------------------------------------------------------

function EditRequestDialog({
  request,
  mode,
  open,
  onOpenChange,
}: {
  request: LeaveRequest;
  mode: 'update' | 'resubmit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: leaveTypes } = useLeaveTypes();
  const updateMutation = useUpdateLeaveRequest();
  const resubmitMutation = useResubmitLeaveRequest();
  const isPending = updateMutation.isPending || resubmitMutation.isPending;

  const [typeId, setTypeId] = useState(request.leave_type_id);
  const [startDate, setStartDate] = useState<Date | null>(parseISO(request.start_date));
  const [endDate, setEndDate] = useState<Date | null>(parseISO(request.end_date));
  const [startHalfDay, setStartHalfDay] = useState(request.start_half_day);
  const [endHalfDay, setEndHalfDay] = useState(request.end_half_day);
  const [reason, setReason] = useState(request.reason);
  const [employeeResponse, setEmployeeResponse] = useState('');

  // Re-seed the form from the request every time the dialog opens.
  useEffect(() => {
    if (open) {
      setTypeId(request.leave_type_id);
      setStartDate(parseISO(request.start_date));
      setEndDate(parseISO(request.end_date));
      setStartHalfDay(request.start_half_day);
      setEndHalfDay(request.end_half_day);
      setReason(request.reason);
      setEmployeeResponse('');
    }
  }, [open, request]);

  // Active types + the request's current type even if since deactivated.
  const selectableTypes = (leaveTypes ?? []).filter(
    type => type.is_active || type.id === request.leave_type_id,
  );
  const selectedType = leaveTypes?.find(type => type.id === typeId);
  const allowHalfDay = selectedType?.allow_half_day ?? false;

  const startStr = startDate ? format(startDate, 'yyyy-MM-dd') : undefined;
  const endStr = endDate ? format(endDate, 'yyyy-MM-dd') : undefined;

  // Server-side working-days preview — only while the dialog is open.
  const preview = useLeaveDurationPreview(
    open
      ? {
          start_date: startStr,
          end_date: endStr,
          start_half_day: allowHalfDay && startHalfDay,
          end_half_day: allowHalfDay && endHalfDay,
        }
      : {},
  );
  const previewByYear = preview.data ? Object.entries(preview.data.by_year) : [];

  const canSubmit =
    !!typeId &&
    !!startStr &&
    !!endStr &&
    startStr <= endStr &&
    reason.trim().length > 0 &&
    !isPending;

  const handleSubmit = () => {
    if (!startStr || !endStr) return;
    const payload: UpdateLeaveRequestPayload = {
      leave_type_id: typeId,
      start_date: startStr,
      end_date: endStr,
      start_half_day: allowHalfDay && startHalfDay,
      end_half_day: allowHalfDay && endHalfDay,
      reason: reason.trim(),
    };

    if (mode === 'resubmit') {
      resubmitMutation.mutate(
        {
          id: request.id,
          payload: { ...payload, employee_response: employeeResponse.trim() || undefined },
        },
        {
          onSuccess: () => {
            toast.success('Request resubmitted for review.');
            onOpenChange(false);
          },
          onError: error =>
            toast.error(apiErrorMessage(error, 'Failed to resubmit the request.')),
        },
      );
    } else {
      updateMutation.mutate(
        { id: request.id, payload },
        {
          onSuccess: () => {
            toast.success('Request updated.');
            onOpenChange(false);
          },
          onError: error =>
            toast.error(apiErrorMessage(error, 'Failed to update the request.')),
        },
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next && isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === 'resubmit' ? 'Edit & resubmit request' : 'Edit request'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'resubmit'
              ? 'Apply the requested changes, then resubmit for review.'
              : 'Update the request details — it stays pending review.'}
          </DialogDescription>
        </DialogHeader>

        {mode === 'resubmit' && request.modification_message && (
          <div className="rounded-md border border-border bg-muted/50 p-3 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Reviewer asked for
            </p>
            <p className="mt-1 whitespace-pre-wrap">{request.modification_message}</p>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Leave type</Label>
            <Select
              value={typeId}
              onValueChange={value => {
                setTypeId(value);
                const next = leaveTypes?.find(type => type.id === value);
                if (!next?.allow_half_day) {
                  setStartHalfDay(false);
                  setEndHalfDay(false);
                }
              }}
              disabled={isPending}
            >
              <SelectTrigger aria-label="Leave type">
                <SelectValue placeholder="Pick a leave type" />
              </SelectTrigger>
              <SelectContent>
                {selectableTypes.map(type => (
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Start date</Label>
              <DatePickerInput
                value={startDate}
                onChange={date => {
                  const next = date ?? null;
                  setStartDate(next);
                  // Keep the range valid when start jumps past end.
                  if (next && endDate && next > endDate) {
                    setEndDate(next);
                  }
                }}
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label>End date</Label>
              <DatePickerInput
                value={endDate}
                onChange={date => setEndDate(date ?? null)}
                minDate={startDate ?? undefined}
                disabled={isPending}
              />
            </div>
          </div>

          {allowHalfDay && (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={startHalfDay}
                  onCheckedChange={checked => setStartHalfDay(checked === true)}
                  disabled={isPending}
                  aria-label="Start with a half day"
                />
                Half day on start date
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={endHalfDay}
                  onCheckedChange={checked => setEndHalfDay(checked === true)}
                  disabled={isPending}
                  aria-label="End with a half day"
                />
                Half day on end date
              </label>
            </div>
          )}

          {/* Live server-side duration preview */}
          {preview.data ? (
            <div className="rounded-md border border-border bg-muted/50 p-3 text-sm">
              <p>
                <span className="font-medium">{preview.data.total}</span> working{' '}
                {preview.data.total === 1 ? 'day' : 'days'}
                <span className="text-muted-foreground">
                  {' '}
                  — {preview.data.calendar_days} calendar, {preview.data.weekend_days}{' '}
                  weekend, {preview.data.holidays}{' '}
                  {preview.data.holidays === 1 ? 'holiday' : 'holidays'} skipped
                </span>
              </p>
              {previewByYear.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {previewByYear.map(([year, days]) => (
                    <Badge key={year} variant="outline" className="font-normal">
                      {year}: {days}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : preview.isFetching ? (
            <p className="text-xs text-muted-foreground">Calculating working days…</p>
          ) : preview.isError ? (
            <p className="text-xs text-destructive">
              Couldn't calculate the working-day total for these dates.
            </p>
          ) : null}

          <div className="space-y-2">
            <Label>Reason</Label>
            <Textarea
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Why are you taking this leave? (required)"
              rows={3}
              disabled={isPending}
            />
          </div>

          {mode === 'resubmit' && (
            <div className="space-y-2">
              <Label>Response to reviewer</Label>
              <Textarea
                value={employeeResponse}
                onChange={event => setEmployeeResponse(event.target.value)}
                placeholder="Explain what you changed (optional)"
                rows={2}
                disabled={isPending}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {mode === 'resubmit'
              ? isPending
                ? 'Resubmitting…'
                : 'Resubmit request'
              : isPending
                ? 'Saving…'
                : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Local states + small helpers
// ---------------------------------------------------------------------------

function SummaryItem({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn(wide && 'sm:col-span-2')}>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-foreground">{children}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load this leave request. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <FileText className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">Leave request not found</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          It may have been removed, or you don't have access to it.
        </p>
      </div>
    </div>
  );
}
