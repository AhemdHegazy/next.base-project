import { useState } from 'react';
import { Eye, Pencil, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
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
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { TaskDueDateLine } from '@/components/tasks/TaskDueDateLine';
import { viewerStatus } from '@/components/tasks/viewerStatus';
import { hasIncompleteTaskData, isAssignedToMe, myRaciLabel, projectManagerNames, responsibleNames } from '@/components/tasks/raci';
import { useTasksList, useChangeTaskStatus, useDeleteTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useAuth } from '@/contexts/AuthContext';
import { apiErrorMessage } from '@/integrations/laravel/client';
import { unmetTaskStatusRequirements } from '@/utils/taskStatusRequirements';
import { cn } from '@/lib/utils';
import type { TaskListParams, Task } from '@/types/task';

interface TasksTableProps {
  filters: TaskListParams;
  page: number;
  perPage: number;
  sort: string;
  direction: 'asc' | 'desc';
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
  onSortChange: (sort: string, direction: 'asc' | 'desc') => void;
  onViewDetail: (taskId: string) => void;
  onEdit: (task: Task) => void;
}

export function TasksTable({
  filters,
  page,
  perPage,
  sort,
  direction,
  onPageChange,
  onPerPageChange,
  onSortChange,
  onViewDetail,
  onEdit,
}: TasksTableProps) {
  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const { user } = useAuth();

  const params = { ...filters, page, per_page: perPage, sort, direction };
  const { data, isLoading, isFetching } = useTasksList(params);
  const { data: statuses }              = useTaskStatuses();
  const changeStatusMutation            = useChangeTaskStatus();
  const deleteMutation                  = useDeleteTask();

  function toggleSort(col: string) {
    if (sort === col) {
      onSortChange(col, direction === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(col, 'asc');
    }
  }

  function SortIcon({ col }: { col: string }) {
    if (sort !== col) return null;
    return direction === 'asc'
      ? <ChevronUp className="h-3.5 w-3.5 ml-1 inline" />
      : <ChevronDown className="h-3.5 w-3.5 ml-1 inline" />;
  }

  async function handleDelete() {
    if (!deleteTask) return;
    const deletingTask = deleteTask;
    try {
      await deleteMutation.mutateAsync(deletingTask.id);
      toast.success('Task deleted successfully.');
      setDeleteTask(null);
      if ((data?.data.length ?? 0) <= 1 && page > 1) {
        onPageChange(page - 1);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the task. Please try again.'));
    }
  }

  async function handleStatusChange(task: Task, statusId: string) {
    const destStatus = statuses?.find(status => status.id === statusId);
    const blockers = unmetTaskStatusRequirements(task, destStatus);
    if (blockers.length > 0) {
      toast.error(blockers[0]);
      return;
    }
    try {
      await changeStatusMutation.mutateAsync({ id: task.id, statusId });
      toast.success('Status updated');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update status'));
    }
  }

  const SKELETONS = Array.from({ length: 5 });

  return (
    <>
      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead
                className="cursor-pointer select-none w-[40%]"
                onClick={() => toggleSort('title')}
              >
                Title <SortIcon col="title" />
              </TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead
                className="cursor-pointer select-none"
                onClick={() => toggleSort('due_date')}
              >
                Due <SortIcon col="due_date" />
              </TableHead>
              <TableHead>Responsible</TableHead>
              <TableHead>PM</TableHead>
              <TableHead className="w-[60px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              SKELETONS.map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 8 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : !data?.data.length ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-sm text-muted-foreground">
                  No tasks found.
                </TableCell>
              </TableRow>
            ) : (
              data.data.map((task, rowIndex) => {
                const mine = isAssignedToMe(task, user?.employee_id);
                return (
                <TableRow
                  key={task.id}
                  className={cn(
                    'cursor-pointer hover:bg-muted/40',
                    'animate-in fade-in-0 fill-mode-both duration-300 motion-reduce:animate-none',
                    mine && 'border-l-2 border-l-accent bg-accent/5',
                  )}
                  style={{ animationDelay: `${Math.min(rowIndex, 12) * 35}ms` }}
                  onClick={() => onViewDetail(task.id)}
                >
                  <TableCell className="font-medium text-sm">
                    <span className="flex items-center gap-2">
                      {mine && (
                        <span
                          className="h-2 w-2 rounded-full bg-accent shrink-0 animate-raci-pulse motion-reduce:animate-none"
                          title={`Assigned to you${myRaciLabel(task, user?.employee_id) ? ` · ${myRaciLabel(task, user?.employee_id)}` : ''}`}
                          aria-label="Assigned to you"
                        />
                      )}
                      {task.title}
                      {hasIncompleteTaskData(task) && (
                        <Badge variant="destructive" className="text-[10px]">
                          Incomplete
                        </Badge>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    {task.project
                      ? <Badge variant="secondary" className="text-xs font-normal max-w-[140px] truncate">{task.project.name}</Badge>
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    {task.project?.client
                      ? <Badge variant="outline" className="text-xs font-normal max-w-[140px] truncate">{task.project.client.name_en}</Badge>
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Select
                      value={task.task_status_id}
                      onValueChange={(v) => handleStatusChange(task, v)}
                      disabled={!task.can_change_status}
                    >
                      <SelectTrigger className="h-7 w-[140px] text-xs border-0 bg-transparent p-0 focus:ring-0">
                        <SelectValue>
                          {/* The BADGE shows the viewer status (Completed once your own
                              stage is signed off); the Select below still drives the
                              task's real status. */}
                          {viewerStatus(task) ? <TaskStatusBadge status={viewerStatus(task)!} size="sm" /> : '—'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {statuses?.map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {task.due_date ? (
                      <TaskDueDateLine dueDate={task.due_date} status={task.status} compact />
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {(() => {
                      const { shown, label } = responsibleNames(task, 2);
                      if (shown.length === 0) {
                        return <span className="text-destructive">Missing required assignment</span>;
                      }
                      return <span className="line-clamp-1">{label}</span>;
                    })()}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {(() => {
                      const { shown, label } = projectManagerNames(task, 2);
                      return shown.length > 0 ? <span className="line-clamp-1">{label}</span> : '—';
                    })()}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <span className="sr-only">Actions</span>
                          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                            <circle cx="10" cy="4" r="1.5" />
                            <circle cx="10" cy="10" r="1.5" />
                            <circle cx="10" cy="16" r="1.5" />
                          </svg>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onViewDetail(task.id)}>
                          <Eye className="h-4 w-4 mr-2" /> View
                        </DropdownMenuItem>
                        {task.can_edit && (
                          <DropdownMenuItem onClick={() => onEdit(task)}>
                            <Pencil className="h-4 w-4 mr-2" /> Edit
                          </DropdownMenuItem>
                        )}
                        {task.can_delete && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTask(task)}
                            >
                              <Trash2 className="h-4 w-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination
        page={page}
        perPage={perPage}
        total={data?.meta.total ?? 0}
        totalPages={data?.meta.last_page ?? 1}
        onPageChange={onPageChange}
        onPerPageChange={onPerPageChange}
        itemLabel={{ singular: 'task', plural: 'tasks' }}
        disabled={isLoading || isFetching}
      />

      <AlertDialog
        open={!!deleteTask}
        dismissible={!deleteMutation.isPending}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTask(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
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
