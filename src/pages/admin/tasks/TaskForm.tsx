import { useEffect, useMemo, useRef } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { parseISO } from 'date-fns';
import { toast } from 'sonner';
import { toLocalDateString } from '@/utils/localDate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TaskRaciSection } from '@/components/tasks/TaskRaciSection';
import { apiErrorMessage } from '@/integrations/laravel/client';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useCreateTask, useUpdateTask } from '@/hooks/useTasks';
import { useProject, useProjectMembers, useProjectOptions } from '@/hooks/useProjects';
import { useMyAssignedProjects } from '@/hooks/useTimesheets';
import { useClientsList } from '@/hooks/useClients';
import { taskFormSchema, formValuesToPayload, type TaskFormValues } from './taskFormSchema';
import type { Task, TaskAssignment } from '@/types/task';
import {
  requiredRaciRoles,
  resolveTaskStatus,
  statusRequiresDueDate,
} from '@/utils/taskStatusRequirements';

interface TaskFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task;
  defaultProjectId?: string;
  /** When true, the project field is hidden; used when creating tasks from inside a project page. */
  lockProject?: boolean;
}

export function TaskForm({ open, onOpenChange, task, defaultProjectId, lockProject }: TaskFormProps) {
  const isEdit = !!task;
  const { user } = useAuth();
  const isEngineer = user?.role === 'user';
  const isEngineerRef = useRef(isEngineer);
  isEngineerRef.current = isEngineer;

  const { data: statuses } = useTaskStatuses();
  const { data: clients } = useClientsList({ per_page: 100, status: 'active' });
  const { data: lockedProject } = useProject(lockProject ? defaultProjectId : undefined);
  const { data: engineerProjects = [] } = useMyAssignedProjects(isEngineer);

  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  const skipStatusRevalidate = useRef(true);

  const {
    register,
    handleSubmit,
    watch,
    control,
    reset,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: (values, context, options) => {
      const status = resolveTaskStatus(statusesRef.current, values.task_status_id || undefined);
      return zodResolver(
        taskFormSchema(status, { requireClient: !isEngineerRef.current }),
      )(values, context, options);
    },
    defaultValues: {
      client_id: lockedProject?.client_id ?? lockedProject?.client?.id ?? '',
      project_id: defaultProjectId ?? '',
      title: '',
      description: '',
      task_status_id: '',
      due_date: '',
      assignments: [],
    },
  });

  const watchedClientId = watch('client_id');
  const watchedProjectId = watch('project_id');
  const watchedAssignments = watch('assignments');
  const watchedStatusId = watch('task_status_id');
  const { data: clientProjects = [] } = useProjectOptions(
    watchedClientId || undefined,
    open && !isEngineer && !lockProject,
  );
  const availableProjects = isEngineer ? engineerProjects : clientProjects;
  const resolvedStatus = resolveTaskStatus(statuses, watchedStatusId || undefined);
  const requiredRoles = requiredRaciRoles(resolvedStatus);
  const dueDateRequired = statusRequiresDueDate(resolvedStatus);
  const visibleProjects = useMemo(() => {
    if (isEngineer) return availableProjects;
    if (isEdit || lockProject) return availableProjects;
    if (!watchedClientId) return [];
    return availableProjects.filter(
      (project) =>
        project.client_id === watchedClientId || project.client?.id === watchedClientId,
    );
  }, [availableProjects, isEdit, lockProject, isEngineer, watchedClientId]);

  const projectOptions = useMemo(() => {
    const options = visibleProjects.map((project) => ({
      value: project.id,
      label: `${project.code} — ${project.name}`,
      keywords: project.client?.name_en ?? '',
    }));

    // Keep the current project selectable even if it fell off the scoped list
    // (e.g. engineer was removed from a roster but still owns the task).
    if (
      isEdit &&
      task?.project_id &&
      !options.some((option) => option.value === task.project_id)
    ) {
      options.unshift({
        value: task.project_id,
        label: task.project
          ? `${task.project.code} — ${task.project.name}`
          : task.project_id,
        keywords: task.project?.client?.name_en ?? '',
      });
    }

    return options;
  }, [visibleProjects, isEdit, task]);

  const { data: membersData } = useProjectMembers(watchedProjectId || undefined, { per_page: 100 });
  const projectMembers = membersData?.data ?? [];

  useEffect(() => {
    if (!open) return;
    if (task) {
      reset({
        client_id: task.project?.client?.id ?? '',
        project_id: task.project_id,
        title: task.title,
        description: task.description ?? '',
        task_status_id: task.task_status_id ?? '',
        due_date: task.due_date ?? '',
        assignments: (task.assignments ?? []).map((a) => ({
          employee_id: a.employee_id,
          raci_role: a.raci_role,
        })),
      });
    } else {
      reset({
        client_id: lockedProject?.client_id ?? lockedProject?.client?.id ?? '',
        project_id: defaultProjectId ?? '',
        title: '',
        description: '',
        task_status_id: '',
        due_date: '',
        assignments: [],
      });
    }
  }, [task, defaultProjectId, lockedProject, open, reset]);

  useEffect(() => {
    if (!open) {
      skipStatusRevalidate.current = true;
      return;
    }
    if (skipStatusRevalidate.current) {
      skipStatusRevalidate.current = false;
      return;
    }
    void trigger(['assignments', 'due_date']);
  }, [watchedStatusId, trigger, open]);

  function handleClientChange(value: string) {
    const next = value === '__none__' ? '' : value;
    setValue('client_id', next, { shouldDirty: true, shouldValidate: true });
    setValue('project_id', '', { shouldDirty: true, shouldValidate: true });
    setValue('assignments', [], { shouldDirty: true, shouldValidate: true });
  }

  function handleProjectChange(value: string, onChange: (value: string) => void) {
    onChange(value);
    setValue('assignments', [], { shouldDirty: true, shouldValidate: true });
  }

  async function onSubmit(values: TaskFormValues) {
    const selectedProject = availableProjects.find((project) => project.id === values.project_id);
    const clientId =
      values.client_id ||
      selectedProject?.client_id ||
      selectedProject?.client?.id ||
      '';

    if (!clientId) {
      toast.error('Could not determine the client for this project.');
      return;
    }

    const payload = formValuesToPayload(values, clientId);
    try {
      if (isEdit) {
        await updateMutation.mutateAsync({ id: task!.id, payload });
        toast.success('Task updated');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('Task created');
      }
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, 'An error occurred'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Task' : 'New Task'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-2">
          {!lockProject && (
            <>
              {!isEdit && !isEngineer && (
                <div className="space-y-1.5">
                  <Label>Client *</Label>
                  <Controller
                    name="client_id"
                    control={control}
                    render={({ field }) => (
                      <Select
                        value={field.value || '__none__'}
                        onValueChange={handleClientChange}
                      >
                        <SelectTrigger className={errors.client_id ? 'border-destructive' : ''}>
                          <SelectValue placeholder="Select client..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Select client...</SelectItem>
                          {clients?.data.map((client) => (
                            <SelectItem key={client.id} value={client.id}>
                              {client.name_en}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.client_id && (
                    <p className="text-xs text-destructive">{errors.client_id.message}</p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="project_id">Project *</Label>
                <Controller
                  name="project_id"
                  control={control}
                  render={({ field }) => (
                    <SearchableSelect
                      id="project_id"
                      options={projectOptions}
                      value={field.value}
                      onChange={(value) => handleProjectChange(value, field.onChange)}
                      placeholder="Select project..."
                      searchPlaceholder="Search projects..."
                      emptyText={
                        isEngineer
                          ? 'No projects assigned to you.'
                          : isEdit || watchedClientId
                            ? 'No projects found.'
                            : 'Select a client first.'
                      }
                      disabled={!isEngineer && !isEdit && !watchedClientId}
                      className={errors.project_id ? 'border-destructive' : ''}
                      modal
                      contentClassName="z-[200]"
                      aria-label="Project"
                    />
                  )}
                />
                {errors.project_id && (
                  <p className="text-xs text-destructive">{errors.project_id.message}</p>
                )}
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              {...register('title')}
              className={errors.title ? 'border-destructive' : ''}
              placeholder="Task title..."
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              {...register('description')}
              placeholder="Describe the task..."
              className="min-h-[80px] resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Controller
                name="task_status_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value || '__none__'}
                    onValueChange={(value) => field.onChange(value === '__none__' ? '' : value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Default</SelectItem>
                      {statuses?.map((status) => (
                        <SelectItem key={status.id} value={status.id}>
                          {status.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Due Date{dueDateRequired ? ' *' : ''}</Label>
              <Controller
                name="due_date"
                control={control}
                render={({ field }) => (
                  <DatePickerInput
                    value={field.value ? parseISO(field.value) : null}
                    onChange={(date) =>
                      field.onChange(date ? toLocalDateString(date) : '')
                    }
                    placeholder="Pick a date"
                    className={errors.due_date ? 'border-destructive' : ''}
                  />
                )}
              />
              {errors.due_date && (
                <p className="text-xs text-destructive">{errors.due_date.message}</p>
              )}
            </div>
          </div>

          {watchedProjectId && (
            <div className="space-y-1.5 border rounded-md p-3">
              <Label className="text-sm font-semibold">
                RACI Assignments{requiredRoles.length > 0 ? ' *' : ''}
              </Label>
              <TaskRaciSection
                assignments={watchedAssignments as Omit<TaskAssignment, 'id'>[]}
                projectMembers={projectMembers}
                requiredRoles={requiredRoles}
                onChange={(updated) =>
                  setValue('assignments', updated as TaskFormValues['assignments'], {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
              {errors.assignments && (
                <p className="text-xs text-destructive">{errors.assignments.message}</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : isEdit ? 'Save changes' : 'Create task'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
