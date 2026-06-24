import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { parseISO } from 'date-fns';
import { toast } from 'sonner';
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
import { TaskRaciSection } from '@/components/tasks/TaskRaciSection';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useCreateTask, useUpdateTask } from '@/hooks/useTasks';
import { useProjectsList } from '@/hooks/useProjects';
import { useProjectMembers } from '@/hooks/useProjects';
import { useClientsList } from '@/hooks/useClients';
import { taskFormSchema, formValuesToPayload, type TaskFormValues } from './taskFormSchema';
import type { Task, TaskAssignment } from '@/types/task';

interface TaskFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task;
  defaultProjectId?: string;
  /** When true, the project field is hidden — used when creating tasks from inside a project page. */
  lockProject?: boolean;
}

export function TaskForm({ open, onOpenChange, task, defaultProjectId, lockProject }: TaskFormProps) {
  const isEdit = !!task;

  // Client filter state — only relevant when project is not locked and not editing
  const [clientId, setClientId] = useState<string>('');

  const { data: statuses } = useTaskStatuses();
  const { data: clients } = useClientsList({ per_page: 100, status: 'active' });

  // When project is locked we don't need a project list at all.
  // When editing, show all projects (disabled — user can't change it).
  // Otherwise filter by selected client when one is chosen.
  const { data: projects } = useProjectsList({
    per_page: 100,
    status: 'active',
    ...(clientId ? { client_id: clientId } : {}),
  });

  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();

  const {
    register,
    handleSubmit,
    watch,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      project_id: defaultProjectId ?? '',
      title: '',
      description: '',
      task_status_id: '',
      admin_due_date: '',
      engineer_due_date: '',
      assignments: [],
    },
  });

  const watchedProjectId = watch('project_id');
  const watchedAssignments = watch('assignments');

  const { data: membersData } = useProjectMembers(watchedProjectId || undefined, { per_page: 100 });
  const projectMembers = membersData?.data ?? [];

  useEffect(() => {
    if (!open) return;
    if (task) {
      reset({
        project_id: task.project_id,
        title: task.title,
        description: task.description ?? '',
        task_status_id: task.task_status_id ?? '',
        admin_due_date: task.admin_due_date ?? '',
        engineer_due_date: task.engineer_due_date ?? '',
        assignments: (task.assignments ?? []).map((a) => ({
          employee_id: a.employee_id,
          raci_role: a.raci_role,
        })),
      });
    } else {
      setClientId('');
      reset({
        project_id: defaultProjectId ?? '',
        title: '',
        description: '',
        task_status_id: '',
        admin_due_date: '',
        engineer_due_date: '',
        assignments: [],
      });
    }
  }, [task, defaultProjectId, open]);

  function handleClientChange(value: string) {
    const next = value === '__all__' ? '' : value;
    setClientId(next);
    setValue('project_id', '');
  }

  async function onSubmit(values: TaskFormValues) {
    const payload = formValuesToPayload(values);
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
      const msg = err instanceof Error ? err.message : 'An error occurred';
      toast.error(msg);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Task' : 'New Task'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-2">
          {/* Project selection — hidden when locked (project page context) */}
          {!lockProject && (
            <>
              {/* Client filter — only shown when creating (not editing) */}
              {!isEdit && (
                <div className="space-y-1.5">
                  <Label>Client</Label>
                  <Select
                    value={clientId || '__all__'}
                    onValueChange={handleClientChange}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="All clients" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">All clients</SelectItem>
                      {clients?.data.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name_en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Project */}
              <div className="space-y-1.5">
                <Label htmlFor="project_id">Project *</Label>
                <Controller
                  name="project_id"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={isEdit}>
                      <SelectTrigger id="project_id" className={errors.project_id ? 'border-destructive' : ''}>
                        <SelectValue placeholder="Select project..." />
                      </SelectTrigger>
                      <SelectContent>
                        {projects?.data.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.project_id && (
                  <p className="text-xs text-destructive">{errors.project_id.message}</p>
                )}
              </div>
            </>
          )}

          {/* Title */}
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

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              {...register('description')}
              placeholder="Describe the task..."
              className="min-h-[80px] resize-none"
            />
          </div>

          {/* Status + Due Dates row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Controller
                name="task_status_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value || '__none__'}
                    onValueChange={(v) => field.onChange(v === '__none__' ? '' : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Default</SelectItem>
                      {statuses?.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Admin Due Date</Label>
              <Controller
                name="admin_due_date"
                control={control}
                render={({ field }) => (
                  <DatePickerInput
                    value={field.value ? parseISO(field.value) : null}
                    onChange={(date) =>
                      field.onChange(date ? date.toISOString().slice(0, 10) : '')
                    }
                    placeholder="Pick a date"
                  />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Engineer Due Date</Label>
              <Controller
                name="engineer_due_date"
                control={control}
                render={({ field }) => (
                  <DatePickerInput
                    value={field.value ? parseISO(field.value) : null}
                    onChange={(date) =>
                      field.onChange(date ? date.toISOString().slice(0, 10) : '')
                    }
                    placeholder="Pick a date"
                  />
                )}
              />
            </div>
          </div>

          {/* RACI */}
          {watchedProjectId && (
            <div className="space-y-1.5 border rounded-md p-3">
              <Label className="text-sm font-semibold">RACI Assignments</Label>
              <TaskRaciSection
                assignments={watchedAssignments as Omit<TaskAssignment, 'id'>[]}
                projectMembers={projectMembers}
                onChange={(updated) =>
                  setValue('assignments', updated as TaskFormValues['assignments'])
                }
              />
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
