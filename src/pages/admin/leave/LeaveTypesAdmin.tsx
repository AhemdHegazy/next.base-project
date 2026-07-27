/**
 * Leave module — Leave types admin (/admin/leave/types).
 *
 * Admin-curated catalog of leave types: create / edit via Dialog,
 * activate / deactivate inline, delete guarded by usage counts
 * (the backend refuses to delete a type with requests or balances —
 * the row action is disabled up-front and the 422 is surfaced if it
 * slips through anyway).
 */

import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Loader2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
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
  useCreateLeaveType,
  useDeleteLeaveType,
  useLeaveTypes,
  useUpdateLeaveType,
} from '@/hooks/useLeave';
import type { LeaveType, LeaveTypePayload } from '@/types/leave';

// ---------------------------------------------------------------------------
// Dialog form schema — numeric fields kept as strings so empty inputs
// round-trip cleanly, converted in toPayload().
// ---------------------------------------------------------------------------

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const leaveTypeFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Code is required')
    .max(50, 'Max 50 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, dashes and underscores'),
  name_en: z.string().trim().min(1, 'English name is required').max(150, 'Max 150 characters'),
  name_ar: z.string().trim().max(150, 'Max 150 characters'),
  description: z.string().trim().max(1000, 'Max 1000 characters'),
  is_paid: z.boolean(),
  requires_attachment: z.boolean(),
  allow_half_day: z.boolean(),
  allow_negative_balance: z.boolean(),
  deduct_from_balance: z.boolean(),
  default_days_per_year: z
    .string()
    .trim()
    .refine(
      v => v === '' || (!Number.isNaN(Number(v)) && Number(v) >= 0),
      'Must be a non-negative number',
    ),
  color: z.string().regex(HEX_COLOR, 'Hex color like #2563eb'),
  sort_order: z
    .string()
    .trim()
    .refine(
      v => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 0),
      'Must be a non-negative whole number',
    ),
});

type LeaveTypeFormValues = z.infer<typeof leaveTypeFormSchema>;

const FORM_FIELD_KEYS = Object.keys(leaveTypeFormSchema.shape) as Array<keyof LeaveTypeFormValues>;

function toPayload(values: LeaveTypeFormValues, isEdit: boolean): LeaveTypePayload {
  const payload: LeaveTypePayload = {
    name_en: values.name_en,
    name_ar: values.name_ar || null,
    description: values.description || null,
    is_paid: values.is_paid,
    requires_attachment: values.requires_attachment,
    allow_half_day: values.allow_half_day,
    allow_negative_balance: values.allow_negative_balance,
    deduct_from_balance: values.deduct_from_balance,
    default_days_per_year:
      values.default_days_per_year === '' ? null : Number(values.default_days_per_year),
    color: values.color,
    sort_order: values.sort_order === '' ? 0 : Number(values.sort_order),
  };
  if (!isEdit) {
    payload.code = values.code;
  }
  return payload;
}

type DialogState = { mode: 'create' } | { mode: 'edit'; type: LeaveType };

export default function LeaveTypesAdminPage() {
  const { data, isLoading, isError, refetch } = useLeaveTypes();
  const toggleMutation = useUpdateLeaveType();
  const deleteMutation = useDeleteLeaveType();

  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LeaveType | null>(null);

  const types = useMemo(
    () =>
      [...(data ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order || a.name_en.localeCompare(b.name_en),
      ),
    [data],
  );

  const isInUse = (type: LeaveType) =>
    (type.requests_count ?? 0) > 0 || (type.balances_count ?? 0) > 0;

  const handleToggleActive = (type: LeaveType) => {
    toggleMutation.mutate(
      { id: type.id, payload: { is_active: !type.is_active } },
      {
        onSuccess: updated => {
          toast.success(`${updated.name_en} ${updated.is_active ? 'activated' : 'deactivated'}.`);
        },
        onError: error => {
          toast.error(apiErrorMessage(error, 'Failed to update leave type.'));
        },
      },
    );
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name_en} deleted.`);
        setPendingDelete(null);
      },
      onError: error => {
        if (error instanceof LaravelApiError && error.code === 'LEAVE_TYPE_IN_USE') {
          toast.error(error.message);
        } else {
          toast.error(
            apiErrorMessage(error, 'Failed to delete leave type. If it is in use, deactivate it instead.'),
          );
        }
        setPendingDelete(null);
      },
    });
  };

  return (
    <AdminLayout title="Leave types">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? 'Loading…'
              : `${types.length} ${types.length === 1 ? 'type' : 'types'} configured. Types in use can't be deleted — deactivate them instead.`}
          </p>
          <Button onClick={() => setDialogState({ mode: 'create' })}>
            <Plus className="mr-2 h-4 w-4" />
            Add leave type
          </Button>
        </div>

        {/*
          Pagination intentionally skipped: leave types are a short,
          admin-curated fixed-config catalog (a handful of rows, bounded by
          configuration rather than user activity) — the CLAUDE.md
          fixed-config exception to the mandatory-pagination rule.
        */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : types.length === 0 ? (
              <EmptyState onCreate={() => setDialogState({ mode: 'create' })} />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Code</TableHead>
                        <TableHead>Configuration</TableHead>
                        <TableHead className="text-right">Default days/yr</TableHead>
                        <TableHead>Active</TableHead>
                        <TableHead className="w-[60px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {types.map(type => (
                        <TableRow key={type.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <span
                                className="h-3 w-3 flex-shrink-0 rounded-full"
                                // Leave-type accent color is admin-configured data.
                                style={{ backgroundColor: type.color }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div className="font-medium">{type.name_en}</div>
                                {type.name_ar && (
                                  <div className="text-xs text-muted-foreground" dir="rtl">
                                    {type.name_ar}
                                  </div>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {type.code}
                          </TableCell>
                          <TableCell>
                            <ConfigBadges type={type} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {type.default_days_per_year ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Switch
                              checked={type.is_active}
                              onCheckedChange={() => handleToggleActive(type)}
                              disabled={
                                toggleMutation.isPending &&
                                toggleMutation.variables?.id === type.id
                              }
                              aria-label={`Toggle ${type.name_en} active`}
                            />
                          </TableCell>
                          <TableCell>
                            <RowActions
                              type={type}
                              inUse={isInUse(type)}
                              onEdit={() => setDialogState({ mode: 'edit', type })}
                              onDelete={() => setPendingDelete(type)}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {types.map(type => (
                    <div key={type.id} className="rounded-lg border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-3 w-3 flex-shrink-0 rounded-full"
                            style={{ backgroundColor: type.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="font-medium">{type.name_en}</div>
                            <div className="font-mono text-xs text-muted-foreground">{type.code}</div>
                          </div>
                        </div>
                        <Switch
                          checked={type.is_active}
                          onCheckedChange={() => handleToggleActive(type)}
                          disabled={
                            toggleMutation.isPending && toggleMutation.variables?.id === type.id
                          }
                          aria-label={`Toggle ${type.name_en} active`}
                        />
                      </div>
                      <div className="mt-3">
                        <ConfigBadges type={type} />
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          Default days/yr:{' '}
                          <span className="font-medium text-foreground">
                            {type.default_days_per_year ?? '—'}
                          </span>
                        </span>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDialogState({ mode: 'edit', type })}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            disabled={isInUse(type)}
                            title={isInUse(type) ? 'In use — deactivate instead' : undefined}
                            onClick={() => setPendingDelete(type)}
                          >
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create / edit dialog — keyed so the form remounts fresh per target */}
      {dialogState !== null && (
        <LeaveTypeDialog
          key={dialogState.mode === 'edit' ? dialogState.type.id : 'create'}
          initial={dialogState.mode === 'edit' ? dialogState.type : null}
          onClose={() => setDialogState(null)}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={open => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete leave type?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes <strong>{pendingDelete?.name_en}</strong>. The backend
              refuses to delete a type that has requests or balances — deactivate it instead if
              it has history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete type'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

// ---------------------------------------------------------------------------
// Row pieces
// ---------------------------------------------------------------------------

function ConfigBadges({ type }: { type: LeaveType }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant={type.is_paid ? 'default' : 'secondary'} className="text-[10px]">
        {type.is_paid ? 'Paid' : 'Unpaid'}
      </Badge>
      {type.requires_attachment && (
        <Badge variant="outline" className="text-[10px]">
          <Paperclip className="mr-1 h-3 w-3" />
          Attachment
        </Badge>
      )}
      {type.allow_half_day && (
        <Badge variant="outline" className="text-[10px]">
          Half-day
        </Badge>
      )}
      {type.allow_negative_balance && (
        <Badge variant="outline" className="text-[10px]">
          Negative ok
        </Badge>
      )}
      {!type.deduct_from_balance && (
        <Badge variant="outline" className="text-[10px]">
          No deduction
        </Badge>
      )}
    </div>
  );
}

function RowActions({
  type,
  inUse,
  onEdit,
  onDelete,
}: {
  type: LeaveType;
  inUse: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Open actions for ${type.name_en}`}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="mr-2 h-4 w-4" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          disabled={inUse}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
        {inUse && (
          <p className="px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">
            In use — deactivate instead
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------------------------------------------------------------------
// Create / edit dialog
// ---------------------------------------------------------------------------

function LeaveTypeDialog({
  initial,
  onClose,
}: {
  initial: LeaveType | null;
  onClose: () => void;
}) {
  const isEdit = initial !== null;
  const createMutation = useCreateLeaveType();
  const updateMutation = useUpdateLeaveType();

  const defaultValues = useMemo<LeaveTypeFormValues>(
    () =>
      initial
        ? {
            code: initial.code,
            name_en: initial.name_en,
            name_ar: initial.name_ar ?? '',
            description: initial.description ?? '',
            is_paid: initial.is_paid,
            requires_attachment: initial.requires_attachment,
            allow_half_day: initial.allow_half_day,
            allow_negative_balance: initial.allow_negative_balance,
            deduct_from_balance: initial.deduct_from_balance,
            default_days_per_year:
              initial.default_days_per_year === null ? '' : String(initial.default_days_per_year),
            color: HEX_COLOR.test(initial.color) ? initial.color : '#2563eb',
            sort_order: String(initial.sort_order ?? 0),
          }
        : {
            code: '',
            name_en: '',
            name_ar: '',
            description: '',
            is_paid: true,
            requires_attachment: false,
            allow_half_day: true,
            allow_negative_balance: false,
            deduct_from_balance: true,
            default_days_per_year: '',
            color: '#2563eb',
            sort_order: '0',
          },
    [initial],
  );

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<LeaveTypeFormValues>({
    resolver: zodResolver(leaveTypeFormSchema),
    defaultValues,
  });

  const colorValue = watch('color');
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const onSubmit = handleSubmit(values => {
    const onError = (error: unknown) => {
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR' && error.details) {
        const details = error.details as Record<string, string[]>;
        let mapped = false;
        for (const [field, messages] of Object.entries(details)) {
          if ((FORM_FIELD_KEYS as string[]).includes(field) && messages[0]) {
            setError(field as keyof LeaveTypeFormValues, { type: 'server', message: messages[0] });
            mapped = true;
          }
        }
        if (mapped) {
          toast.error('Please fix the highlighted fields.');
          return;
        }
      }
      toast.error(apiErrorMessage(error, 'Failed to save leave type.'));
    };

    if (isEdit && initial) {
      updateMutation.mutate(
        { id: initial.id, payload: toPayload(values, true) },
        {
          onSuccess: updated => {
            toast.success(`${updated.name_en} updated.`);
            onClose();
          },
          onError,
        },
      );
    } else {
      createMutation.mutate(toPayload(values, false), {
        onSuccess: created => {
          toast.success(`${created.name_en} created.`);
          onClose();
        },
        onError,
      });
    }
  });

  return (
    <Dialog open onOpenChange={open => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${initial?.name_en}` : 'Add leave type'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'The code is fixed after creation; everything else can change.'
              : 'Defines a category of leave employees can request.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code" required={!isEdit} error={errors.code?.message}>
              <Input
                placeholder="annual"
                className="font-mono"
                disabled={isEdit}
                {...register('code')}
              />
            </Field>
            <Field label="Sort order" error={errors.sort_order?.message}>
              <Input type="number" min={0} step={1} inputMode="numeric" {...register('sort_order')} />
            </Field>
            <Field label="Name (English)" required error={errors.name_en?.message}>
              <Input placeholder="Annual leave" {...register('name_en')} />
            </Field>
            <Field label="Name (Arabic)" error={errors.name_ar?.message}>
              <Input dir="rtl" {...register('name_ar')} />
            </Field>
          </div>

          <Field label="Description" error={errors.description?.message}>
            <Textarea rows={2} placeholder="When should employees pick this type?" {...register('description')} />
          </Field>

          <div className="grid gap-2">
            <SwitchField
              control={control}
              name="is_paid"
              label="Paid"
              hint="Paid leave keeps the salary running for the days taken."
            />
            <SwitchField
              control={control}
              name="requires_attachment"
              label="Attachment required"
              hint="Requests must include a supporting document (e.g. medical note)."
            />
            <SwitchField
              control={control}
              name="allow_half_day"
              label="Allow half-days"
              hint="Requests may start or end with a half-day."
            />
            <SwitchField
              control={control}
              name="allow_negative_balance"
              label="Allow negative balance"
              hint="Approvals may push the available balance below zero."
            />
            <SwitchField
              control={control}
              name="deduct_from_balance"
              label="Deduct from balance"
              hint="Approved days are subtracted from the yearly allocation."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Default days / year"
              error={errors.default_days_per_year?.message}
            >
              <Input
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                placeholder="No default"
                {...register('default_days_per_year')}
              />
              <p className="text-xs text-muted-foreground">
                Seeds bulk allocation. Leave blank for no default.
              </p>
            </Field>
            <Field label="Color" error={errors.color?.message}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={HEX_COLOR.test(colorValue) ? colorValue : '#2563eb'}
                  onChange={event =>
                    setValue('color', event.target.value, { shouldValidate: true })
                  }
                  className="h-9 w-12 flex-shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
                  aria-label="Pick a color"
                />
                <Input placeholder="#2563eb" className="font-mono" {...register('color')} />
              </div>
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Create type'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function SwitchField({
  control,
  name,
  label,
  hint,
}: {
  // Typed to this dialog's form — page-local helper, not a shared component.
  control: import('react-hook-form').Control<LeaveTypeFormValues>;
  name: 'is_paid' | 'requires_attachment' | 'allow_half_day' | 'allow_negative_balance' | 'deduct_from_balance';
  label: string;
  hint: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={label} />
        </div>
      )}
    />
  );
}

// ---------------------------------------------------------------------------
// Local states
// ---------------------------------------------------------------------------

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-3 w-3 rounded-full" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-6 w-10 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load leave types. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <Tags className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">No leave types yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Create your first leave type so employees can start requesting leave.
        </p>
      </div>
      <Button onClick={onCreate}>
        <Plus className="mr-2 h-4 w-4" />
        Add leave type
      </Button>
    </div>
  );
}
