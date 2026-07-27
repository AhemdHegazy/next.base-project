/**
 * Kanban board view for tasks.
 * Fetches ALL matching tasks (paged through the list endpoint at its
 * 100-per-page cap) so every task lands in a column — columns map 1:1 to
 * task statuses ordered by `status.order` and are grouped client-side.
 */
import { DragDropContext, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { DraggableTaskCard } from '@/components/tasks/DraggableTaskCard';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { useAllTasksList, useChangeTaskStatus, useReorderTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import type { TaskListParams, Task, TaskStatus } from '@/types/task';

interface TasksBoardProps {
  filters: TaskListParams;
  onViewDetail: (taskId: string) => void;
}

/**
 * Optimistically move `taskId` into `newStatusId` at position `destIndex`,
 * returning a fresh task list with sequential `order` reassigned within both
 * the source and destination columns. Called from `onDragEnd` so a dropped
 * card lands in its new column instantly — before the status/reorder mutations
 * round-trip — instead of snapping back to the old column and jumping after the
 * refetch. `getColumnTasks` re-buckets by `task_status_id` + `order`, so those
 * two fields plus the embedded `status` (drives the card's color) are all we
 * need to touch.
 */
function moveTaskOptimistic(
  list: Task[],
  taskId: string,
  newStatusId: string,
  destIndex: number,
  newStatus?: TaskStatus | null,
): Task[] {
  const moving = list.find((t) => t.id === taskId);
  if (!moving) return list;

  const sourceStatusId = moving.task_status_id;
  const updatedMoving: Task = {
    ...moving,
    task_status_id: newStatusId,
    status: newStatus ?? moving.status,
  };

  // Destination column (minus the moving card), with the card re-inserted at
  // the drop index.
  const dest = list
    .filter((t) => t.task_status_id === newStatusId && t.id !== taskId)
    .sort((a, b) => a.order - b.order);
  dest.splice(Math.max(0, Math.min(destIndex, dest.length)), 0, updatedMoving);

  const reindexed = new Map<string, Task>();
  dest.forEach((t, i) => reindexed.set(t.id, { ...t, order: i }));

  // Cross-column move: also re-pack the source column it left behind.
  if (sourceStatusId !== newStatusId) {
    list
      .filter((t) => t.task_status_id === sourceStatusId && t.id !== taskId)
      .sort((a, b) => a.order - b.order)
      .forEach((t, i) => reindexed.set(t.id, { ...t, order: i }));
  }

  return list.map((t) => reindexed.get(t.id) ?? t);
}

export function TasksBoard({ filters, onViewDetail }: TasksBoardProps) {
  const { data: tasksData, isLoading } = useAllTasksList(filters);
  const { data: statuses }             = useTaskStatuses();
  const changeStatusMutation           = useChangeTaskStatus();
  const reorderMutation                = useReorderTask();
  const qc                             = useQueryClient();

  const tasks = tasksData ?? [];

  function getColumnTasks(statusId: string): Task[] {
    return tasks
      .filter((t) => t.task_status_id === statusId)
      .sort((a, b) => a.order - b.order);
  }

  async function onDragEnd(result: DropResult) {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const taskId    = draggableId;
    const newStatus = destination.droppableId;

    const dragged = tasks.find((t) => t.id === taskId);
    const movedColumns = source.droppableId !== destination.droppableId;

    // Block status changes the user isn't permitted to make.
    if (movedColumns && !dragged?.can_change_status) {
      toast.error("You can't change this task's status");
      return;
    }

    // Place the card optimistically so it lands the instant it's dropped — no
    // snap-back to the old column while the mutations round-trip. Snapshot the
    // prior cache first so a failed move can roll back. The key mirrors
    // `useAllTasksList`'s `['tasks', 'all', params]`.
    const key = ['tasks', 'all', filters] as const;
    const previous = qc.getQueryData<Task[]>(key);
    const destStatus = statuses?.find((s) => s.id === newStatus);
    qc.setQueryData<Task[]>(key, (old) =>
      moveTaskOptimistic(old ?? [], taskId, newStatus, destination.index, destStatus),
    );

    try {
      if (movedColumns) {
        await changeStatusMutation.mutateAsync({ id: taskId, statusId: newStatus });
        toast.success(`Moved to "${destStatus?.name ?? 'new status'}"`);
      }
      await reorderMutation.mutateAsync({ id: taskId, order: destination.index });
    } catch {
      qc.setQueryData(key, previous); // roll back the optimistic move
      toast.error('Failed to move task');
    }
  }

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="min-w-[280px] rounded-xl border bg-card shadow-sm overflow-hidden flex-shrink-0 animate-in fade-in-0 fill-mode-both duration-300 motion-reduce:animate-none"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="px-3 pt-3 pb-2 flex items-center justify-between">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-5 w-6 rounded-full" />
            </div>
            <div className="px-2 pb-2 space-y-2">
              {Array.from({ length: 3 }).map((_, j) => (
                <Skeleton key={j} className="h-28 rounded-lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex gap-3 overflow-x-auto pb-4 min-h-[500px] scrollbar-thin">
        {(statuses ?? []).map((status, columnIndex) => {
          const columnTasks = getColumnTasks(status.id);
          return (
            <div
              key={status.id}
              className="flex flex-col min-w-[280px] max-w-[320px] flex-shrink-0 rounded-xl border bg-card shadow-sm overflow-hidden animate-in fade-in-0 slide-in-from-bottom-3 fill-mode-both duration-500 ease-out motion-reduce:animate-none"
              style={{ borderTop: `3px solid ${status.color}`, animationDelay: `${columnIndex * 70}ms` }}
            >
              <div className="flex items-center justify-between px-3 pt-3 pb-2">
                <TaskStatusBadge status={status} />
                <span
                  className="text-xs font-semibold rounded-full px-2 py-0.5 tabular-nums"
                  style={{ backgroundColor: `${status.color}22`, color: status.color }}
                >
                  {columnTasks.length}
                </span>
              </div>

              <Droppable droppableId={status.id}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    // The drop-zone reserve slot (`provided.placeholder`) is
                    // styled into a dashed "ghost" so the landing spot reads
                    // like Trello's. It only exists mid-drag, so these variants
                    // are inert otherwise.
                    className="flex-1 space-y-2 px-2 pb-2 pt-1 min-h-[120px] transition-colors [&_[data-rfd-placeholder-context-id]]:rounded-lg [&_[data-rfd-placeholder-context-id]]:border-2 [&_[data-rfd-placeholder-context-id]]:border-dashed [&_[data-rfd-placeholder-context-id]]:border-primary/30 [&_[data-rfd-placeholder-context-id]]:bg-primary/5"
                    style={{
                      backgroundColor: snapshot.isDraggingOver
                        ? `${status.color}18`
                        : 'transparent',
                    }}
                  >
                    {columnTasks.map((task, index) => (
                      <DraggableTaskCard
                        key={task.id}
                        task={task}
                        draggableId={task.id}
                        index={index}
                        isDragDisabled={!task.can_change_status}
                        enterDelayMs={columnIndex * 70 + Math.min(index, 6) * 45}
                        onClick={() => onViewDetail(task.id)}
                      />
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          );
        })}
      </div>
    </DragDropContext>
  );
}
