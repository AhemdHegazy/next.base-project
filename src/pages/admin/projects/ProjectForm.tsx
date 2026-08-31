/**
 * Phase 1 — Project create / edit form
 *
 * Used at:
 *   /admin/projects/new        — create mode
 *   /admin/projects/:id/edit   — edit mode
 *
 * Six fields on one card:
 *   code, name, client_id, service_ids, project_kind_id, status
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
import { useEmployeeOptions, useManagerCandidates } from '@/hooks/useEmployees';
import { useAccountantUsers, type AccountantOption } from '@/hooks/useAccountantUsers';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useActiveServicesOptions } from '@/hooks/useServices';
import { useActiveProjectKindsOptions } from '@/hooks/useProjectKinds';
import { useActiveCountriesOptions } from '@/hooks/useCountries';
import { useProjectStatuses } from '@/hooks/useProjectStatuses';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { LaravelApiError } from '@/integrations/laravel/client';
import { buildProjectCode } from './projectCode';
import {
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  projectFormSchema,
  type ProjectFormValues,
} from './projectFormSchema';
import type { EmployeeRole } from '@/types/employee';

// Sentinel the Select uses when the user hasn't picked anything.
// Stored as empty string in form state (zod allows it); the payload
// converter maps '' → null so the backend receives a proper nullable.
const NONE_VALUE = '__none__';

/**
 * Login roles that may be staffed onto a project's team. Managers are
 * pickable because a manager can be made responsible for a task on the
 * project — task assignment and RACI both draw from this roster.
 * Module-level as a single source of truth for the role set — NOT for
 * referential stability: `useEmployeeOptions` builds a fresh `params`
 * object on every render regardless, and TanStack Query hashes `queryKey`
 * structurally, so identity of this array doesn't affect cache behaviour.
 */
const ROSTER_ROLES: EmployeeRole[] = ['user', 'manager'];

export default function ProjectFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const { user } = useAuth();
  const { area } = useAreaPath();
  const isAdmin = user?.role === 'admin';
  const isManager = user?.role === 'manager';

  // Managers choose accountants when they create a project, but
  // reassigning them afterwards stays admin-only — UpdateProjectRequest
  // rejects `accountant_ids` from a non-admin, so showing an editable
  // picker on the edit screen would just produce a 422 on save.
  const canPickAccountant = isAdmin || (isManager && !isEditMode);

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

  // Manager dropdown (employees with role=manager). Admin-only field, so
  // the query is skipped entirely for managers. Exempt from pagination
  // per CLAUDE.md (bounded picker list).
  const managerCandidatesQuery = useManagerCandidates(isAdmin);
  // Accountant multi-select (users with role=accountant) — same exemption.
  // Only fetched when the picker is actually rendered (see
  // `canPickAccountant`); empty value → backend defaults to the oldest
  // accountant on create.
  const accountantUsersQuery = useAccountantUsers(canPickAccountant);
  // Project statuses — drives the status dropdown (bounded list).
  const projectStatusesQuery = useProjectStatuses();
  // Roster multiselect — engineers *and* managers: `roles` restricts the
  // list to employees whose linked user account has one of those roles,
  // which also excludes employees with no login at all (the backend
  // filter is a whereHas on the user relation). `/employees/options` is
  // used rather than `/employees` because the latter narrows a manager to
  // their own reports, which left the PM with an empty roster picker.
  const rosterQuery = useEmployeeOptions(ROSTER_ROLES);
  // Hydrate the picked team list from the project's current roster. Must
  // request an explicit, as-large-as-possible per_page — submit does a
  // full-replace `PUT /members` from `assigned_employee_ids`, so any member
  // not loaded here would silently be dropped from the roster (and lose
  // their project access, timesheet eligibility, and RACI assignments) the
  // next time this form is saved. We ask for 200 to match the roster
  // picker's own cap, but `/projects/{id}/members` (unlike `/employees/
  // options`) clamps `per_page` to 100 server-side
  // (`ProjectController::members()`), so the effective ceiling here is 100,
  // not 200 — a project with more than 100 members would still truncate.
  const { data: existingMembers } = useProjectMembers(id, { per_page: 200 });

  const managerOptions = useMemo<ManagerOption[]>(() => {
    const candidates = managerCandidatesQuery.data?.data ?? [];
    const candidateIds = new Set(candidates.map(manager => manager.id));
    const assignedButNotCandidates = (existing?.managers ?? [])
      .filter(manager => !candidateIds.has(manager.id))
      .map(manager => ({
        id: manager.id,
        display_name: manager.display_name,
        employee_code: manager.employee_code,
      }));

    return [...candidates, ...assignedButNotCandidates];
  }, [managerCandidatesQuery.data, existing]);

  const accountantOptions = useMemo<AccountantOption[]>(() => {
    const candidates = accountantUsersQuery.data ?? [];
    const candidateIds = new Set(candidates.map(accountant => accountant.id));
    const assignedButNotCandidates = (existing?.accountants ?? [])
      .filter(accountant => !candidateIds.has(accountant.id))
      .map(accountant => ({
        id: accountant.id,
        name: accountant.name,
        email: accountant.email,
      }));

    return [...candidates, ...assignedButNotCandidates];
  }, [accountantUsersQuery.data, existing]);

  // Rosters saved before this picker existed can hold people the options
  // call doesn't return (an admin marked as lead, say). Merge those rows
  // into the options so their chips still render and stay removable —
  // without this they'd vanish from the UI but silently survive the next
  // roster sync. `/projects/{id}/members` nests the login under `user`,
  // so the role comes from a different place than for candidates.
  const rosterOptions = useMemo<RosterOption[]>(() => {
    const candidates = (rosterQuery.data?.data ?? []).map(e => ({
      id: e.id,
      display_name: e.display_name,
      employee_code: e.employee_code,
      role: e.role ?? null,
    }));
    const candidateIds = new Set(candidates.map(e => e.id));
    const assignedButNotCandidates = (existingMembers?.data ?? [])
      .filter(m => !candidateIds.has(m.id))
      .map(m => ({
        id: m.id,
        display_name: m.display_name,
        employee_code: m.employee_code,
        role: m.user?.role ?? null,
      }));
    return [...candidates, ...assignedButNotCandidates];
  }, [rosterQuery.data, existingMembers]);

  // Label the `:id` crumb in edit mode (no-op on the add route, where
  // `id` is undefined). `edit` resolves to a static label.
  useSetBreadcrumb([{ match: id, label: existing?.code ?? existing?.name }]);

  const defaultValues = useMemo<ProjectFormValues>(
    () => ({
      code: '',
      year: String(new Date().getFullYear()),
      version: '1',
      name: '',
      client_id: '',
      service_ids: [],
      project_kind_id: '',
      country_id: '',
      project_manager_id: '',
      manager_ids: [],
      accountant_ids: [],
      file_uploader_manager_ids: [],
      file_uploader_accountant_ids: [],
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
      year: existing.year ?? String(new Date().getFullYear()),
      // Projects created before versioning shipped have no version. Leave
      // the field blank rather than guessing — zod blocks the save until
      // the admin picks the right one.
      version: existing.version !== null ? String(existing.version) : '',
      name: existing.name,
      client_id: existing.client_id ?? '',
      service_ids: existing.services?.map(service => service.id) ?? (existing.service_id ? [existing.service_id] : []),
      project_kind_id: existing.project_kind_id,
      country_id: existing.country_id ?? '',
      project_manager_id: existing.project_manager_id ?? '',
      manager_ids: existing.managers?.map(manager => manager.id) ?? (existing.project_manager_id ? [existing.project_manager_id] : []),
      accountant_ids: existing.accountants?.map(accountant => accountant.id) ?? (existing.accountant_id ? [existing.accountant_id] : []),
      file_uploader_manager_ids: (existing.managers ?? [])
        .filter(manager => manager.can_add_files !== false)
        .map(manager => manager.id),
      file_uploader_accountant_ids: (existing.accountants ?? [])
        .filter(accountant => accountant.can_add_files !== false)
        .map(accountant => accountant.id),
      assigned_employee_ids:
        existingMembers?.data.map(m => m.id) ?? [],
      description: existing.description ?? '',
      address: existing.address ?? '',
      contact_person_name: existing.contact_person_name ?? '',
      contact_person_email: existing.contact_person_email ?? '',
      contact_person_phone: existing.contact_person_phone ?? '',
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

  // Auto-generate the project code as YEAR-SECTORVERSION-NAME (see
  // ./projectCode). The user can still freely edit the code afterwards.
  const watchedYear = watch('year');
  const watchedVersion = watch('version');
  const watchedName = watch('name');
  const watchedKindId = watch('project_kind_id');

  useEffect(() => {
    const code = buildProjectCode({
      year: watchedYear ?? '',
      sectorCode: kindsQuery.data?.data.find(k => k.id === watchedKindId)?.code ?? '',
      version: watchedVersion ?? '',
      name: watchedName ?? '',
    });
    if (code) {
      setValue('code', code, { shouldValidate: false });
    }
  }, [
    watchedYear,
    watchedVersion,
    watchedName,
    watchedKindId,
    kindsQuery.data,
    setValue,
  ]);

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
            const formField = field.startsWith('service_ids.') ? 'service_ids' : field;
            setError(formField as keyof ProjectFormValues, {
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

    if (isAdmin && values.manager_ids.length === 0) {
      setError('manager_ids', {
        type: 'manual',
        message: 'At least one project manager is required.',
      });
      toast.error('Please select at least one project manager.');
      return;
    }

    try {
      let savedId: string;
      let savedCode: string;

      if (isEditMode && id) {
        const payload = formValuesToUpdatePayload(values, isAdmin);
        const updated = await updateMutation.mutateAsync({ id, payload });
        savedId = id;
        savedCode = updated.code;
      } else {
        const payload = formValuesToCreatePayload(values, isAdmin);
        const created = await createMutation.mutateAsync(payload);
        savedId = created.id;
        savedCode = created.code;
      }

      // Sync the team roster after the project itself is saved.
      // If only this second call fails, the project still exists — tell
      // the user to retry from the edit page rather than rolling back.
      try {
        await syncMembersMutation.mutateAsync({
          id: savedId,
          employeeIds: values.assigned_employee_ids,
        });
      } catch (rosterError) {
        toast.error(
          'Project saved, but the team roster could not be updated. Open the project to retry.',
        );
        navigate(area(`/projects/${savedId}`));
        // eslint-disable-next-line no-console
        console.error('Roster sync failed', rosterError);
        return;
      }

      toast.success(`${savedCode} ${isEditMode ? 'updated' : 'added'}.`);
      navigate(area(`/projects/${savedId}`));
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
            <Link to={isEditMode && id ? area(`/projects/${id}`) : area('/projects')}>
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
              label="Year"
              required
              error={errors.year?.message}
              hint="2 or 4 digits — 26 or 2026. Used in the project code."
            >
              <Input
                placeholder={String(new Date().getFullYear())}
                maxLength={4}
                inputMode="numeric"
                autoComplete="off"
                {...register('year')}
              />
            </FormField>

            <FormField
              label="Version"
              required
              error={errors.version?.message}
              hint="1–99. Padded to two digits in the code (2 → 02)."
            >
              <Input
                type="number"
                min="1"
                max="99"
                step="1"
                inputMode="numeric"
                placeholder="1"
                autoComplete="off"
                {...register('version')}
              />
            </FormField>

            <FormField
              label="Project sector"
              required
              error={errors.project_kind_id?.message}
              className="sm:col-span-2"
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
              <Input placeholder="BOLD - ALDH" autoComplete="off" {...register('name')} />
            </FormField>

            <FormField
              label="Project code"
              required
              error={errors.code?.message}
              hint="Auto-generated as Year-SectorVersion-Name and verified again on save."
              className="sm:col-span-2"
            >
              <Input
                placeholder="2026-TLB02-MARASY AL BAHR"
                autoComplete="off"
                {...register('code')}
              />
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

            <FormField label="Services" error={errors.service_ids?.message}>
              <Controller
                control={control}
                name="service_ids"
                render={({ field }) => (
                  <ServiceMultiSelect
                    value={field.value}
                    onChange={field.onChange}
                    options={servicesQuery.data?.data ?? []}
                    loading={optionsLoading}
                  />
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
                At least one project manager is required. These managers scope
                the manager dashboard and approval queue.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField label="Project managers" required error={errors.manager_ids?.message}>
                <Controller
                  control={control}
                  name="manager_ids"
                  render={({ field }) => (
                    <ManagerMultiSelect
                      value={field.value}
                      onChange={ids => {
                        const previous = field.value;
                        field.onChange(ids);
                        const currentUploaders = form.getValues('file_uploader_manager_ids');
                        const pruned = currentUploaders.filter(id => ids.includes(id));
                        const added = ids.filter(id => !previous.includes(id));
                        form.setValue('file_uploader_manager_ids', [...pruned, ...added], {
                          shouldDirty: true,
                        });
                      }}
                      options={managerOptions}
                      loading={managerCandidatesQuery.isLoading}
                    />
                  )}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

        {isManager && !isEditMode && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project manager</CardTitle>
              <CardDescription>
                You will be assigned automatically as the project manager.
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {isManager && isEditMode && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project managers</CardTitle>
              <CardDescription>
                Manager assignments are controlled by administrators.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {(existing?.managers && existing.managers.length > 0
                  ? existing.managers
                  : existing?.project_manager
                    ? [existing.project_manager]
                    : []
                ).map(manager => (
                  <Badge key={manager.id} variant="secondary">
                    {manager.display_name} ({manager.employee_code})
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}


        {/* Accountants — admins always; managers on create only. Drives
            the accountant dashboard scope and the finance views. Defaults
            to the oldest accountant user on create when left blank; only
            an admin can reassign afterwards. */}
        {canPickAccountant && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Accountants</CardTitle>
              <CardDescription>
                The accountants assigned to this project see its files,
                payments, and finance summary. Leave blank on create to default
                to the oldest accountant in the system.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField label="Accountants" error={errors.accountant_ids?.message}>
                <Controller
                  control={control}
                  name="accountant_ids"
                  render={({ field }) => (
                    <AccountantMultiSelect
                      value={field.value}
                      onChange={ids => {
                        const previous = field.value;
                        field.onChange(ids);
                        const currentUploaders = form.getValues('file_uploader_accountant_ids');
                        const pruned = currentUploaders.filter(id => ids.includes(id));
                        const added = ids.filter(id => !previous.includes(id));
                        form.setValue('file_uploader_accountant_ids', [...pruned, ...added], {
                          shouldDirty: true,
                        });
                      }}
                      options={accountantOptions}
                      loading={accountantUsersQuery.isLoading}
                    />
                  )}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Who can add files</CardTitle>
              <CardDescription>
                Choose who may upload files on this project. The lists include
                every manager and accountant — picking someone also assigns
                them to the project if they are not already. Admin always can.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField label="Managers" error={errors.file_uploader_manager_ids?.message}>
                <Controller
                  control={control}
                  name="file_uploader_manager_ids"
                  render={({ field }) => (
                    <ManagerMultiSelect
                      value={field.value}
                      onChange={ids => {
                        field.onChange(ids);
                        const currentManagers = form.getValues('manager_ids');
                        const missing = ids.filter(id => !currentManagers.includes(id));
                        if (missing.length > 0) {
                          form.setValue('manager_ids', [...currentManagers, ...missing], {
                            shouldDirty: true,
                          });
                        }
                      }}
                      options={managerOptions}
                      loading={managerCandidatesQuery.isLoading}
                    />
                  )}
                />
              </FormField>
              <FormField label="Accountants" error={errors.file_uploader_accountant_ids?.message}>
                <Controller
                  control={control}
                  name="file_uploader_accountant_ids"
                  render={({ field }) => (
                    <AccountantMultiSelect
                      value={field.value}
                      onChange={ids => {
                        field.onChange(ids);
                        const currentAccountants = form.getValues('accountant_ids');
                        const missing = ids.filter(id => !currentAccountants.includes(id));
                        if (missing.length > 0) {
                          form.setValue('accountant_ids', [...currentAccountants, ...missing], {
                            shouldDirty: true,
                          });
                        }
                      }}
                      options={accountantOptions}
                      loading={accountantUsersQuery.isLoading}
                    />
                  )}
                />
              </FormField>
            </CardContent>
          </Card>
        )}

        {/* Assigned team — visible for both admins and the project's
            manager. Saved separately via PUT /members. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assigned team</CardTitle>
            <CardDescription>
              Engineers and managers on this project's team. Only assigned
              members can log hours against the project. The list shows active
              employees with an engineer or manager login account — admins and
              accountants are not listed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Controller
              control={control}
              name="assigned_employee_ids"
              render={({ field }) => (
                <TeamMultiSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={rosterOptions}
                  loading={rosterQuery.isLoading}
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
                navigate(isEditMode && id ? area(`/projects/${id}`) : area('/projects'))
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

type ServiceOption = {
  id: string;
  name_en: string;
  name_ar?: string | null;
};

function ServiceMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: ServiceOption[];
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selectedSet = new Set(value);
  const selectedOptions = options.filter(option => selectedSet.has(option.id));

  const toggle = (id: string) => {
    onChange(selectedSet.has(id) ? value.filter(v => v !== id) : [...value, id]);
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
              ? 'No services selected'
              : `${value.length} service${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search services..." />
            <CommandList>
              <CommandEmpty>No services found.</CommandEmpty>
              <CommandGroup>
                {options.map(option => {
                  const isSelected = selectedSet.has(option.id);
                  return (
                    <CommandItem
                      key={option.id}
                      value={option.name_en}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span>{option.name_en}</span>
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
          {selectedOptions.map(option => (
            <Badge key={option.id} variant="secondary" className="gap-1 pr-1">
              {option.name_en}
              <button
                type="button"
                aria-label={`Remove ${option.name_en}`}
                onClick={() => remove(option.id)}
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

type ManagerOption = {
  id: string;
  display_name: string;
  employee_code: string;
};

function ManagerMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: ManagerOption[];
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selectedSet = new Set(value);
  const selectedOptions = options.filter(option => selectedSet.has(option.id));

  const toggle = (id: string) => {
    onChange(selectedSet.has(id) ? value.filter(v => v !== id) : [...value, id]);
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
              ? 'No managers selected'
              : `${value.length} manager${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search managers..." />
            <CommandList>
              <CommandEmpty>No managers found.</CommandEmpty>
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
          {selectedOptions.map(option => (
            <Badge key={option.id} variant="secondary" className="gap-1 pr-1">
              {option.display_name}
              <button
                type="button"
                aria-label={`Remove ${option.display_name}`}
                onClick={() => remove(option.id)}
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

function AccountantMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: AccountantOption[];
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selectedSet = new Set(value);
  const selectedOptions = options.filter(option => selectedSet.has(option.id));

  const toggle = (id: string) => {
    onChange(selectedSet.has(id) ? value.filter(v => v !== id) : [...value, id]);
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
              ? 'No accountants selected'
              : `${value.length} accountant${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search accountants..." />
            <CommandList>
              <CommandEmpty>No accountants found.</CommandEmpty>
              <CommandGroup>
                {options.map(option => {
                  const isSelected = selectedSet.has(option.id);
                  return (
                    <CommandItem
                      key={option.id}
                      value={`${option.name} ${option.email}`}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="flex-1">{option.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {option.email}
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
          {selectedOptions.map(option => (
            <Badge key={option.id} variant="secondary" className="gap-1 pr-1">
              {option.name}
              <button
                type="button"
                aria-label={`Remove ${option.name}`}
                onClick={() => remove(option.id)}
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

/** What the roster picker needs to label and submit a choice. */
type RosterOption = {
  id: string;
  display_name: string;
  employee_code: string;
  /** Linked login role; null when unknown (legacy roster rows). */
  role?: EmployeeRole | null;
};

/**
 * Human label for a roster member's login role. Returns null for an
 * unknown role so the caller renders no badge rather than a guess.
 */
function roleLabel(role?: EmployeeRole | null): string | null {
  switch (role) {
    case 'user':
      return 'Engineer';
    case 'manager':
      return 'Manager';
    case 'admin':
      return 'Admin';
    case 'accountant':
      return 'Accountant';
    default:
      return null;
  }
}

/**
 * Multi-select picker for the project team roster — engineers and
 * managers, each tagged with its role.
 *
 * Bounded list (the parent caps `per_page=200` on the backing query)
 * so this is intentionally NOT paginated — search-as-you-type filtering
 * is enough at the team scale we're targeting. If the candidate list
 * ever grows past that we'd swap this for a paginated server-side
 * search; until then keeping everything client-side avoids a round-trip
 * on every keystroke.
 */
function TeamMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: RosterOption[];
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
              ? 'Select team members…'
              : `${value.length} member${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search team members…" />
            <CommandList>
              <CommandEmpty>No team members found.</CommandEmpty>
              <CommandGroup>
                {options.map(option => {
                  const isSelected = selectedSet.has(option.id);
                  const label = roleLabel(option.role);
                  return (
                    <CommandItem
                      key={option.id}
                      value={`${option.display_name} ${option.employee_code} ${label ?? ''}`}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="flex-1">{option.display_name}</span>
                      {label && (
                        <Badge
                          variant="outline"
                          className="ml-2 shrink-0 px-1.5 py-0 text-[10px] font-normal"
                        >
                          {label}
                        </Badge>
                      )}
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
          {selectedOptions.map(opt => {
            const label = roleLabel(opt.role);
            return (
              <Badge key={opt.id} variant="secondary" className="gap-1 pr-1">
                {opt.display_name}
                {label && (
                  <span className="ml-1 text-[10px] uppercase opacity-70">
                    {label}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${opt.display_name}`}
                  onClick={() => remove(opt.id)}
                  className="ml-1 rounded-sm p-0.5 hover:bg-muted-foreground/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            );
          })}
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
