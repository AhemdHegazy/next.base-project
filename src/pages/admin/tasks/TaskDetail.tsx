import { useState } from 'react';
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
import { TaskDueDateLine } from '@/components/tasks/TaskDueDateLine';
import { viewerStatus, waitingOnOthers } from '@/components/tasks/viewerStatus';
import { TaskComments } from '@/components/tasks/TaskComments';
import { TaskAttachments } from '@/components/tasks/TaskAttachments';
import { TaskRaciSection } from '@/components/tasks/TaskRaciSection';
import { RaciChainStepper } from '@/components/tasks/RaciChainStepper';
import { TaskLoggedHours } from '@/components/tasks/TaskLoggedHours';
import { useTask, useChangeTaskStatus, useDeleteTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useProjectMembers } from '@/hooks/useProjects';
import { apiErrorMessage } from '@/integrations/laravel/client';
import { formatDuration } from '@/utils/duration';
import { requiredRaciRoles, unmetTaskStatusRequirements } from '@/utils/taskStatusRequirements';
import { TaskForm } from './TaskForm';

interface TaskDetailProps {
  taskId: string | null;
  onClose: () => void;
  /** Tab to open on, when arriving from a notification deep link. */
  initialTab?: string | null;
  /** Comment to scroll to and highlight, from a comment/mention notification. */
  highlightCommentId?: string | null;
}

const TABS = ['details', 'raci', 'hours', 'comments', 'attachments'];

export function TaskDetail({ taskId, onClose, initialTab, highlightCommentId }: TaskDetailProps) {
  const [editOpen, setEditOpen]   = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // A deep link may name a tab; anything unrecognised falls back to Details.
  const defaultTab = initialTab && TABS.includes(initialTab) ? initialTab : 'details';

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

  // The mentionable list comes from the API. It used to be built here, mixing
  // the reporter's USER id with assignees' EMPLOYEE ids in the same field —
  // which meant a mention token could not be resolved back to a person.
  // TaskResource now supplies a single user-keyed list, filtered to people who
  // actually have a login and can therefore be notified.
  const mentionableUsers = task?.mentionables ?? [];

  async function handleStatusChange(statusId: string) {
    if (!task) return;
    const destStatus = statuses?.find(status => status.id === statusId);
    const blockers = unmetTaskStatusRequirements(task, destStatus);
    if (blockers.length > 0) {
      toast.error(blockers[0]);
      return;
    }
    try {
      const updated = await changeStatusMutation.mutateAsync({ id: task.id, statusId });

      // On a stage held by more than one person, finishing is not the same as
      // the task moving on — say which one actually happened.
      const waiting = waitingOnOthers(updated ?? task);
      toast.success(
        waiting
          ? `Marked complete — waiting on ${waiting} other assignee${waiting === 1 ? '' : 's'}`
          : 'Status updated',
      );
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update status'));
    }
  }

  async function handleDelete() {
    if (!task) return;
    try {
      await deleteMutation.mutateAsync(task.id);
      toast.success('Task deleted successfully.');
      setDeleteOpen(false);
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the task. Please try again.'));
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
                  {viewerStatus(task) && <TaskStatusBadge status={viewerStatus(task)!} />}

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
                  {task.due_date && (
                    <TaskDueDateLine dueDate={task.due_date} status={task.status} className="text-sm" />
                  )}
                </div>
              </SheetHeader>

              <div className="px-6 py-4">
                <Tabs defaultValue={defaultTab}>
                  <TabsList className="mb-4">
                    <TabsTrigger value="details">Details</TabsTrigger>
                    <TabsTrigger value="raci">RACI</TabsTrigger>
                    <TabsTrigger value="hours">
                      Hours {(task.logged_hours ?? 0) > 0 && `(${formatDuration(task.logged_hours ?? 0)})`}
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

                  <TabsContent value="raci" className="space-y-5">
                    <RaciChainStepper task={task} />

                    <TaskRaciSection
                      assignments={task.assignments ?? []}
                      projectMembers={projectMembers}
                      requiredRoles={requiredRaciRoles(task.status)}
                      onChange={() => {}}
                      readOnly
                    />
                  </TabsContent>

                  <TabsContent value="hours">
                    <TaskLoggedHours taskId={task.id} totalHours={task.logged_hours} />
                  </TabsContent>

                  <TabsContent value="comments">
                    <TaskComments
                      taskId={task.id}
                      mentionableUsers={mentionableUsers}
                      highlightCommentId={highlightCommentId}
                    />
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

      <AlertDialog
        open={deleteOpen}
        dismissible={!deleteMutation.isPending}
        onOpenChange={open => {
          if (!deleteMutation.isPending) setDeleteOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the task and all its comments and attachments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
