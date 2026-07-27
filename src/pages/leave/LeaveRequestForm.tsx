/**
 * Leave module — "Request leave" form (/leave/new).
 *
 * Employee-facing: engineers get the slim self-service shell; admins and
 * managers keep their management shell (AdminLayout auto-delegates to the
 * manager rail for managers).
 *
 * The attachment lives OUTSIDE react-hook-form as component state — file
 * inputs don't zod well; the 10 MB / required-attachment checks happen at
 * pick + submit time instead.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format, parseISO } from 'date-fns';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Info,
  Loader2,
  Paperclip,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { UserLayout } from '@/components/layout/UserLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import { useAuth } from '@/contexts/AuthContext';
import {
  useLeaveDurationPreview,
  useLeaveTypes,
  useMyLeaveBalances,
  useSubmitLeaveRequest,
} from '@/hooks/useLeave';
import { LaravelApiError, apiErrorMessage } from '@/integrations/laravel/client';
import {
  formValuesToSubmitPayload,
  leaveRequestFormDefaults,
  leaveRequestFormSchema,
  type LeaveRequestFormValues,
} from './leaveRequestFormSchema';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.webp';

/** Fields the server may return 422 details for that map 1:1 onto the form. */
const SERVER_MAPPABLE_FIELDS: ReadonlyArray<keyof LeaveRequestFormValues> = [
  'leave_type_id',
  'start_date',
  'end_date',
  'start_half_day',
  'end_half_day',
  'reason',
];

/** 12.5 → "12.5", 12 → "12" — balances come back with half-day fractions. */
function formatDays(n: number): string {
  // Round away float noise while keeping .5 half-day steps.
  return String(Math.round(n * 2) / 2);
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function LeaveRequestFormPage() {
  const { user } = useAuth();
  // Engineers get the slim self-service shell; admins/managers keep theirs.
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;
  const navigate = useNavigate();

  const {
    data: allLeaveTypes,
    isLoading: typesLoading,
    isError: typesError,
    refetch: refetchTypes,
  } = useLeaveTypes();
  // The backend returns the FULL catalog (incl. inactive) to admins for
  // the management screen — only active types are selectable here.
  const leaveTypes = allLeaveTypes?.filter(t => t.is_active);
  const { data: myBalances } = useMyLeaveBalances();
  const submitMutation = useSubmitLeaveRequest();

  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<LeaveRequestFormValues>({
    resolver: zodResolver(leaveRequestFormSchema),
    defaultValues: leaveRequestFormDefaults,
  });

  const [typeId, startDate, endDate, startHalfDay, endHalfDay] = watch([
    'leave_type_id',
    'start_date',
    'end_date',
    'start_half_day',
    'end_half_day',
  ]);

  const selectedType = leaveTypes?.find(t => t.id === typeId);
  const sameDay = !!startDate && startDate === endDate;

  // Half-day flags are only meaningful when the type allows them — force
  // them off whenever the selected type forbids half days.
  useEffect(() => {
    if (selectedType && !selectedType.allow_half_day) {
      if (getValues('start_half_day')) setValue('start_half_day', false);
      if (getValues('end_half_day')) setValue('end_half_day', false);
    }
  }, [selectedType, getValues, setValue]);

  // Single-day requests only expose the first checkbox — clear the hidden one.
  useEffect(() => {
    if (sameDay && getValues('end_half_day')) {
      setValue('end_half_day', false);
    }
  }, [sameDay, getValues, setValue]);

  // Live server-side duration preview (authoritative — matches submit).
  const previewQuery = useLeaveDurationPreview({
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    start_half_day: startHalfDay,
    end_half_day: endHalfDay,
  });
  const preview = previewQuery.data;

  const balanceRow = myBalances?.find(b => b.leave_type_id === typeId);
  const deductsFromBalance = selectedType ? selectedType.deduct_from_balance : true;
  const availableDays = balanceRow?.available_days ?? 0;
  const requestedDays = preview?.total ?? null;
  const remainingAfter = requestedDays === null ? null : availableDays - requestedDays;
  const goesNegative =
    !!selectedType && deductsFromBalance && remainingAfter !== null && remainingAfter < 0;

  const handleFilePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset so re-picking the same file fires change again.
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error('Attachment must be 10 MB or smaller.');
      return;
    }
    setAttachment(file);
    setAttachmentError(null);
  };

  const onSubmit = handleSubmit(values => {
    if (selectedType?.requires_attachment && !attachment) {
      setAttachmentError('This leave type requires a supporting document.');
      toast.error('Please attach a supporting document.');
      return;
    }

    submitMutation.mutate(formValuesToSubmitPayload(values, attachment), {
      onSuccess: created => {
        toast.success(`Leave request ${created.request_number} submitted.`);
        navigate(`/leave/requests/${created.id}`);
      },
      onError: error => {
        if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
          const details = error.details as Record<string, string[]> | undefined;
          if (details) {
            let mappedAny = false;
            for (const [field, messages] of Object.entries(details)) {
              if (field === 'attachment') {
                setAttachmentError(messages[0]);
                mappedAny = true;
              } else if (
                (SERVER_MAPPABLE_FIELDS as readonly string[]).includes(field)
              ) {
                setError(field as keyof LeaveRequestFormValues, {
                  type: 'server',
                  message: messages[0],
                });
                mappedAny = true;
              }
            }
            toast.error(
              mappedAny ? 'Please fix the highlighted fields.' : apiErrorMessage(error),
            );
            return;
          }
        }
        // Domain errors (INSUFFICIENT_BALANCE, OVERLAPPING_REQUEST,
        // ATTACHMENT_REQUIRED, NO_WORKING_DAYS, HALF_DAY_NOT_ALLOWED,
        // LEAVE_TYPE_INACTIVE, EMPLOYEE_INACTIVE) arrive as LaravelApiError
        // with a human message.
        if (error instanceof LaravelApiError) {
          toast.error(error.message);
          return;
        }
        toast.error(apiErrorMessage(error));
      },
    });
  });

  const isSubmitting = submitMutation.isPending;

  if (typesError) {
    return (
      <Layout title="Request leave">
        <div className="mx-auto max-w-3xl">
          <ErrorState onRetry={() => refetchTypes()} />
        </div>
      </Layout>
    );
  }

  if (typesLoading) {
    return (
      <Layout title="Request leave">
        <FormSkeleton />
      </Layout>
    );
  }

  if (!leaveTypes || leaveTypes.length === 0) {
    return (
      <Layout title="Request leave">
        <div className="mx-auto max-w-3xl">
          <EmptyState />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Request leave">
      <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-6 pb-24">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/leave">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to leave
            </Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Request leave</CardTitle>
            <CardDescription>
              Weekends and public holidays are excluded automatically — only working
              days count against your balance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Leave type" required error={errors.leave_type_id?.message}>
              <Controller
                control={control}
                name="leave_type_id"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={v => field.onChange(v)}
                    disabled={isSubmitting}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a leave type…" />
                    </SelectTrigger>
                    <SelectContent>
                      {leaveTypes.map(type => (
                        <SelectItem key={type.id} value={type.id}>
                          <span className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: type.color }}
                            />
                            {type.name_en}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {selectedType && !selectedType.deduct_from_balance && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Does not consume balance.
                </p>
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date" required error={errors.start_date?.message}>
                <Controller
                  control={control}
                  name="start_date"
                  render={({ field }) => (
                    <DatePickerInput
                      value={field.value ? parseISO(field.value) : null}
                      onChange={date =>
                        field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                      }
                      placeholder="Pick a start date"
                      disabled={isSubmitting}
                    />
                  )}
                />
              </Field>
              <Field label="End date" required error={errors.end_date?.message}>
                <Controller
                  control={control}
                  name="end_date"
                  render={({ field }) => (
                    <DatePickerInput
                      value={field.value ? parseISO(field.value) : null}
                      onChange={date =>
                        field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                      }
                      placeholder="Pick an end date"
                      minDate={startDate ? parseISO(startDate) : undefined}
                      disabled={isSubmitting}
                    />
                  )}
                />
              </Field>
            </div>

            {selectedType?.allow_half_day && (
              <div className="space-y-2">
                <Controller
                  control={control}
                  name="start_half_day"
                  render={({ field }) => (
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={checked => field.onChange(checked === true)}
                        disabled={isSubmitting}
                      />
                      First day is a half day
                    </label>
                  )}
                />
                {!sameDay && (
                  <Controller
                    control={control}
                    name="end_half_day"
                    render={({ field }) => (
                      <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={checked => field.onChange(checked === true)}
                          disabled={isSubmitting}
                        />
                        Last day is a half day
                      </label>
                    )}
                  />
                )}
              </div>
            )}

            <Field label="Reason" required error={errors.reason?.message}>
              <Textarea
                rows={4}
                maxLength={2000}
                placeholder="Why are you requesting this leave?"
                disabled={isSubmitting}
                {...register('reason')}
              />
            </Field>

            <Field
              label="Attachment"
              required={selectedType?.requires_attachment}
              error={attachmentError ?? undefined}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_EXTENSIONS}
                className="hidden"
                onChange={handleFilePick}
              />
              {attachment ? (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Paperclip
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm">{attachment.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatFileSize(attachment.size)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 shrink-0 p-0"
                    onClick={() => setAttachment(null)}
                    disabled={isSubmitting}
                    aria-label="Remove attachment"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSubmitting}
                  className={cn(
                    'flex w-full flex-col items-center gap-1 rounded-md border border-dashed px-4 py-6 text-sm text-muted-foreground transition-colors hover:bg-muted/50',
                    attachmentError ? 'border-destructive' : 'border-border',
                  )}
                >
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                  <span>Choose a file…</span>
                  <span className="text-xs">PDF, PNG, JPG or WEBP — max 10 MB</span>
                </button>
              )}
              {selectedType?.requires_attachment && !attachmentError && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  This leave type requires a supporting document.
                </p>
              )}
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Duration &amp; balance</CardTitle>
            <CardDescription>
              Calculated by the server — the same numbers used when your request is
              reviewed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Duration preview */}
            {!startDate || !endDate ? (
              <p className="text-sm text-muted-foreground">
                Pick a start and end date to see the working-day count.
              </p>
            ) : previewQuery.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Calculating duration…
              </p>
            ) : previewQuery.isError ? (
              <p className="text-sm text-muted-foreground">
                Couldn't calculate the duration for this range.
              </p>
            ) : preview ? (
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {formatDays(preview.total)} working {preview.total === 1 ? 'day' : 'days'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {preview.calendar_days} calendar {preview.calendar_days === 1 ? 'day' : 'days'}
                  {' — excludes '}
                  {preview.weekend_days} weekend {preview.weekend_days === 1 ? 'day' : 'days'}
                  {' and '}
                  {preview.holidays} public {preview.holidays === 1 ? 'holiday' : 'holidays'}.
                </p>
                {preview.total === 0 && (
                  <p className="text-sm text-destructive">
                    The selected range contains no working days.
                  </p>
                )}
              </div>
            ) : null}

            {/* Balance panel — only for types that consume balance */}
            {selectedType && deductsFromBalance && (
              <div className="space-y-3 border-t border-border pt-4">
                <dl className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Available</dt>
                    <dd className="font-medium">{formatDays(availableDays)} days</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Requested</dt>
                    <dd className="font-medium">
                      {requestedDays === null ? '—' : `${formatDays(requestedDays)} days`}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Remaining after approval</dt>
                    <dd
                      className={cn(
                        'font-medium',
                        remainingAfter !== null && remainingAfter < 0 && 'text-destructive',
                      )}
                    >
                      {remainingAfter === null ? '—' : `${formatDays(remainingAfter)} days`}
                    </dd>
                  </div>
                </dl>

                {goesNegative && !selectedType.allow_negative_balance && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <AlertTitle>Insufficient balance</AlertTitle>
                    <AlertDescription>
                      This request exceeds your available balance and will be rejected
                      when submitted.
                    </AlertDescription>
                  </Alert>
                )}
                {goesNegative && selectedType.allow_negative_balance && (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <AlertTitle>Balance will go negative</AlertTitle>
                    <AlertDescription className="text-muted-foreground">
                      This leave type allows a negative balance — if approved, your
                      balance will drop below zero.
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 p-4 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/leave')}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit request
            </Button>
          </div>
        </div>
      </form>
    </Layout>
  );
}

function Field({
  label,
  required,
  error,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs font-medium">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Skeleton className="h-9 w-32" />
      <Skeleton className="h-96 w-full" />
      <Skeleton className="h-40 w-full" />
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

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <CalendarDays className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">No leave types available</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Ask your administrator to configure leave types before requesting leave.
        </p>
      </div>
    </div>
  );
}
