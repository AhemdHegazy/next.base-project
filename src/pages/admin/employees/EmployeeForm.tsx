/**
 * Phase 1 Task 01-05 — Employee create / edit form
 *
 * Used at:
 *   /admin/employees/new        — create mode
 *   /admin/employees/:id/edit   — edit mode
 *
 * - Sectioned card layout (Basic / Employment / Contact / Account)
 * - react-hook-form + zod validation mirroring StoreEmployeeRequest
 * - Money captured in EGP, converted to piasters at submit
 * - "Account" section is collapsible — only available in create mode
 * - Sticky footer with Cancel + Save buttons (loading state)
 * - Field-level errors from `error.details` on validation failures
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { ClickableImageInput } from '@/components/common/ClickableImageInput';
import { Button } from '@/components/ui/button';
import { getInitials } from '@/utils/formatting';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import {
  useCreateEmployee,
  useDeleteEmployeeAvatar,
  useDeleteEmployeeIdImage,
  useEmployee,
  useUpdateEmployee,
  useUploadEmployeeAvatar,
  useUploadEmployeeIdImage,
} from '@/hooks/useEmployees';
import type { IdImageSide } from '@/services/employeesGateway';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { useActivePositionsOptions } from '@/hooks/usePositions';
import { LaravelApiError } from '@/integrations/laravel/client';
import {
  employeeFormSchema,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  type EmployeeFormValues,
} from './employeeFormSchema';
import { useActiveEmployeeTypesOptions } from '@/hooks/useEmployeeTypes';
import { EMPLOYEE_DEPARTMENTS } from '@/types/employee';

export default function EmployeeFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const { data: existing, isLoading } = useEmployee(id);

  // Label the `:id` crumb in edit mode (no-op on the add route).
  useSetBreadcrumb([{ match: id, label: existing?.full_name_en ?? existing?.display_name }]);

  const createMutation = useCreateEmployee();
  const updateMutation = useUpdateEmployee();
  const uploadAvatarMutation = useUploadEmployeeAvatar();
  const deleteAvatarMutation = useDeleteEmployeeAvatar();
  const positionsQuery = useActivePositionsOptions();
  const employeeTypesQuery = useActiveEmployeeTypesOptions();
  const employeeTypes = employeeTypesQuery.data?.data ?? [];

  // ----------------------------------------------------------------
  // Avatar — works in both create and edit modes.
  //
  // Edit mode: uploads immediately via the API (we have an employee id).
  // Create mode: stores the file locally and shows a blob-URL preview.
  //              The actual upload fires after the employee is created
  //              in onSubmit → onSuccess.
  // ----------------------------------------------------------------
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);

  const handleAvatarUpload = async (file: File) => {
    if (isEditMode && id) {
      // Edit mode — upload immediately.
      try {
        await uploadAvatarMutation.mutateAsync({ id, file });
        toast.success('Avatar uploaded.');
      } catch (error) {
        if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
          const details = error.details as Record<string, string[]> | undefined;
          const first = details ? Object.values(details)[0]?.[0] : undefined;
          throw new Error(first || error.message);
        }
        throw error;
      }
    } else {
      // Create mode — store locally, show preview. Upload after save.
      setPendingAvatarFile(file);
      setAvatarPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleAvatarDelete = async () => {
    if (isEditMode && id) {
      try {
        await deleteAvatarMutation.mutateAsync(id);
        toast.success('Avatar removed.');
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to remove avatar.');
      }
    } else {
      // Create mode — just clear the local preview.
      setPendingAvatarFile(null);
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
        setAvatarPreviewUrl(null);
      }
    }
  };

  // The displayed avatar URL: server URL in edit mode, local blob in create mode.
  const displayedAvatarUrl = isEditMode
    ? (existing?.avatar_url ?? null)
    : avatarPreviewUrl;

  // National-ID card images (FEAT-001) — same create/edit dual-mode as avatar.
  const uploadIdImageMutation = useUploadEmployeeIdImage();
  const deleteIdImageMutation = useDeleteEmployeeIdImage();
  const [pendingIdFiles, setPendingIdFiles] = useState<Record<IdImageSide, File | null>>({
    front: null,
    back: null,
  });
  const [idPreviewUrls, setIdPreviewUrls] = useState<Record<IdImageSide, string | null>>({
    front: null,
    back: null,
  });

  const handleIdImageUpload = async (side: IdImageSide, file: File) => {
    if (isEditMode && id) {
      try {
        await uploadIdImageMutation.mutateAsync({ id, side, file });
        toast.success(`ID ${side} uploaded.`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `Failed to upload ID ${side}.`);
      }
    } else {
      setPendingIdFiles(prev => ({ ...prev, [side]: file }));
      setIdPreviewUrls(prev => {
        if (prev[side]) URL.revokeObjectURL(prev[side]!);
        return { ...prev, [side]: URL.createObjectURL(file) };
      });
    }
  };

  const handleIdImageDelete = async (side: IdImageSide) => {
    if (isEditMode && id) {
      try {
        await deleteIdImageMutation.mutateAsync({ id, side });
        toast.success(`ID ${side} removed.`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `Failed to remove ID ${side}.`);
      }
    } else {
      setPendingIdFiles(prev => ({ ...prev, [side]: null }));
      setIdPreviewUrls(prev => {
        if (prev[side]) URL.revokeObjectURL(prev[side]!);
        return { ...prev, [side]: null };
      });
    }
  };

  const idFrontUrl = isEditMode ? (existing?.id_front_url ?? null) : idPreviewUrls.front;
  const idBackUrl = isEditMode ? (existing?.id_back_url ?? null) : idPreviewUrls.back;

  const defaultValues = useMemo<EmployeeFormValues>(
    () => ({
      employee_code: '',
      full_name_en: '',
      full_name_ar: '',
      department: 'Engineering',
      position_id: '',
      employee_type_id: '',
      pay_scheme: undefined,
      hire_date: new Date().toISOString().slice(0, 10),
      graduation_date: '',
      basic_salary_egp: 0,
      hourly_rate_egp: 0,
      phone: '',
      address: '',
      national_id: '',
      status: 'active',
      manager_id: '',
      notes: '',
      create_account: false,
      account_email: '',
      account_role: 'user',
      account_password: '',
    }),
    [],
  );

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = form;

  // When the existing employee loads in edit mode, hydrate the form.
  useEffect(() => {
    if (!isEditMode || !existing) return;

    reset({
      employee_code: existing.employee_code,
      full_name_en: existing.full_name_en,
      full_name_ar: existing.full_name_ar,
      department: (EMPLOYEE_DEPARTMENTS as readonly string[]).includes(existing.department)
        ? (existing.department as EmployeeFormValues['department'])
        : 'Engineering',
      position_id: existing.position_id ?? '',
      employee_type_id: existing.employee_type_id ?? existing.employee_type?.id ?? '',
      pay_scheme: (existing.employee_type?.pay_scheme as EmployeeFormValues['pay_scheme']) ?? undefined,
      hire_date: existing.hire_date ?? new Date().toISOString().slice(0, 10),
      graduation_date: existing.graduation_date ?? '',
      basic_salary_egp: existing.basic_salary_egp,
      hourly_rate_egp: existing.hourly_rate_egp ?? 0,
      phone: existing.phone ?? '',
      address: existing.address ?? '',
      national_id: existing.national_id ?? '',
      status: existing.status,
      manager_id: existing.manager_id ?? '',
      notes: existing.notes ?? '',
      create_account: false,
      account_email: '',
      account_role: 'user',
      account_password: '',
    });
  }, [isEditMode, existing, reset]);

  const department = watch('department');
  const employeeTypeId = watch('employee_type_id');
  const payScheme = watch('pay_scheme');
  const status = watch('status');
  const accountRole = watch('account_role');
  const createAccount = watch('create_account');

  useEffect(() => {
    if (isEditMode || employeeTypes.length === 0 || employeeTypeId) return;
    const defaultType = employeeTypes.find(t => t.code === 'full_time') ?? employeeTypes[0];
    if (!defaultType) return;
    setValue('employee_type_id', defaultType.id, { shouldValidate: true });
    setValue('pay_scheme', defaultType.pay_scheme as EmployeeFormValues['pay_scheme'], {
      shouldValidate: true,
    });
  }, [isEditMode, employeeTypes, employeeTypeId, setValue]);

  const onSubmit = handleSubmit(async values => {
    const onError = (error: unknown) => {
      // If the backend returned per-field errors, surface them inline.
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
        const details = error.details as Record<string, string[]> | undefined;
        if (details) {
          for (const [field, messages] of Object.entries(details)) {
            // Map snake_case backend field → form field name
            setError(field as keyof EmployeeFormValues, {
              type: 'server',
              message: messages[0],
            });
          }
          toast.error('Please fix the highlighted fields.');
          return;
        }
      }
      toast.error(error instanceof Error ? error.message : 'Something went wrong.');
    };

    if (isEditMode && id) {
      const payload = formValuesToUpdatePayload(values);
      updateMutation.mutate(
        { id, payload },
        {
          onSuccess: updated => {
            toast.success(`${updated.display_name} updated.`);
            navigate(`/admin/employees/${id}`);
          },
          onError,
        },
      );
    } else {
      const payload = formValuesToCreatePayload(values);
      createMutation.mutate(payload, {
        onSuccess: async created => {
          // If the user picked an avatar during creation, upload it
          // now that we have an employee id.
          if (pendingAvatarFile) {
            try {
              await uploadAvatarMutation.mutateAsync({
                id: created.id,
                file: pendingAvatarFile,
              });
            } catch {
              // Non-fatal — the employee was created successfully,
              // the avatar just didn't attach. HR can re-upload from
              // the edit page.
              toast.error('Employee created but avatar upload failed. You can re-upload from the edit page.');
            }
          }
          // Upload any ID card images picked during creation.
          for (const side of ['front', 'back'] as IdImageSide[]) {
            const file = pendingIdFiles[side];
            if (!file) continue;
            try {
              await uploadIdImageMutation.mutateAsync({ id: created.id, side, file });
            } catch {
              toast.error(`Employee created but ID ${side} upload failed. You can re-upload from the edit page.`);
            }
          }
          toast.success(`${created.display_name} added.`);
          navigate(`/admin/employees/${created.id}`);
        },
        onError,
      });
    }
  });

  if (isEditMode && isLoading) {
    return (
      <AdminLayout title="Edit Employee">
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={isEditMode ? 'Edit Employee' : 'Add Employee'}>
      <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-6 pb-24">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link to={isEditMode && id ? `/admin/employees/${id}` : '/admin/employees'}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        </div>

        {/* Section 1 — Basic information */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Basic information</CardTitle>
            <CardDescription>Names and identification.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-6">
              {/* Profile photo — available in both create and edit modes.
                  Create mode: stores file locally, uploads after save.
                  Edit mode: uploads immediately via the API. */}
              <div className="flex flex-shrink-0 flex-col items-center gap-1.5">
                <ClickableImageInput
                  value={displayedAvatarUrl}
                  onUpload={handleAvatarUpload}
                  onRemove={displayedAvatarUrl ? handleAvatarDelete : undefined}
                  shape="square"
                  className="h-[72px] w-[72px]"
                  label="Upload profile picture"
                  fallback={
                    <span className="text-sm font-semibold text-muted-foreground">
                      {isEditMode && existing
                        ? getInitials(existing.full_name_en)
                        : watch('full_name_en')
                          ? getInitials(watch('full_name_en'))
                          : '?'}
                    </span>
                  }
                />
                <span className="text-[10px] text-muted-foreground">Profile photo</span>
              </div>

              {/* Fields — 2-column grid that fills remaining width. */}
              <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
                <FormField label="Employee code" error={errors.employee_code?.message} hint="Auto-generated if left blank.">
                  <Input placeholder="RGD-0042" {...register('employee_code')} />
                </FormField>

                <FormField label="National ID" error={errors.national_id?.message}>
                  <Input {...register('national_id')} />
                </FormField>

                <FormField label="Full name (English)" required error={errors.full_name_en?.message}>
                  <Input autoComplete="off" {...register('full_name_en')} />
                </FormField>

                <FormField label="Full name (Arabic)" required error={errors.full_name_ar?.message}>
                  <Input autoComplete="off" dir="rtl" {...register('full_name_ar')} />
                </FormField>
              </div>
            </div>

            {/* National-ID card images (FEAT-001) — front + back, click to
                upload/replace; click the preview to enlarge. */}
            <div className="mt-6 border-t pt-4">
              <p className="mb-3 text-sm font-medium">National ID images</p>
              <div className="flex flex-wrap gap-6">
                {(['front', 'back'] as const).map(side => {
                  const url = side === 'front' ? idFrontUrl : idBackUrl;
                  return (
                    <div key={side} className="flex flex-col items-center gap-1.5">
                      <ClickableImageInput
                        value={url}
                        onUpload={file => handleIdImageUpload(side, file)}
                        onRemove={url ? () => handleIdImageDelete(side) : undefined}
                        shape="square"
                        className="h-24 w-40"
                        label={`Upload ID ${side}`}
                        fallback={
                          <span className="text-xs text-muted-foreground">ID {side}</span>
                        }
                      />
                      <span className="text-xs capitalize text-muted-foreground">{side}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 2 — Employment */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Employment</CardTitle>
            <CardDescription>Role, department, salary.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Department" required error={errors.department?.message}>
              <Select
                value={department}
                onValueChange={value => setValue('department', value as EmployeeFormValues['department'], { shouldValidate: true })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EMPLOYEE_DEPARTMENTS.map(dept => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Position" error={errors.position_id?.message}>
              <Select
                value={watch('position_id') || '__none__'}
                onValueChange={value =>
                  setValue('position_id', value === '__none__' ? '' : value, {
                    shouldValidate: true,
                  })
                }
                disabled={positionsQuery.isLoading}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a position…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— No position —</SelectItem>
                  {positionsQuery.data?.data.map(position => (
                    <SelectItem key={position.id} value={position.id}>
                      {position.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Employment type" required error={errors.employee_type_id?.message}>
              <Select
                value={employeeTypeId || undefined}
                onValueChange={value => {
                  const selected = employeeTypes.find(type => type.id === value);
                  setValue('employee_type_id', value, { shouldValidate: true });
                  setValue('pay_scheme', selected?.pay_scheme as EmployeeFormValues['pay_scheme'], {
                    shouldValidate: true,
                  });
                }}
                disabled={employeeTypesQuery.isLoading}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select employment type…" />
                </SelectTrigger>
                <SelectContent>
                  {employeeTypes.map(type => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Hire date" required error={errors.hire_date?.message}>
              <DatePickerInput
                value={watch('hire_date') ? parseISO(watch('hire_date')) : null}
                onChange={date =>
                  setValue('hire_date', date ? format(date, 'yyyy-MM-dd') : '', {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                maxDate={new Date()}
                placeholder="Pick the hire date"
              />
            </FormField>

            <FormField label="Graduation date" error={errors.graduation_date?.message}>
              <Input type="date" {...register('graduation_date')} />
            </FormField>

            {payScheme === 'full_time' && (
              <FormField
                label="Basic salary (EGP)"
                required
                error={errors.basic_salary_egp?.message}
                hint="Monthly salary used for payroll proration and overtime."
              >
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('basic_salary_egp', { valueAsNumber: true })}
                />
              </FormField>
            )}

            {payScheme && payScheme !== 'full_time' && (
              <FormField
                label="Hourly rate (EGP)"
                required
                error={errors.hourly_rate_egp?.message}
                hint={
                  payScheme === 'part_time'
                    ? 'Used for base hours and overtime after the half-month commitment.'
                    : 'Pure hourly pay — no overtime.'
                }
              >
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('hourly_rate_egp', { valueAsNumber: true })}
                />
              </FormField>
            )}

            <FormField label="Status" error={errors.status?.message}>
              <Select
                value={status}
                onValueChange={value => setValue('status', value as EmployeeFormValues['status'], { shouldValidate: true })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="terminated">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </CardContent>
        </Card>

        {/* Section 3 — Contact */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact</CardTitle>
            <CardDescription>Optional — phone and address.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errors.phone?.message}>
              <Input type="tel" placeholder="+20 100 000 0000" {...register('phone')} />
            </FormField>

            <FormField label="Address" error={errors.address?.message} className="sm:col-span-2">
              <Textarea rows={3} {...register('address')} />
            </FormField>

            <FormField label="Notes" error={errors.notes?.message} className="sm:col-span-2">
              <Textarea rows={3} placeholder="Anything HR should know." {...register('notes')} />
            </FormField>
          </CardContent>
        </Card>

        {/* Section 4 — Account (create mode only) */}
        {!isEditMode && (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="text-base">User account</CardTitle>
                <CardDescription>
                  Optional — create a login at the same time. You can also do this later
                  from the employee profile page.
                </CardDescription>
              </div>
              <Switch
                checked={createAccount}
                onCheckedChange={value => setValue('create_account', value)}
                aria-label="Create user account"
              />
            </CardHeader>
            {createAccount && (
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <FormField label="Email" required error={errors.account_email?.message}>
                  <Input type="email" autoComplete="off" {...register('account_email')} />
                </FormField>

                <FormField label="Role" required error={errors.account_role?.message}>
                  <Select
                    value={accountRole}
                    onValueChange={value => setValue('account_role', value as EmployeeFormValues['account_role'], { shouldValidate: true })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">Engineer</SelectItem>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="accountant">Accountant</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="Password"
                  error={errors.account_password?.message}
                  hint="Leave blank to auto-generate."
                  className="sm:col-span-2"
                >
                  <Input type="password" autoComplete="new-password" {...register('account_password')} />
                </FormField>
              </CardContent>
            )}
          </Card>
        )}

        {/* Sticky footer */}
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(isEditMode && id ? `/admin/employees/${id}` : '/admin/employees')}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditMode ? 'Save changes' : 'Add Employee'}
            </Button>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
}

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

function FormField({ label, required, error, hint, className, children }: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs font-medium">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
