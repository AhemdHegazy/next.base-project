/**
 * Leave module — Public holidays admin (/admin/leave/holidays).
 *
 * Yearly calendar of company/national holidays. Holidays (like weekends)
 * are excluded when the backend computes a leave request's working-day
 * duration, so keeping this list current keeps deductions honest.
 */

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CalendarDays, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DatePickerInput } from '@/components/ui/date-picker-input';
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
  useCreatePublicHoliday,
  useDeletePublicHoliday,
  usePublicHolidays,
  useUpdatePublicHoliday,
} from '@/hooks/useLeave';
import type { PublicHoliday } from '@/types/leave';

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR - 3 + i);

type DialogState = { mode: 'create' } | { mode: 'edit'; holiday: PublicHoliday };

export default function PublicHolidaysAdminPage() {
  const [year, setYear] = useState<number>(CURRENT_YEAR);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const { data, isLoading, isError, refetch, isFetching } = usePublicHolidays({
    year,
    page,
    per_page: perPage,
  });

  const deleteMutation = useDeletePublicHoliday();

  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PublicHoliday | null>(null);

  const holidays = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = data?.meta?.last_page ?? 1;

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name} deleted.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(apiErrorMessage(error, 'Failed to delete holiday.'));
        setPendingDelete(null);
      },
    });
  };

  return (
    <AdminLayout title="Public holidays">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">
              {isLoading
                ? 'Loading…'
                : `${total} ${total === 1 ? 'holiday' : 'holidays'} in ${year}`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Holidays are excluded from leave duration — a request spanning a holiday doesn't
              consume a leave day for it.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={String(year)}
              onValueChange={value => {
                setYear(Number(value));
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[110px]" aria-label="Filter by year">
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
            <Button onClick={() => setDialogState({ mode: 'create' })}>
              <Plus className="mr-2 h-4 w-4" />
              Add holiday
            </Button>
          </div>
        </div>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : holidays.length === 0 ? (
              <EmptyState year={year} onCreate={() => setDialogState({ mode: 'create' })} />
            ) : (
              <div className={cn(isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Arabic name</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="w-[100px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {holidays.map(holiday => (
                        <TableRow key={holiday.id}>
                          <TableCell>
                            <div className="font-medium">
                              {format(parseISO(holiday.date), 'MMM d, yyyy')}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {format(parseISO(holiday.date), 'EEEE')}
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">{holiday.name}</TableCell>
                          <TableCell dir="rtl" className="text-right text-muted-foreground sm:text-left">
                            {holiday.name_ar ?? '—'}
                          </TableCell>
                          <TableCell className="max-w-[280px] truncate text-muted-foreground">
                            {holiday.notes ?? '—'}
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${holiday.name}`}
                                onClick={() => setDialogState({ mode: 'edit', holiday })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive hover:text-destructive"
                                aria-label={`Delete ${holiday.name}`}
                                onClick={() => setPendingDelete(holiday)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {holidays.map(holiday => (
                    <div key={holiday.id} className="rounded-lg border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium">{holiday.name}</div>
                          {holiday.name_ar && (
                            <div className="text-xs text-muted-foreground" dir="rtl">
                              {holiday.name_ar}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-shrink-0 gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${holiday.name}`}
                            onClick={() => setDialogState({ mode: 'edit', holiday })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            aria-label={`Delete ${holiday.name}`}
                            onClick={() => setPendingDelete(holiday)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {format(parseISO(holiday.date), 'EEEE, MMM d, yyyy')}
                      </p>
                      {holiday.notes && (
                        <p className="mt-1 text-xs text-muted-foreground">{holiday.notes}</p>
                      )}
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
                  itemLabel={{ singular: 'holiday', plural: 'holidays' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add / edit dialog — keyed so state resets per target */}
      {dialogState !== null && (
        <HolidayDialog
          key={dialogState.mode === 'edit' ? dialogState.holiday.id : 'create'}
          initial={dialogState.mode === 'edit' ? dialogState.holiday : null}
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
            <AlertDialogTitle>Delete holiday?</AlertDialogTitle>
            <AlertDialogDescription>
              Removing <strong>{pendingDelete?.name}</strong>
              {pendingDelete && (
                <> ({format(parseISO(pendingDelete.date), 'MMM d, yyyy')})</>
              )}{' '}
              means future leave requests will count that date as a working day. Already-stored
              request durations are not recalculated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete holiday'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

// ---------------------------------------------------------------------------
// Add / edit dialog
// ---------------------------------------------------------------------------

function HolidayDialog({
  initial,
  onClose,
}: {
  initial: PublicHoliday | null;
  onClose: () => void;
}) {
  const isEdit = initial !== null;
  const createMutation = useCreatePublicHoliday();
  const updateMutation = useUpdatePublicHoliday();

  const [date, setDate] = useState<Date | null>(initial ? parseISO(initial.date) : null);
  const [name, setName] = useState(initial?.name ?? '');
  const [nameAr, setNameAr] = useState(initial?.name_ar ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const saving = createMutation.isPending || updateMutation.isPending;
  const canSubmit = Boolean(date && name.trim());
  const isPastMonth =
    date !== null &&
    date < new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const handleSubmit = () => {
    const nextErrors: Record<string, string> = {};
    if (!date) nextErrors.date = 'Pick a date';
    if (!name.trim()) nextErrors.name = 'Name is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !date) return;

    const payload = {
      name: name.trim(),
      name_ar: nameAr.trim() || null,
      date: format(date, 'yyyy-MM-dd'),
      notes: notes.trim() || null,
    };

    const onError = (error: unknown) => {
      // A duplicate date comes back as a 422 keyed on `date`.
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR' && error.details) {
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
      toast.error(apiErrorMessage(error, 'Failed to save holiday.'));
    };

    if (isEdit && initial) {
      updateMutation.mutate(
        { id: initial.id, payload },
        {
          onSuccess: updated => {
            toast.success(`${updated.name} updated.`);
            onClose();
          },
          onError,
        },
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: created => {
          toast.success(`${created.name} added.`);
          onClose();
        },
        onError,
      });
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${initial?.name}` : 'Add holiday'}</DialogTitle>
          <DialogDescription>
            Days listed here are skipped when leave duration is calculated.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              Date<span className="ml-0.5 text-destructive">*</span>
            </Label>
            <DatePickerInput
              value={date}
              onChange={picked => setDate(picked ?? null)}
              placeholder="Pick the holiday date"
            />
            {errors.date && <p className="text-xs text-destructive">{errors.date}</p>}
            {isPastMonth && (
              <Alert className="mt-2">
                <AlertDescription className="text-xs leading-relaxed">
                  This date is in a past month. Hours already logged and approved on
                  that day will be re-counted as overtime in reports and project
                  costs. Issued payroll slips stay frozen.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="holiday-name">
                Name<span className="ml-0.5 text-destructive">*</span>
              </Label>
              <Input
                id="holiday-name"
                placeholder="Eid al-Fitr"
                value={name}
                onChange={event => setName(event.target.value)}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="holiday-name-ar">Arabic name</Label>
              <Input
                id="holiday-name-ar"
                dir="rtl"
                value={nameAr}
                onChange={event => setNameAr(event.target.value)}
              />
              {errors.name_ar && <p className="text-xs text-destructive">{errors.name_ar}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="holiday-notes">Notes</Label>
            <Textarea
              id="holiday-notes"
              rows={2}
              placeholder="Optional context — e.g. announced by decree"
              value={notes}
              onChange={event => setNotes(event.target.value)}
            />
            {errors.notes && <p className="text-xs text-destructive">{errors.notes}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving || !canSubmit}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? 'Save changes' : 'Add holiday'}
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
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load public holidays. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ year, onCreate }: { year: number; onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <CalendarDays className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">No holidays in {year}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Add the official holidays so leave requests don't deduct days for them.
        </p>
      </div>
      <Button onClick={onCreate}>
        <Plus className="mr-2 h-4 w-4" />
        Add holiday
      </Button>
    </div>
  );
}
