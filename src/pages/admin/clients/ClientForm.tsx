/**
 * Phase 1 — Client create / edit form (/admin/clients/new, /admin/clients/:id/edit).
 */

import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import { useClient, useCreateClient, useUpdateClient } from '@/hooks/useClients';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { LaravelApiError } from '@/integrations/laravel/client';
import {
  clientFormSchema,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  type ClientFormValues,
} from './clientFormSchema';

const TYPE_OPTIONS = ['Owner', 'Contractor', 'Consultant', 'Developer', 'Government'];

export default function ClientFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const { data: existing, isLoading } = useClient(id);

  // Label the `:id` crumb in edit mode (no-op on the add route).
  useSetBreadcrumb([{ match: id, label: existing?.name_en }]);

  const createMutation = useCreateClient();
  const updateMutation = useUpdateClient();

  const defaultValues = useMemo<ClientFormValues>(
    () => ({
      name_en: '',
      name_ar: '',
      type: '',
      contact_person: '',
      phone: '',
      email: '',
      address: '',
      status: 'active',
    }),
    [],
  );

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues,
  });

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = form;

  useEffect(() => {
    if (!isEditMode || !existing) return;
    reset({
      name_en: existing.name_en,
      name_ar: existing.name_ar ?? '',
      type: existing.type ?? '',
      contact_person: existing.contact_person ?? '',
      phone: existing.phone ?? '',
      email: existing.email ?? '',
      address: existing.address ?? '',
      status: existing.status,
    });
  }, [isEditMode, existing, reset]);

  const onSubmit = handleSubmit(values => {
    const onError = (error: unknown) => {
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
        const details = error.details as Record<string, string[]> | undefined;
        if (details) {
          for (const [field, messages] of Object.entries(details)) {
            setError(field as keyof ClientFormValues, { type: 'server', message: messages[0] });
          }
          toast.error('Please fix the highlighted fields.');
          return;
        }
      }
      toast.error(error instanceof Error ? error.message : 'Something went wrong.');
    };

    if (isEditMode && id) {
      updateMutation.mutate(
        { id, payload: formValuesToUpdatePayload(values) },
        {
          onSuccess: updated => {
            toast.success(`${updated.name_en} updated.`);
            navigate(`/admin/clients/${id}`);
          },
          onError,
        },
      );
    } else {
      createMutation.mutate(formValuesToCreatePayload(values), {
        onSuccess: created => {
          toast.success(`${created.name_en} added.`);
          navigate(`/admin/clients/${created.id}`);
        },
        onError,
      });
    }
  });

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  if (isEditMode && isLoading) {
    return (
      <AdminLayout title="Edit client">
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={isEditMode ? 'Edit client' : 'Add client'}>
      <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-6 pb-24">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link to={isEditMode && id ? `/admin/clients/${id}` : '/admin/clients'}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Client details</CardTitle>
            <CardDescription>
              Projects reference clients by FK, so updating a client's name updates it
              everywhere it appears.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Name (English)" required error={errors.name_en?.message}>
              <Input placeholder="AlDAU" {...register('name_en')} />
            </Field>
            <Field label="Name (Arabic)" error={errors.name_ar?.message}>
              <Input dir="rtl" {...register('name_ar')} />
            </Field>

            <Field label="Type" error={errors.type?.message}>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={v => field.onChange(v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select type…" />
                    </SelectTrigger>
                    <SelectContent>
                      {TYPE_OPTIONS.map(opt => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field label="Status" required error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field label="Contact person" error={errors.contact_person?.message}>
              <Input {...register('contact_person')} />
            </Field>
            <Field label="Phone" error={errors.phone?.message}>
              <Input {...register('phone')} />
            </Field>
            <Field
              label="Email"
              error={errors.email?.message}
              className="sm:col-span-2"
            >
              <Input type="email" {...register('email')} />
            </Field>
            <Field
              label="Address"
              error={errors.address?.message}
              className="sm:col-span-2"
            >
              <Textarea rows={3} {...register('address')} />
            </Field>
          </CardContent>
        </Card>

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 p-4 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate(isEditMode && id ? `/admin/clients/${id}` : '/admin/clients')
              }
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditMode ? 'Save changes' : 'Create client'}
            </Button>
          </div>
        </div>
      </form>
    </AdminLayout>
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
