/**
 * FilesTab — Shared component for project attachments.
 *
 * Used by both admin and accountant project detail pages.
 * Mode determines available actions:
 *   - 'admin': Can delete files directly
 *   - 'accountant': Can request deletion (goes to admin queue)
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileIcon,
  Upload,
  Trash2,
  Download,
  FileWarning,
  Loader2,
  X,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MultiSelect } from '@/components/ui/multi-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import {
  useProjectAttachments,
  useUploadAttachment,
  useUpdateAttachmentViewers,
  useDeleteAttachment,
  useRequestDeletion,
} from '@/hooks/useProjectAttachments';
import { useProject } from '@/hooks/useProjects';
import { cn } from '@/lib/utils';
import type { ProjectAttachment, ProjectAttachmentViewer } from '@/services/projectAttachmentsGateway';

type PersonOption = {
  value: string;
  label: string;
  keywords?: string;
  role: 'manager' | 'accountant';
};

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
  FILE_TYPE_OPTIONS.map(o => [o.value, o.label]),
);

const ACCEPT_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.zip,.dwg';
const ALLOWED_EXTENSIONS = new Set(
  ACCEPT_EXTENSIONS.split(',').map(ext => ext.trim().replace(/^\./, '').toLowerCase()),
);
const MAX_FILE_BYTES = 25 * 1024 * 1024;

interface FilesTabProps {
  projectId: string;
  mode: 'admin' | 'accountant';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? (parts.pop() ?? '').toLowerCase() : '';
}

export function FilesTab({ projectId, mode }: FilesTabProps) {
  const { user } = useAuth();
  const currentUserId = user?.id;
  const isAdmin = user?.role === 'admin';

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFileType, setUploadFileType] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [managerViewerIds, setManagerViewerIds] = useState<string[]>([]);
  const [accountantViewerIds, setAccountantViewerIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [deleteAttachmentId, setDeleteAttachmentId] = useState<string | null>(null);
  const [requestDeletionAttachment, setRequestDeletionAttachment] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deletionReason, setDeletionReason] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const viewerDefaultsApplied = useRef(false);

  const attachmentsQuery = useProjectAttachments(projectId, { page, per_page: perPage });
  const projectQuery = useProject(projectId);
  const canUpload = projectQuery.data?.can_add_files === true;
  const uploadMutation = useUploadAttachment();
  const updateViewersMutation = useUpdateAttachmentViewers();
  const deleteMutation = useDeleteAttachment();
  const requestDeletionMutation = useRequestDeletion();

  const attachments = attachmentsQuery.data?.data ?? [];
  const meta = attachmentsQuery.data?.meta;
  const total = meta?.total ?? 0;

  const managerOptions = useMemo(
    () =>
      (projectQuery.data?.managers ?? [])
        .filter((manager): manager is typeof manager & { user_id: string } => Boolean(manager.user_id))
        .map(manager => ({
          value: manager.user_id,
          label: manager.display_name,
          keywords: manager.employee_code,
          role: 'manager' as const,
        })),
    [projectQuery.data?.managers],
  );

  const accountantOptions = useMemo(
    () =>
      (projectQuery.data?.accountants ?? []).map(accountant => ({
        value: accountant.id,
        label: accountant.name,
        keywords: accountant.email,
        role: 'accountant' as const,
      })),
    [projectQuery.data?.accountants],
  );

  const managerLockedIds = useMemo(
    () =>
      currentUserId && managerOptions.some(option => option.value === currentUserId)
        ? [currentUserId]
        : [],
    [currentUserId, managerOptions],
  );

  const accountantLockedIds = useMemo(
    () =>
      currentUserId && accountantOptions.some(option => option.value === currentUserId)
        ? [currentUserId]
        : [],
    [currentUserId, accountantOptions],
  );

  useEffect(() => {
    if (viewerDefaultsApplied.current || !projectQuery.isSuccess) {
      return;
    }
    viewerDefaultsApplied.current = true;
    setManagerViewerIds(managerOptions.map(option => option.value));
    setAccountantViewerIds(accountantOptions.map(option => option.value));
  }, [projectQuery.isSuccess, managerOptions, accountantOptions]);

  const chooseFile = (file: File | null) => {
    if (!file) {
      setUploadFile(null);
      setFileError(null);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setUploadFile(null);
      setFileError('The file may not be larger than 25 MB.');
      return;
    }

    const extension = fileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      setUploadFile(null);
      setFileError('Use a PDF, image, Office document, DWG, or ZIP.');
      return;
    }

    setFileError(null);
    setUploadFile(file);
  };

  const handleUpload = async () => {
    if (!uploadFile || !uploadFileType) {
      toast({ title: 'Please select a file and type', variant: 'destructive' });
      return;
    }

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('file_type', uploadFileType);

    const viewerIds = [
      ...new Set([...managerViewerIds, ...accountantViewerIds, ...managerLockedIds, ...accountantLockedIds]),
    ];
    if (viewerIds.length === 0) {
      formData.append('visible_to_user_ids', '');
    } else {
      viewerIds.forEach(id => formData.append('visible_to_user_ids[]', id));
    }

    uploadMutation.mutate(
      { projectId, data: formData },
      {
        onSuccess: () => {
          setUploadFile(null);
          setUploadFileType('');
          setFileError(null);
          setPage(1);
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        },
      },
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
      },
    );
  };

  return (
    <div className="space-y-6">
      {canUpload && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upload File</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="project-file-input">File</Label>
              <input
                id="project-file-input"
                ref={fileInputRef}
                type="file"
                className="sr-only"
                accept={ACCEPT_EXTENSIONS}
                onChange={event => chooseFile(event.target.files?.[0] ?? null)}
              />
              {uploadFile ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
                  <FileIcon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{uploadFile.name}</p>
                    <p className="text-xs text-muted-foreground">{formatFileSize(uploadFile.size)}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    aria-label="Remove selected file"
                    onClick={() => {
                      chooseFile(null);
                      if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                      }
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDrop={event => {
                    event.preventDefault();
                    setIsDragOver(false);
                    chooseFile(event.dataTransfer.files?.[0] ?? null);
                  }}
                  onDragOver={event => {
                    event.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  className={cn(
                    'flex min-h-[140px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-muted/50 px-4 py-6 text-center transition-colors duration-200',
                    'hover:border-primary/50 hover:bg-muted',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    isDragOver ? 'border-primary bg-primary/10' : 'border-border',
                    fileError && 'border-destructive',
                  )}
                >
                  <Upload className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">
                    Drop a file here or click to browse
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Max 25MB. PDF, images, Office docs, DWG, or ZIP.
                  </span>
                </button>
              )}
              {fileError ? (
                <p className="text-sm text-destructive" role="alert">
                  {fileError}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Max 25MB. PDF, images, Office docs, DWG, or ZIP.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,16rem)_auto] sm:items-end">
              <div className="space-y-2">
                <Label htmlFor="project-file-type">File type</Label>
                <Select value={uploadFileType} onValueChange={setUploadFileType}>
                  <SelectTrigger id="project-file-type" className="h-11">
                    <SelectValue placeholder="Select type..." />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_TYPE_OPTIONS.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                className="min-h-11"
                onClick={handleUpload}
                disabled={!uploadFile || !uploadFileType || uploadMutation.isPending}
              >
                {uploadMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                Upload
              </Button>
            </div>

            <fieldset className="space-y-4 rounded-lg border border-border p-4">
              <legend className="px-1 text-sm font-medium">Visible to</legend>
              <p className="text-xs text-muted-foreground">
                Pick people assigned to this project. Any admin always sees every file. You always
                see files you upload and cannot remove yourself. Leave others empty for admin and
                you only.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <PeoplePicker
                  label="Managers"
                  options={managerOptions}
                  selected={managerViewerIds}
                  onChange={setManagerViewerIds}
                  lockedIds={managerLockedIds}
                  emptyHint="No managers assigned to this project."
                  placeholder="Select managers…"
                  searchPlaceholder="Search managers…"
                />
                <PeoplePicker
                  label="Accountants"
                  options={accountantOptions}
                  selected={accountantViewerIds}
                  onChange={setAccountantViewerIds}
                  lockedIds={accountantLockedIds}
                  emptyHint="No accountants assigned to this project."
                  placeholder="Select accountants…"
                  searchPlaceholder="Search accountants…"
                />
              </div>
            </fieldset>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Project Files ({total})</CardTitle>
        </CardHeader>
        <CardContent>
          {attachmentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : attachmentsQuery.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm text-destructive">Could not load files.</p>
              <Button type="button" variant="outline" onClick={() => attachmentsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : attachments.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <FileIcon className="mx-auto mb-2 h-10 w-10 opacity-50" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No files uploaded yet.</p>
              {canUpload && (
                <p className="mt-1 text-sm">Drop a file above or click the drop zone to add one.</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {attachments.map(attachment => {
                const isUploader = attachment.uploaded_by?.id === currentUserId;
                const canSeeViewers = Boolean(isAdmin || isUploader);

                return (
                <FileRow
                  key={attachment.id}
                  attachment={attachment}
                  mode={mode}
                  canSeeViewers={canSeeViewers}
                  canEditViewers={canSeeViewers}
                  currentUserId={currentUserId}
                  peopleOptions={[...managerOptions, ...accountantOptions]}
                  isUpdatingViewers={
                    updateViewersMutation.isPending &&
                    updateViewersMutation.variables?.attachmentId === attachment.id
                  }
                  onViewersChange={visibleToUserIds =>
                    updateViewersMutation.mutate({
                      projectId,
                      attachmentId: attachment.id,
                      visibleToUserIds,
                    })
                  }
                  onDelete={() => setDeleteAttachmentId(attachment.id)}
                  onRequestDeletion={() =>
                    setRequestDeletionAttachment({
                      id: attachment.id,
                      name: attachment.file_name,
                    })
                  }
                />
                );
              })}
              {meta && (
                <DataTablePagination
                  page={meta.page}
                  perPage={meta.per_page}
                  total={meta.total}
                  totalPages={meta.last_page}
                  onPageChange={setPage}
                  onPerPageChange={size => {
                    setPerPage(size);
                    setPage(1);
                  }}
                  itemLabel={{ singular: 'file', plural: 'files' }}
                  disabled={attachmentsQuery.isFetching}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>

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
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
              onChange={event => setDeletionReason(event.target.value)}
              placeholder="e.g., Outdated version, wrong file uploaded..."
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletionReason('')}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRequestDeletion}
              disabled={!deletionReason.trim() || requestDeletionMutation.isPending}
            >
              {requestDeletionMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Submit Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function viewerRoleLabel(role?: string): string {
  if (role === 'accountant') return 'Accountant';
  if (role === 'manager') return 'Manager';
  return 'Viewer';
}

function ViewerBadge({
  name,
  role,
  onRemove,
  disabled,
}: {
  name: string;
  role?: string;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  const isAccountant = role === 'accountant';
  const roleLabel = viewerRoleLabel(role);

  return (
    <Badge
      variant="outline"
      title={roleLabel}
      className={cn(
        'gap-1 text-[10px] font-normal',
        isAccountant
          ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
          : 'border-primary/40 bg-primary/15 text-primary',
      )}
    >
      <span className="uppercase tracking-wide opacity-70">{isAccountant ? 'Acct' : 'Mgr'}</span>
      <span>{name}</span>
      {onRemove ? (
        <button
          type="button"
          className="rounded-sm p-0.5 hover:bg-background/40 disabled:pointer-events-none disabled:opacity-50"
          aria-label={`Remove ${name} (${roleLabel})`}
          disabled={disabled}
          onClick={onRemove}
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </Badge>
  );
}

function PeoplePicker({
  label,
  options,
  selected,
  onChange,
  lockedIds = [],
  emptyHint,
  placeholder,
  searchPlaceholder,
}: {
  label: string;
  options: PersonOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  lockedIds?: string[];
  emptyHint: string;
  placeholder: string;
  searchPlaceholder: string;
}) {
  const headingId = `visible-to-${label.toLowerCase()}`;
  const locked = new Set(lockedIds.filter(id => options.some(option => option.value === id)));

  const applyChange = (ids: string[]) => {
    const next = new Set(ids);
    locked.forEach(id => next.add(id));
    onChange([...next]);
  };

  return (
    <div className="space-y-2" role="group" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label id={headingId}>{label}</Label>
        {options.length > 0 && (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={() => applyChange(options.map(option => option.value))}
            >
              Select all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              disabled={selected.length === 0 || selected.every(id => locked.has(id))}
              onClick={() => applyChange([])}
            >
              Clear
            </Button>
          </div>
        )}
      </div>
      {options.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyHint}</p>
      ) : (
        <>
          <MultiSelect
            options={options}
            selected={selected}
            onChange={applyChange}
            placeholder={placeholder}
            searchPlaceholder={searchPlaceholder}
            emptyText="No matches."
            className="h-11 w-full"
          />
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selected.map(id => {
                const option = options.find(item => item.value === id);
                if (!option) return null;
                return (
                  <ViewerBadge
                    key={id}
                    name={option.label}
                    role={option.role}
                    onRemove={
                      locked.has(id) ? undefined : () => applyChange(selected.filter(value => value !== id))
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FileRow({
  attachment,
  mode,
  canSeeViewers,
  canEditViewers,
  currentUserId,
  peopleOptions,
  isUpdatingViewers,
  onViewersChange,
  onDelete,
  onRequestDeletion,
}: {
  attachment: ProjectAttachment;
  mode: 'admin' | 'accountant';
  canSeeViewers: boolean;
  canEditViewers: boolean;
  currentUserId?: string;
  peopleOptions: PersonOption[];
  isUpdatingViewers: boolean;
  onViewersChange: (ids: string[]) => void;
  onDelete: () => void;
  onRequestDeletion: () => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const viewers = attachment.visible_to_users ?? [];
  const selectedIds = viewers.map(viewer => viewer.id);
  const remaining = peopleOptions.filter(option => !selectedIds.includes(option.value));
  const remainingManagers = remaining.filter(option => option.role === 'manager');
  const remainingAccountants = remaining.filter(option => option.role === 'accountant');
  const uploaderId = attachment.uploaded_by?.id;
  const canRemoveViewer = (viewerId: string) =>
    canEditViewers && viewerId !== currentUserId && viewerId !== uploaderId;

  const resolveRole = (viewer: ProjectAttachmentViewer): string | undefined => {
    if (viewer.role === 'manager' || viewer.role === 'accountant') {
      return viewer.role;
    }
    return peopleOptions.find(option => option.value === viewer.id)?.role;
  };

  const addPerson = (id: string) => {
    onViewersChange([...selectedIds, id]);
    setAddOpen(false);
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3 hover:bg-muted/50 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <FileIcon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{attachment.file_name}</p>
          <p className="text-xs text-muted-foreground">
            {FILE_TYPE_LABELS[attachment.file_type] ?? attachment.file_type} ·{' '}
            {formatFileSize(attachment.file_size_bytes)}
            {attachment.uploaded_by && ` · ${attachment.uploaded_by.name}`}
          </p>
          {canSeeViewers && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {viewers.length === 0 ? (
              <Badge variant="outline" className="text-[10px]">
                Admin only
              </Badge>
            ) : (
              viewers.map(viewer => (
                <ViewerBadge
                  key={viewer.id}
                  name={viewer.name}
                  role={resolveRole(viewer)}
                  disabled={isUpdatingViewers}
                  onRemove={
                    canRemoveViewer(viewer.id)
                      ? () => onViewersChange(selectedIds.filter(id => id !== viewer.id))
                      : undefined
                  }
                />
              ))
            )}
            {canEditViewers && remaining.length > 0 && (
              <Popover open={addOpen} onOpenChange={setAddOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px]"
                    disabled={isUpdatingViewers}
                    aria-label={`Add people who can see ${attachment.file_name}`}
                  >
                    {isUpdatingViewers ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    Add
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search people…" />
                    <CommandList>
                      <CommandEmpty>No matches.</CommandEmpty>
                      {remainingManagers.length > 0 && (
                        <CommandGroup heading="Managers">
                          {remainingManagers.map(option => (
                            <CommandItem
                              key={option.value}
                              value={`${option.label} ${option.keywords ?? ''} manager`}
                              onSelect={() => addPerson(option.value)}
                            >
                              {option.label}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      )}
                      {remainingAccountants.length > 0 && (
                        <CommandGroup heading="Accountants">
                          {remainingAccountants.map(option => (
                            <CommandItem
                              key={option.value}
                              value={`${option.label} ${option.keywords ?? ''} accountant`}
                              onSelect={() => addPerson(option.value)}
                            >
                              {option.label}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      )}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            )}
          </div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label={`Download ${attachment.file_name}`}
          onClick={() => window.open(attachment.download_url, '_blank')}
        >
          <Download className="h-4 w-4" />
        </Button>
        {mode === 'admin' ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 text-destructive hover:text-destructive"
            aria-label={`Delete ${attachment.file_name}`}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11"
            aria-label={`Request deletion of ${attachment.file_name}`}
            onClick={onRequestDeletion}
          >
            <FileWarning className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
