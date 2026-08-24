/**
 * Kanban board view for tasks.
 * Fetches ALL matching tasks (paged through the list endpoint at its
 * 100-per-page cap) so every task lands in a column — columns map 1:1 to
 * task statuses ordered by `status.order` and are grouped client-side.
 *
 * Cards in a column start soonest-due first. Dragging within a column
 * rewrites `order` and that column then follows the drop rank (the exception
 * to due-date sorting). Dragging across columns still changes status; the
 * destination column stays in due-date order unless it was already drag-ranked.
 */
import { useRef, useState } from 'react';
import { DragDropContext, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { DraggableTaskCard } from '@/components/tasks/DraggableTaskCard';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { apiErrorMessage } from '@/integrations/laravel/client';
import { unmetTaskStatusRequirements } from '@/utils/taskStatusRequirements';
import { viewerStatusId, waitingOnOthers } from '@/components/tasks/viewerStatus';
import { compareTasksByDueDate } from '@/utils/taskDueDateSort';
import { useAllTasksList, useChangeTaskStatus, useReorderTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import type { TaskListParams, Task, TaskStatus } from '@/types/task';

interface TasksBoardProps {
  filters: TaskListParams;
  onViewDetail: (taskId: string) => void;
}

function compareByOrder(a: Task, b: Task): number {
  return a.order - b.order || a.id.localeCompare(b.id);
}

/**
 * Optimistically move `taskId` into `newStatusId` at position `destIndex`,
 * returning a fresh task list with sequential `order` reassigned within both
 * the source and destination columns. Called from `onDragEnd` so a dropped
 * card lands in its new column instantly — before the status/reorder mutations
 * round-trip — instead of snapping back to the old column and jumping after the
 * refetch. `getColumnTasks` re-buckets by the VIEWER status plus either due
 * date or `order`, so those fields plus the embedded `status` (drives the
 * card's color) are all we need to touch.
 *
 * Columns bucket on `viewerStatusId`, not the raw `task_status_id`: once your
 * own RACI stage is signed off the task reads as Completed to you while it
 * really sits in the next holder's To Do. Safe for everyone — anyone who can
 * drag a card has `viewer_status_id === task_status_id` by definition.
 */
function moveTaskOptimistic(
  list: Task[],
  taskId: string,
  newStatusId: string,
  destIndex: number,
  newStatus: TaskStatus | null | undefined,
  destCompare: (a: Task, b: Task) => number,
  sourceCompare: (a: Task, b: Task) => number,
): Task[] {
  const moving = list.find((t) => t.id === taskId);
  if (!moving) return list;

  const sourceStatusId = viewerStatusId(moving);
  const updatedMoving: Task = {
    ...moving,
    task_status_id: newStatusId,
    status: newStatus ?? moving.status,
    // Keep the viewer view in step with the optimistic move, or the card
    // would be re-bucketed straight back out of the column it was dropped in.
    viewer_status_id: newStatusId,
    viewer_status: newStatus ?? moving.viewer_status ?? moving.status,
  };

  // Destination column (minus the moving card), with the card re-inserted at
  // the drop index. Compare must match the column's current visual sort so
  // `destIndex` from the drag library lands in the same slot.
  const dest = list
    .filter((t) => viewerStatusId(t) === newStatusId && t.id !== taskId)
    .sort(destCompare);
  dest.splice(Math.max(0, Math.min(destIndex, dest.length)), 0, updatedMoving);

  const reindexed = new Map<string, Task>();
  dest.forEach((t, i) => reindexed.set(t.id, { ...t, order: i }));

  // Cross-column move: also re-pack the source column it left behind.
  if (sourceStatusId !== newStatusId) {
    list
      .filter((t) => viewerStatusId(t) === sourceStatusId && t.id !== taskId)
      .sort(sourceCompare)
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
  // Columns a user has drag-ranked this session keep that rank instead of
  // snapping back to due date. Fresh loads (and status-column moves) stay
  // soonest-due first. A ref keeps the flag visible if the query cache
  // notifies before the matching setState commit.
  const [orderSortedColumns, setOrderSortedColumns] = useState<Set<string>>(() => new Set());
  const orderSortedColumnsRef = useRef(orderSortedColumns);

  const tasks = tasksData ?? [];

  function columnCompare(statusId: string): (a: Task, b: Task) => number {
    return orderSortedColumnsRef.current.has(statusId) ? compareByOrder : compareTasksByDueDate;
  }

  function markOrderSorted(statusId: string) {
    if (orderSortedColumnsRef.current.has(statusId)) return;
    const next = new Set(orderSortedColumnsRef.current);
    next.add(statusId);
    orderSortedColumnsRef.current = next;
    setOrderSortedColumns(next);
  }

  function unmarkOrderSorted(statusId: string) {
    if (!orderSortedColumnsRef.current.has(statusId)) return;
    const next = new Set(orderSortedColumnsRef.current);
    next.delete(statusId);
    orderSortedColumnsRef.current = next;
    setOrderSortedColumns(next);
  }

  function getColumnTasks(statusId: string): Task[] {
    return tasks
      .filter((t) => viewerStatusId(t) === statusId)
      .sort(columnCompare(statusId));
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

    if (movedColumns && destStatus && dragged) {
      const blockers = unmetTaskStatusRequirements(dragged, destStatus);
      if (blockers.length > 0) {
        toast.error(blockers[0]);
        return;
      }
    }

    const destWasOrderSorted = orderSortedColumnsRef.current.has(newStatus);
    const destCompare = columnCompare(newStatus);
    const sourceCompare = columnCompare(source.droppableId);
    if (!movedColumns) {
      markOrderSorted(newStatus);
    }

    qc.setQueryData<Task[]>(key, (old) =>
      moveTaskOptimistic(
        old ?? [],
        taskId,
        newStatus,
        destination.index,
        destStatus,
        destCompare,
        sourceCompare,
      ),
    );

    try {
      if (movedColumns) {
        const updated = await changeStatusMutation.mutateAsync({ id: taskId, statusId: newStatus });

        // On a RACI stage held by more than one person, marking your own part
        // done does NOT move the task on — say so rather than claiming a move
        // that did not happen.
        const waiting = waitingOnOthers(updated ?? dragged ?? ({} as Task));
        toast.success(
          waiting
            ? `Marked complete — waiting on ${waiting} other assignee${waiting === 1 ? '' : 's'}`
            : `Moved to "${destStatus?.name ?? 'new status'}"`,
        );
      }
      await reorderMutation.mutateAsync({ id: taskId, order: destination.index });
    } catch (error) {
      qc.setQueryData(key, previous); // roll back the optimistic move
      if (!movedColumns && !destWasOrderSorted) {
        unmarkOrderSorted(newStatus);
      }
      toast.error(apiErrorMessage(error, 'Failed to move task'));
    }
  }

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="min-w-[280px] rounded-lg border border-border/60 bg-muted/10 overflow-hidden flex-shrink-0 animate-in fade-in-0 fill-mode-both duration-300 motion-reduce:animate-none"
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
              className="flex flex-col min-w-[280px] max-w-[320px] flex-shrink-0 rounded-lg border border-border/60 bg-muted/10 overflow-hidden animate-in fade-in-0 slide-in-from-bottom-3 fill-mode-both duration-500 ease-out motion-reduce:animate-none"
              style={{ animationDelay: `${columnIndex * 70}ms` }}
            >
              <div
                className="flex items-center justify-between gap-2 border-b border-border/40 px-3 py-2.5"
                style={{ backgroundColor: `${status.color}0c` }}
              >
                <TaskStatusBadge status={status} />
                <span className="flex-shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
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
                    className="flex-1 space-y-2 p-2 min-h-[120px] transition-colors [&_[data-rfd-placeholder-context-id]]:rounded-lg [&_[data-rfd-placeholder-context-id]]:border-2 [&_[data-rfd-placeholder-context-id]]:border-dashed [&_[data-rfd-placeholder-context-id]]:border-primary/25 [&_[data-rfd-placeholder-context-id]]:bg-primary/5"
                    style={{
                      backgroundColor: snapshot.isDraggingOver
                        ? `${status.color}0a`
                        : undefined,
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
                        cardVariant="board"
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
