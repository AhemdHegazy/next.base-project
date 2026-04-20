/**
 * Phase 1 — Project create / edit form
 *
 * Used at:
 *   /admin/projects/new        — create mode
 *   /admin/projects/:id/edit   — edit mode
 *
 * Six fields on one card:
 *   code, name, client_id, service_id, project_kind_id, status
 *
 * Client / service / project_kind are UUID FKs populated from
 * dedicated reference-table endpoints. The dropdowns cache for 5 min
 * via TanStack Query so flipping between Add/Edit doesn't refetch.
 */

import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { ClickableImageInput } from '@/components/common/ClickableImageInput';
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

import {
  useCreateProject,
  useDeleteProjectImage,
  useProject,
  useUpdateProject,
  useUploadProjectImage,
} from '@/hooks/useProjects';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useActiveServicesOptions } from '@/hooks/useServices';
import { useActiveProjectKindsOptions } from '@/hooks/useProjectKinds';
import { useActiveCountriesOptions } from '@/hooks/useCountries';
import { LaravelApiError } from '@/integrations/laravel/client';
import { PROJECT_STATUS_LABELS } from '@/types/project';
import {
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  projectFormSchema,
  type ProjectFormValues,
} from './projectFormSchema';

// Sentinel the Select uses when the user hasn't picked anything.
// Stored as empty string in form state (zod allows it); the payload
// converter maps '' → null so the backend receives a proper nullable.
const NONE_VALUE = '__none__';

export default function ProjectFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const { data: existing, isLoading } = useProject(id);
  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const uploadImageMutation = useUploadProjectImage();
  const deleteImageMutation = useDeleteProjectImage();

  // Reference-table dropdowns — cached 5 min so switching between add
  // and edit doesn't refetch.
  const clientsQuery = useActiveClientsOptions();
  const servicesQuery = useActiveServicesOptions();
  const kindsQuery = useActiveProjectKindsOptions();
  const countriesQuery = useActiveCountriesOptions();

  const defaultValues = useMemo<ProjectFormValues>(
    () => ({
      code: '',
      name: '',
      client_id: '',
      service_id: '',
      project_kind_id: '',
      country_id: '',
      description: '',
      address: '',
      contact_person_name: '',
      contact_person_email: '',
      contact_person_phone: '',
      status: 'active',
    }),
    [],
  );

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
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

  // Hydrate the form from the API when edit mode loads.
  useEffect(() => {
    if (!isEditMode || !existing) return;
    reset({
      code: existing.code,
      name: existing.name,
      client_id: existing.client_id ?? '',
      service_id: existing.service_id ?? '',
      project_kind_id: existing.project_kind_id,
      country_id: existing.country_id ?? '',
      description: existing.description ?? '',
      address: existing.address ?? '',
      contact_person_name: existing.contact_person_name ?? '',
      contact_person_email: existing.contact_person_email ?? '',
      contact_person_phone: existing.contact_person_phone ?? '',
      status: existing.status,
    });
  }, [isEditMode, existing, reset]);

  // Image upload — only available in edit mode (we need an existing
  // project id to attach the file to). Handled via a dedicated
  // endpoint so it's independent of the form submit. ClickableImageInput
  // awaits this promise to control its spinner, so we `mutateAsync`
  // and let any thrown error bubble up for the component's toast.
  const handleImageUpload = async (file: File) => {
    if (!id) {
      throw new Error('Save the project first, then upload an image.');
    }
    try {
      await uploadImageMutation.mutateAsync({ id, file });
      toast.success('Image uploaded.');
    } catch (error) {
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
        const details = error.details as Record<string, string[]> | undefined;
        const first = details ? Object.values(details)[0]?.[0] : undefined;
        throw new Error(first || error.message);
      }
      throw error;
    }
  };

  const handleImageDelete = async () => {
    if (!id) return;
    try {
      await deleteImageMutation.mutateAsync(id);
      toast.success('Image removed.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove image.');
    }
  };

  const onSubmit = handleSubmit(values => {
    const onError = (error: unknown) => {
      if (error instanceof LaravelApiError && error.code === 'VALIDATION_ERROR') {
        const details = error.details as Record<string, string[]> | undefined;
        if (details) {
          for (const [field, messages] of Object.entries(details)) {
            setError(field as keyof ProjectFormValues, {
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
            toast.success(`${updated.code} updated.`);
            navigate(`/admin/projects/${id}`);
          },
          onError,
        },
      );
    } else {
      const payload = formValuesToCreatePayload(values);
      createMutation.mutate(payload, {
        onSuccess: created => {
          toast.success(`${created.code} added.`);
          navigate(`/admin/projects/${created.id}`);
        },
        onError,
      });
    }
  });

  const isSubmitting = createMutation.isPending || updateMutation.isPending;
  const optionsLoading = clientsQuery.isLoading || servicesQuery.isLoading || kindsQuery.isLoading || countriesQuery.isLoading;

  if (isEditMode && isLoading) {
    return (
      <AdminLayout title="Edit project">
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={isEditMode ? 'Edit project' : 'Add project'}>
      <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-6 pb-24">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link to={isEditMode && id ? `/admin/projects/${id}` : '/admin/projects'}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        </div>

        {/*
          Image card at the top (per the customer's feedback).
          Only rendered in edit mode — the upload endpoint needs an
          existing project id, so a brand-new project gets its image
          on the follow-up edit. The thumbnail itself is the clickable
          upload area; there's no separate "Upload image" button.
        */}
        {isEditMode && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project image</CardTitle>
              <CardDescription>
                Optional hero image shown on the project detail page and list.
                Click the thumbnail to upload. JPEG, PNG, or WebP up to 4 MB.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ClickableImageInput
                value={existing?.image_url ?? null}
                onUpload={handleImageUpload}
                onRemove={existing?.image_url ? handleImageDelete : undefined}
                shape="square"
                className="h-40 w-60"
                label="Upload project image"
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Project details</CardTitle>
            <CardDescription>
              Code + name appear on every timesheet row that logs hours against
              this project. Client / Service / Kind come from their respective
              catalog — add new ones from Admin → Settings if a value is
              missing.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Project code"
              required
              error={errors.code?.message}
              hint="Short unique code (e.g. 25-BLD03, 23-M01)."
            >
              <Input placeholder="25-BLD03" autoComplete="off" {...register('code')} />
            </FormField>

            <FormField
              label="Project sector"
              required
              error={errors.project_kind_id?.message}
            >
              <Controller
                control={control}
                name="project_kind_id"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={optionsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a sector…" />
                    </SelectTrigger>
                    <SelectContent>
                      {kindsQuery.data?.data.map(kind => (
                        <SelectItem key={kind.id} value={kind.id}>
                          {kind.name} ({kind.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Project name"
              required
              error={errors.name?.message}
              className="sm:col-span-2"
            >
              <Input placeholder="BLD03 — ALDAU" autoComplete="off" {...register('name')} />
            </FormField>

            <FormField label="Client" error={errors.client_id?.message}>
              <Controller
                control={control}
                name="client_id"
                render={({ field }) => (
                  <Select
                    value={field.value || NONE_VALUE}
                    onValueChange={value => field.onChange(value === NONE_VALUE ? '' : value)}
                    disabled={optionsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="No client" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>— No client —</SelectItem>
                      {clientsQuery.data?.data.map(client => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.name_en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Service" error={errors.service_id?.message}>
              <Controller
                control={control}
                name="service_id"
                render={({ field }) => (
                  <Select
                    value={field.value || NONE_VALUE}
                    onValueChange={value => field.onChange(value === NONE_VALUE ? '' : value)}
                    disabled={optionsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="No service" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>— No service —</SelectItem>
                      {servicesQuery.data?.data.map(service => (
                        <SelectItem key={service.id} value={service.id}>
                          {service.name_en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Status"
              required
              error={errors.status?.message}
              className="sm:col-span-2"
            >
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">{PROJECT_STATUS_LABELS.active}</SelectItem>
                      <SelectItem value="archived">{PROJECT_STATUS_LABELS.archived}</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Description"
              error={errors.description?.message}
              hint="Shown on the project detail page. Plain text, up to 10 000 characters."
              className="sm:col-span-2"
            >
              <Textarea
                rows={5}
                placeholder="Scope, key contacts, site address, anything the team should know at a glance…"
                {...register('description')}
              />
            </FormField>
          </CardContent>
        </Card>

        {/* Location */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Location</CardTitle>
            <CardDescription>Country and address for this project.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Country" error={errors.country_id?.message}>
              <Controller
                control={control}
                name="country_id"
                render={({ field }) => (
                  <Select
                    value={field.value || NONE_VALUE}
                    onValueChange={value => field.onChange(value === NONE_VALUE ? '' : value)}
                    disabled={optionsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="No country" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>— No country —</SelectItem>
                      {countriesQuery.data?.data.map(country => (
                        <SelectItem key={country.id} value={country.id}>
                          {country.name_en} ({country.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Address"
              error={errors.address?.message}
              className="sm:col-span-2"
            >
              <Textarea rows={3} placeholder="Site or office address" {...register('address')} />
            </FormField>
          </CardContent>
        </Card>

        {/* Contact Details */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact details</CardTitle>
            <CardDescription>Contact person for this project.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Contact person name" error={errors.contact_person_name?.message} className="sm:col-span-2">
              <Input placeholder="John Doe" autoComplete="off" {...register('contact_person_name')} />
            </FormField>

            <FormField label="Contact person email" error={errors.contact_person_email?.message}>
              <Input type="email" placeholder="john@example.com" autoComplete="off" {...register('contact_person_email')} />
            </FormField>

            <FormField label="Contact person phone" error={errors.contact_person_phone?.message}>
              <Input type="tel" placeholder="+20 100 000 0000" {...register('contact_person_phone')} />
            </FormField>
          </CardContent>
        </Card>

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 p-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex max-w-2xl items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate(isEditMode && id ? `/admin/projects/${id}` : '/admin/projects')
              }
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditMode ? 'Save changes' : 'Create project'}
            </Button>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
}

function FormField({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs font-medium">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
