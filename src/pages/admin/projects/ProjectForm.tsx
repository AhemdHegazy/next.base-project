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

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { ClickableImageInput } from '@/components/common/ClickableImageInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
  useProjectMembers,
  useSyncProjectMembers,
  useUpdateProject,
  useUploadProjectImage,
} from '@/hooks/useProjects';
import { useEmployeesList, useManagerCandidates } from '@/hooks/useEmployees';
import { useAccountantUsers } from '@/hooks/useAccountantUsers';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useActiveServicesOptions } from '@/hooks/useServices';
import { useActiveProjectKindsOptions } from '@/hooks/useProjectKinds';
import { useActiveCountriesOptions } from '@/hooks/useCountries';
import { useProjectStatuses } from '@/hooks/useProjectStatuses';
import { useAuth } from '@/contexts/AuthContext';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { LaravelApiError } from '@/integrations/laravel/client';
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

  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const { data: existing, isLoading } = useProject(id);
  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const syncMembersMutation = useSyncProjectMembers();
  const uploadImageMutation = useUploadProjectImage();
  const deleteImageMutation = useDeleteProjectImage();

  // Reference-table dropdowns — cached 5 min so switching between add
  // and edit doesn't refetch.
  const clientsQuery = useActiveClientsOptions();
  const servicesQuery = useActiveServicesOptions();
  const kindsQuery = useActiveProjectKindsOptions();
  const countriesQuery = useActiveCountriesOptions();

  // Manager dropdown (employees with role=manager) — exempt from
  // pagination per CLAUDE.md (bounded list, hard-capped at per_page=100).
  const managerCandidatesQuery = useManagerCandidates();
  // Accountant dropdown (users with role=accountant) — same exemption
  // (capped at per_page=100). Empty value → backend defaults to oldest
  // accountant on create.
  const accountantUsersQuery = useAccountantUsers();
  // Project statuses — drives the status dropdown (bounded list).
  const projectStatusesQuery = useProjectStatuses();
  // Engineer multiselect — same exemption (capped at per_page=100).
  const engineersQuery = useEmployeesList({ status: 'active', per_page: 100 });
  // Hydrate the picked engineer list from the project's current roster.
  const { data: existingMembers } = useProjectMembers(id);

  // Label the `:id` crumb in edit mode (no-op on the add route, where
  // `id` is undefined). `edit` resolves to a static label.
  useSetBreadcrumb([{ match: id, label: existing?.code ?? existing?.name }]);

  const defaultValues = useMemo<ProjectFormValues>(
    () => ({
      code: '',
      name: '',
      client_id: '',
      service_id: '',
      project_kind_id: '',
      country_id: '',
      project_manager_id: '',
      accountant_id: '',
      assigned_employee_ids: [],
      description: '',
      address: '',
      contact_person_name: '',
      contact_person_email: '',
      contact_person_phone: '',
      estimated_hours_admin: '',
      estimated_hours_manager: '',
      contract_price_egp: '',
      margin_price_egp: '',
      // Seeded with the default status id once statuses load (create mode).
      project_status_id: '',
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

  // Hydrate the form from the API when edit mode loads. The roster
  // hydrates separately once `existingMembers` resolves — it's keyed
  // off a different endpoint and may finish after the project query.
  useEffect(() => {
    if (!isEditMode || !existing) return;
    reset({
      code: existing.code,
      name: existing.name,
      client_id: existing.client_id ?? '',
      service_id: existing.service_id ?? '',
      project_kind_id: existing.project_kind_id,
      country_id: existing.country_id ?? '',
      project_manager_id: existing.project_manager_id ?? '',
      accountant_id: existing.accountant_id ?? '',
      assigned_employee_ids:
        existingMembers?.data.map(m => m.id) ?? [],
      description: existing.description ?? '',
      address: existing.address ?? '',
      contact_person_name: existing.contact_person_name ?? '',
      contact_person_email: existing.contact_person_email ?? '',
      contact_person_phone: existing.contact_person_phone ?? '',
      // Hours come back as decimal strings; show as-is. Money comes
      // back as integer piasters; convert to EGP for display.
      estimated_hours_admin: existing.estimated_hours_admin ?? '',
      estimated_hours_manager: existing.estimated_hours_manager ?? '',
      contract_price_egp:
        existing.contract_price_piasters !== null
          ? (existing.contract_price_piasters / 100).toFixed(2)
          : '',
      margin_price_egp:
        existing.margin_price_piasters !== null
          ? (existing.margin_price_piasters / 100).toFixed(2)
          : '',
      project_status_id: existing.project_status_id ?? '',
    });
  }, [isEditMode, existing, existingMembers, reset]);

  // Create mode: once statuses load, seed the form with the default
  // status id (if the user hasn't already picked one).
  const { setValue, watch } = form;
  const watchedStatusId = watch('project_status_id');
  useEffect(() => {
    if (isEditMode || watchedStatusId) return;
    const def = projectStatusesQuery.data?.find(s => s.is_default)
      ?? projectStatusesQuery.data?.[0];
    if (def) {
      setValue('project_status_id', def.id, { shouldValidate: false });
    }
  }, [isEditMode, watchedStatusId, projectStatusesQuery.data, setValue]);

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

  const onSubmit = handleSubmit(async values => {
    const handleApiError = (error: unknown) => {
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

    try {
      let savedId: string;
      let savedCode: string;

      if (isEditMode && id) {
        const payload = formValuesToUpdatePayload(values);
        const updated = await updateMutation.mutateAsync({ id, payload });
        savedId = id;
        savedCode = updated.code;
      } else {
        const payload = formValuesToCreatePayload(values);
        const created = await createMutation.mutateAsync(payload);
        savedId = created.id;
        savedCode = created.code;
      }

      // Sync the engineer roster after the project itself is saved.
      // If only this second call fails, the project still exists — tell
      // the user to retry from the edit page rather than rolling back.
      try {
        await syncMembersMutation.mutateAsync({
          id: savedId,
          employeeIds: values.assigned_employee_ids,
        });
      } catch (rosterError) {
        toast.error(
          'Project saved, but the engineer roster could not be updated. Open the project to retry.',
        );
        navigate(`/admin/projects/${savedId}`);
        // eslint-disable-next-line no-console
        console.error('Roster sync failed', rosterError);
        return;
      }

      toast.success(`${savedCode} ${isEditMode ? 'updated' : 'added'}.`);
      navigate(`/admin/projects/${savedId}`);
    } catch (error) {
      handleApiError(error);
    }
  });

  const isSubmitting =
    createMutation.isPending || updateMutation.isPending || syncMembersMutation.isPending;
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
              error={errors.project_status_id?.message}
              className="sm:col-span-2"
            >
              <Controller
                control={control}
                name="project_status_id"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={projectStatusesQuery.isLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a status" />
                    </SelectTrigger>
                    <SelectContent>
                      {projectStatusesQuery.data?.map(status => (
                        <SelectItem key={status.id} value={status.id}>
                          <span className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full border flex-shrink-0"
                              style={{ backgroundColor: status.color }}
                            />
                            {status.name}
                          </span>
                        </SelectItem>
                      ))}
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

        {/* Project Manager — admin-only. Managers can edit their own
            project's roster but cannot reassign the PM slot. */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project manager</CardTitle>
              <CardDescription>
                Optional. The lead PM scopes the manager dashboard and approval
                queue. Only employees with role=manager appear here.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField label="Project manager" error={errors.project_manager_id?.message}>
                <Controller
                  control={control}
                  name="project_manager_id"
                  render={({ field }) => (
                    <Select
                      value={field.value || NONE_VALUE}
                      onValueChange={value =>
                        field.onChange(value === NONE_VALUE ? '' : value)
                      }
                      disabled={managerCandidatesQuery.isLoading}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="No manager" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_VALUE}>— No manager —</SelectItem>
                        {managerCandidatesQuery.data?.data.map(employee => (
                          <SelectItem key={employee.id} value={employee.id}>
                            {employee.display_name} ({employee.employee_code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

        {/* Accountant — admin-only. Drives the accountant dashboard
            scope and the finance views. Defaults to the oldest accountant
            user on create when left blank; admin can reassign here. */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Accountant</CardTitle>
              <CardDescription>
                The accountant assigned to this project sees its files,
                payments, and finance summary. Leave blank on create to default
                to the oldest accountant in the system.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField label="Accountant" error={errors.accountant_id?.message}>
                <Controller
                  control={control}
                  name="accountant_id"
                  render={({ field }) => (
                    <Select
                      value={field.value || NONE_VALUE}
                      onValueChange={value =>
                        field.onChange(value === NONE_VALUE ? '' : value)
                      }
                      disabled={accountantUsersQuery.isLoading}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="No accountant" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_VALUE}>— No accountant —</SelectItem>
                        {accountantUsersQuery.data?.map(option => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.name} ({option.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

        {/* Assigned engineers — visible for both admins and the
            project's manager. Saved separately via PUT /members. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assigned engineers</CardTitle>
            <CardDescription>
              Engineers on this project's team. Only assigned engineers can log
              hours against the project. PMs are auto-marked as the lead engineer
              when also picked here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Controller
              control={control}
              name="assigned_employee_ids"
              render={({ field }) => (
                <EngineerMultiSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={engineersQuery.data?.data ?? []}
                  loading={engineersQuery.isLoading}
                />
              )}
            />
          </CardContent>
        </Card>

        {/* Estimates & Pricing — drives the profitability dashboard on
            the project detail page. Admin can edit all four fields; the
            assigned PM (the only non-admin who reaches the edit page,
            per ProjectPolicy::update) can edit only their own hours
            estimate. The four price/contract fields are admin-only. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Estimates &amp; pricing</CardTitle>
            <CardDescription>
              Plan effort and pricing thresholds. Actual hours and cost are
              rolled up from approved timesheets and shown on the project
              detail page. Margin price is the early-warning ceiling — once
              actual cost crosses it you've started eating the expected
              profit. Contract price is the loss line.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Estimated hours (admin)"
              error={errors.estimated_hours_admin?.message}
              hint="Drives the 'expected price' projection. Decimal hours."
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="160"
                disabled={!isAdmin}
                {...register('estimated_hours_admin')}
              />
            </FormField>

            <FormField
              label="Estimated hours (manager)"
              error={errors.estimated_hours_manager?.message}
              hint="The assigned PM's effort estimate. Visible to admin."
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="150"
                {...register('estimated_hours_manager')}
              />
            </FormField>

            <FormField
              label="Contract price (EGP)"
              error={errors.contract_price_egp?.message}
              hint="مبلغ التعاقد — crossing this means we're in a loss."
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="100000.00"
                disabled={!isAdmin}
                {...register('contract_price_egp')}
              />
            </FormField>

            <FormField
              label="Margin price (EGP)"
              error={errors.margin_price_egp?.message}
              hint="Early warning. Must be ≤ contract price."
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="80000.00"
                disabled={!isAdmin}
                {...register('margin_price_egp')}
              />
            </FormField>
          </CardContent>
        </Card>

        {/* Next Payment — drives the daily alert command */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Next payment</CardTitle>
              <CardDescription>
                Set the upcoming payment date and amount. An email alert will be sent
                to the accountant and admins on this date (once per change).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Due date"
                error={errors.next_payment_date?.message}
              >
                <Input
                  type="date"
                  disabled={!isAdmin}
                  {...register('next_payment_date')}
                />
              </FormField>

              <FormField
                label="Amount (EGP)"
                error={errors.next_payment_value_egp?.message}
              >
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="25000.00"
                  disabled={!isAdmin}
                  {...register('next_payment_value_egp')}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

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

/**
 * Multi-select picker for the engineer roster.
 *
 * Bounded list (the parent caps `per_page=100` on the backing query)
 * so this is intentionally NOT paginated — search-as-you-type filtering
 * is enough at the team scale we're targeting. If the candidate list
 * ever grows past ~100 we'd swap this for a paginated server-side
 * search; until then keeping everything client-side avoids a round-trip
 * on every keystroke.
 */
function EngineerMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: Array<{ id: string; display_name: string; employee_code: string }>;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);

  const selectedSet = new Set(value);
  const selectedOptions = options.filter(opt => selectedSet.has(opt.id));

  const toggle = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(value.filter(v => v !== id));
    } else {
      onChange([...value, id]);
    }
  };

  const remove = (id: string) => {
    onChange(value.filter(v => v !== id));
  };

  return (
    <div className="space-y-3">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
            disabled={loading}
          >
            {value.length === 0
              ? 'Select engineers…'
              : `${value.length} engineer${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search engineers…" />
            <CommandList>
              <CommandEmpty>No engineers found.</CommandEmpty>
              <CommandGroup>
                {options.map(option => {
                  const isSelected = selectedSet.has(option.id);
                  return (
                    <CommandItem
                      key={option.id}
                      value={`${option.display_name} ${option.employee_code}`}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="flex-1">{option.display_name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {option.employee_code}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedOptions.map(opt => (
            <Badge key={opt.id} variant="secondary" className="gap-1 pr-1">
              {opt.display_name}
              <button
                type="button"
                aria-label={`Remove ${opt.display_name}`}
                onClick={() => remove(opt.id)}
                className="ml-1 rounded-sm p-0.5 hover:bg-muted-foreground/20"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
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
