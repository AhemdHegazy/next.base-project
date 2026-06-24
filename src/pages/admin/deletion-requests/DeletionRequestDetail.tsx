/**
 * Deletion Request Detail
 *
 * Shows full details of a deletion request with Approve/Reject actions.
 */

import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileWarning, CheckCircle, XCircle, Loader2, FileIcon } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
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
import { useDeletionRequests, useApproveDeletionRequest, useRejectDeletionRequest } from '@/hooks/useDeletionRequests';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { format } from 'date-fns';

export default function DeletionRequestDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [reviewNote, setReviewNote] = useState('');
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  const { data: requestsData, isLoading } = useDeletionRequests();
  const approveMutation = useApproveDeletionRequest();
  const rejectMutation = useRejectDeletionRequest();

  const request = requestsData?.data.find((r) => r.id === id);

  // Label the `:id` crumb with the affected project (or a generic
  // fallback once loaded) so it never renders the raw request id.
  useSetBreadcrumb([
    { match: id, label: request ? (request.attachment?.project?.name ?? 'Request') : undefined },
  ]);

  if (isLoading) {
    return (
      <AdminLayout title="Deletion Request">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  if (!request) {
    return (
      <AdminLayout title="Deletion Request">
        <div className="max-w-3xl mx-auto space-y-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/deletion-requests">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to requests
            </Link>
          </Button>
          <Alert variant="destructive">
            <AlertTitle>Request not found</AlertTitle>
            <AlertDescription>
              This deletion request may have been processed or deleted.
            </AlertDescription>
          </Alert>
        </div>
      </AdminLayout>
    );
  }

  const isPending = request.status === 'pending';

  const handleApprove = () => {
    approveMutation.mutate(
      { requestId: request.id, reviewNote: reviewNote || undefined },
      { onSuccess: () => setShowApproveDialog(false) }
    );
  };

  const handleReject = () => {
    rejectMutation.mutate(
      { requestId: request.id, reviewNote: reviewNote || undefined },
      { onSuccess: () => setShowRejectDialog(false) }
    );
  };

  return (
    <AdminLayout title="Deletion Request">
      <div className="max-w-3xl mx-auto space-y-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/admin/deletion-requests">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to requests
          </Link>
        </Button>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <FileWarning className="h-6 w-6 text-orange-500" />
                <div>
                  <CardTitle>Deletion Request</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    Submitted {format(new Date(request.created_at), 'MMM d, yyyy h:mm a')}
                  </p>
                </div>
              </div>
              <Badge variant={request.status === 'pending' ? 'outline' : request.status === 'approved' ? 'default' : 'secondary'}>
                {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* File Details */}
            <div className="p-4 rounded-lg border bg-muted/50">
              <div className="flex items-center gap-3">
                <FileIcon className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="font-medium">{request.attachment.file_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {request.attachment.file_type} · Project: {request.attachment.project.code}
                  </p>
                </div>
              </div>
            </div>

            {/* Request Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-sm font-medium text-muted-foreground">Requested By</h4>
                <p className="mt-1">
                  {request.requested_by?.name ?? 'Unknown'} ({request.requested_by?.role ?? 'unknown'})
                </p>
              </div>
              <div>
                <h4 className="text-sm font-medium text-muted-foreground">Project</h4>
                <p className="mt-1">{request.attachment.project.name}</p>
              </div>
            </div>

            {/* Reason */}
            <div>
              <h4 className="text-sm font-medium text-muted-foreground">Reason for Deletion</h4>
              <p className="mt-1 text-sm p-3 rounded bg-muted">{request.reason}</p>
            </div>

            {/* Review Note Input (for pending) */}
            {isPending && (
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">Review Note (optional)</h4>
                <Textarea
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add a note about your decision..."
                />
              </div>
            )}

            {/* Reviewed Info */}
            {!isPending && request.reviewed_by && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground">Reviewed By</h4>
                  <p className="mt-1">{request.reviewed_by.name}</p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground">Reviewed At</h4>
                  <p className="mt-1">
                    {request.reviewed_at
                      ? format(new Date(request.reviewed_at), 'MMM d, yyyy h:mm a')
                      : '—'}
                  </p>
                </div>
              </div>
            )}

            {request.review_note && (
              <div>
                <h4 className="text-sm font-medium text-muted-foreground">Review Note</h4>
                <p className="mt-1 text-sm p-3 rounded bg-muted">{request.review_note}</p>
              </div>
            )}

            {/* Actions */}
            {isPending && (
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  variant="default"
                  className="flex-1"
                  onClick={() => setShowApproveDialog(true)}
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Approve
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowRejectDialog(true)}
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Reject
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Approve Dialog */}
      <AlertDialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the file <strong>{request.attachment.file_name}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleApprove}>
              {approveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Approve
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject Dialog */}
      <AlertDialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              The file will remain. The requesting accountant will not be notified automatically.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleReject}>
              {rejectMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
