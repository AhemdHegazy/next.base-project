/**
 * FilesTab — Shared component for project attachments.
 *
 * Used by both admin and accountant project detail pages.
 * Mode determines available actions:
 *   - 'admin': Can delete files directly
 *   - 'accountant': Can request deletion (goes to admin queue)
 */

import { useState } from 'react';
import { FileIcon, Upload, Trash2, Download, FileWarning, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { toast } from '@/hooks/use-toast';
import {
  useProjectAttachments,
  useUploadAttachment,
  useDeleteAttachment,
  useRequestDeletion,
} from '@/hooks/useProjectAttachments';
import { formatEgp } from '@/utils/formatting';

const FILE_TYPE_OPTIONS = [
  { value: 'Contract', label: 'Contract' },
  { value: 'Offer', label: 'Offer' },
  { value: 'DraftInvoice', label: 'Draft Invoice' },
  { value: 'Invoice', label: 'Invoice' },
  { value: 'Receipt', label: 'Receipt' },
  { value: 'Drawing', label: 'Drawing' },
  { value: 'Permit', label: 'Permit' },
  { value: 'Report', label: 'Report' },
  { value: 'Other', label: 'Other' },
];

const FILE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  FILE_TYPE_OPTIONS.map((o) => [o.value, o.label]),
);

interface FilesTabProps {
  projectId: string;
  mode: 'admin' | 'accountant';
}

export function FilesTab({ projectId, mode }: FilesTabProps) {
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFileType, setUploadFileType] = useState<string>('');
  const [deleteAttachmentId, setDeleteAttachmentId] = useState<string | null>(null);
  const [requestDeletionAttachment, setRequestDeletionAttachment] = useState<{ id: string; name: string } | null>(null);
  const [deletionReason, setDeletionReason] = useState('');

  const attachmentsQuery = useProjectAttachments(projectId);
  const uploadMutation = useUploadAttachment();
  const deleteMutation = useDeleteAttachment();
  const requestDeletionMutation = useRequestDeletion();

  const attachments = attachmentsQuery.data?.data ?? [];

  const handleUpload = async () => {
    if (!uploadFile || !uploadFileType) {
      toast({ title: 'Please select a file and type', variant: 'destructive' });
      return;
    }

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('file_type', uploadFileType);

    uploadMutation.mutate(
      { projectId, data: formData },
      {
        onSuccess: () => {
          setUploadFile(null);
          setUploadFileType('');
        },
      }
    );
  };

  const handleDelete = async () => {
    if (!deleteAttachmentId) return;
    deleteMutation.mutate({ projectId, attachmentId: deleteAttachmentId });
    setDeleteAttachmentId(null);
  };

  const handleRequestDeletion = async () => {
    if (!requestDeletionAttachment || !deletionReason.trim()) return;
    requestDeletionMutation.mutate(
      { projectId, attachmentId: requestDeletionAttachment.id, reason: deletionReason },
      {
        onSuccess: () => {
          setRequestDeletionAttachment(null);
          setDeletionReason('');
        },
      }
    );
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upload File</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                type="file"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.zip"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Max 25MB. PDF, images, Office docs, or ZIP.
              </p>
            </div>
            <div className="w-full sm:w-48">
              <Select value={uploadFileType} onValueChange={setUploadFileType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type..." />
                </SelectTrigger>
                <SelectContent>
                  {FILE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleUpload}
              disabled={!uploadFile || !uploadFileType || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              Upload
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Files List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Project Files ({attachments.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {attachmentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : attachments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileIcon className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No files uploaded yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileIcon className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{attachment.file_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {FILE_TYPE_LABELS[attachment.file_type] ?? attachment.file_type} · {formatFileSize(attachment.file_size_bytes)}
                        {attachment.uploaded_by && ` · ${attachment.uploaded_by.name}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => window.open(attachment.download_url, '_blank')}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    {mode === 'admin' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteAttachmentId(attachment.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setRequestDeletionAttachment({ id: attachment.id, name: attachment.file_name })}
                      >
                        <FileWarning className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog (Admin) */}
      <AlertDialog
        open={!!deleteAttachmentId}
        dismissible={!deleteMutation.isPending}
        onOpenChange={() => setDeleteAttachmentId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete File</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the file. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Request Deletion Dialog (Accountant) */}
      <AlertDialog
        open={!!requestDeletionAttachment}
        dismissible={false}
        onOpenChange={() => setRequestDeletionAttachment(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Request Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              Request admin approval to delete <strong>{requestDeletionAttachment?.name}</strong>.
              Please provide a reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="reason">Reason</Label>
            <Input
              id="reason"
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              placeholder="e.g., Outdated version, wrong file uploaded..."
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletionReason('')}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRequestDeletion}
              disabled={!deletionReason.trim() || requestDeletionMutation.isPending}
            >
              {requestDeletionMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Submit Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
