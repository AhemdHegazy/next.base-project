import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { Pencil, Trash2 } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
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
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { TaskComments } from '@/components/tasks/TaskComments';
import { TaskAttachments } from '@/components/tasks/TaskAttachments';
import { TaskRaciSection } from '@/components/tasks/TaskRaciSection';
import { TaskLoggedHours } from '@/components/tasks/TaskLoggedHours';
import { useTask, useChangeTaskStatus, useDeleteTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useProjectMembers } from '@/hooks/useProjects';
import { TaskForm } from './TaskForm';
import { format, parseISO } from 'date-fns';

interface TaskDetailProps {
  taskId: string | null;
  onClose: () => void;
}

export function TaskDetail({ taskId, onClose }: TaskDetailProps) {
  const [editOpen, setEditOpen]   = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: task, isLoading } = useTask(taskId ?? undefined);
  const { data: statuses }        = useTaskStatuses();
  const { data: membersData }     = useProjectMembers(task?.project_id, { per_page: 100 });
  const projectMembers = membersData?.data ?? [];

  const changeStatusMutation = useChangeTaskStatus();
  const deleteMutation       = useDeleteTask();

  // Capability flags come from the API (TaskPolicy), never role strings.
  const canEdit         = task?.can_edit ?? false;
  const canDelete       = task?.can_delete ?? false;
  const canChangeStatus = task?.can_change_status ?? false;

  // Build the mentionable users list: reporter + RACI assignees (deduplicated)
  const mentionableUsers = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string; label?: string }[] = [];

    if (task?.reporter) {
      seen.add(task.reporter.id);
      list.push({ id: task.reporter.id, name: task.reporter.name, label: 'Reporter' });
    }

    (task?.assignments ?? []).forEach((a) => {
      const emp = a.employee;
      if (emp && !seen.has(emp.id)) {
        seen.add(emp.id);
        list.push({
          id: emp.id,
          name: emp.display_name,
          label: a.raci_role.charAt(0).toUpperCase() + a.raci_role.slice(1),
        });
      }
    });

    return list;
  }, [task?.reporter, task?.assignments]);

  async function handleStatusChange(statusId: string) {
    if (!task) return;
    try {
      await changeStatusMutation.mutateAsync({ id: task.id, statusId });
      toast.success('Status updated');
    } catch {
      toast.error('Failed to update status');
    }
  }

  async function handleDelete() {
    if (!task) return;
    try {
      await deleteMutation.mutateAsync(task.id);
      toast.success('Task deleted');
      onClose();
    } catch {
      toast.error('Failed to delete task');
    }
  }

  return (
    <>
      <Sheet open={!!taskId} onOpenChange={(open) => { if (!open) onClose(); }}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
          {isLoading || !task ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : (
            <>
              <SheetHeader className="px-6 pt-6 pb-4 border-b">
                <div className="flex items-start justify-between gap-3">
                  <SheetTitle className="text-base font-semibold leading-snug flex-1">
                    {task.title}
                  </SheetTitle>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {canEdit && (
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditOpen(true)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap mt-2">
                  {task.status && <TaskStatusBadge status={task.status} />}

                  <Select value={task.task_status_id} onValueChange={handleStatusChange} disabled={!canChangeStatus}>
                    <SelectTrigger className="h-7 w-[140px] text-xs">
                      <SelectValue placeholder="Change status" />
                    </SelectTrigger>
                    <SelectContent>
                      {statuses?.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-3 text-xs text-muted-foreground">
                  {task.project && (
                    <div>
                      <span className="font-medium text-foreground">Project: </span>
                      {task.project.code}
                    </div>
                  )}
                  {task.reporter && (
                    <div>
                      <span className="font-medium text-foreground">Reporter: </span>
                      {task.reporter.name}
                    </div>
                  )}
                  {task.admin_due_date && (
                    <div>
                      <span className="font-medium text-foreground">Admin due: </span>
                      {format(parseISO(task.admin_due_date), 'MMM d, yyyy')}
                    </div>
                  )}
                  {task.engineer_due_date && (
                    <div>
                      <span className="font-medium text-foreground">Engineer due: </span>
                      {format(parseISO(task.engineer_due_date), 'MMM d, yyyy')}
                    </div>
                  )}
                </div>
              </SheetHeader>

              <div className="px-6 py-4">
                <Tabs defaultValue="details">
                  <TabsList className="mb-4">
                    <TabsTrigger value="details">Details</TabsTrigger>
                    <TabsTrigger value="raci">RACI</TabsTrigger>
                    <TabsTrigger value="hours">
                      Hours {(task.logged_hours ?? 0) > 0 && `(${(task.logged_hours ?? 0).toFixed(2).replace(/\.00$/, '')}h)`}
                    </TabsTrigger>
                    <TabsTrigger value="comments">
                      Comments {(task.comments_count ?? 0) > 0 && `(${task.comments_count})`}
                    </TabsTrigger>
                    <TabsTrigger value="attachments">
                      Files {(task.attachments_count ?? 0) > 0 && `(${task.attachments_count})`}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="details" className="space-y-4">
                    {task.description ? (
                      <p className="text-sm whitespace-pre-wrap">{task.description}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">No description provided.</p>
                    )}
                  </TabsContent>

                  <TabsContent value="raci">
                    <TaskRaciSection
                      assignments={task.assignments ?? []}
                      projectMembers={projectMembers}
                      onChange={() => {}}
                      readOnly
                    />
                  </TabsContent>

                  <TabsContent value="hours">
                    <TaskLoggedHours taskId={task.id} totalHours={task.logged_hours} />
                  </TabsContent>

                  <TabsContent value="comments">
                    <TaskComments taskId={task.id} mentionableUsers={mentionableUsers} />
                  </TabsContent>

                  <TabsContent value="attachments">
                    <TaskAttachments
                      taskId={task.id}
                      attachments={task.attachments ?? []}
                      canUpload={canEdit}
                    />
                  </TabsContent>
                </Tabs>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {task && (
        <TaskForm open={editOpen} onOpenChange={setEditOpen} task={task} />
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the task and all its comments and attachments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
