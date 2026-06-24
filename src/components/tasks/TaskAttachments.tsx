import { useRef } from 'react';
import { Paperclip, Trash2, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useDeleteTaskAttachment, useUploadTaskAttachment } from '@/hooks/useTasks';
import type { TaskAttachment } from '@/types/task';

interface TaskAttachmentsProps {
  taskId: string;
  attachments: TaskAttachment[];
  canUpload?: boolean;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function TaskAttachments({ taskId, attachments, canUpload = true }: TaskAttachmentsProps) {
  const fileRef       = useRef<HTMLInputElement>(null);
  const uploadMutation = useUploadTaskAttachment();
  const deleteMutation = useDeleteTaskAttachment();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadMutation.mutateAsync({ taskId, file });
      toast.success(`"${file.name}" uploaded`);
    } catch {
      toast.error('Upload failed');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleDelete(attachment: TaskAttachment) {
    try {
      await deleteMutation.mutateAsync({ taskId, attachmentId: attachment.id });
      toast.success('Attachment deleted');
    } catch {
      toast.error('Failed to delete attachment');
    }
  }

  return (
    <div className="space-y-3">
      {attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">No attachments.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {attachments.map((att) => (
            <li key={att.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <span className="flex-1 truncate">{att.file_name}</span>
              <span className="text-xs text-muted-foreground flex-shrink-0">
                {formatBytes(att.file_size_bytes)}
              </span>
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <Download className="h-4 w-4" />
              </a>
              {canUpload && (
                <button
                  type="button"
                  onClick={() => handleDelete(att)}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canUpload && (
        <>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={uploadMutation.isPending}
            className="w-full"
          >
            <Upload className="h-4 w-4 mr-2" />
            {uploadMutation.isPending ? 'Uploading...' : 'Upload file'}
          </Button>
        </>
      )}
    </div>
  );
}
