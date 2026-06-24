/**
 * Kanban board view for tasks.
 * Fetches ALL matching tasks (paged through the list endpoint at its
 * 100-per-page cap) so every task lands in a column — columns map 1:1 to
 * task statuses ordered by `status.order` and are grouped client-side.
 */
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { TaskCard } from '@/components/tasks/TaskCard';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { useAllTasksList, useChangeTaskStatus, useReorderTask } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import type { TaskListParams, Task } from '@/types/task';

interface TasksBoardProps {
  filters: TaskListParams;
  onViewDetail: (taskId: string) => void;
}

export function TasksBoard({ filters, onViewDetail }: TasksBoardProps) {
  const { data: tasksData, isLoading } = useAllTasksList(filters);
  const { data: statuses }             = useTaskStatuses();
  const changeStatusMutation           = useChangeTaskStatus();
  const reorderMutation                = useReorderTask();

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

    try {
      if (movedColumns) {
        await changeStatusMutation.mutateAsync({ id: taskId, statusId: newStatus });
        const destStatus = statuses?.find((s) => s.id === newStatus);
        toast.success(`Moved to "${destStatus?.name ?? 'new status'}"`);
      }
      await reorderMutation.mutateAsync({ id: taskId, order: destination.index });
    } catch {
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
                    className="flex-1 space-y-2 px-2 pb-2 pt-1 min-h-[120px] transition-colors"
                    style={{
                      backgroundColor: snapshot.isDraggingOver
                        ? `${status.color}18`
                        : 'transparent',
                    }}
                  >
                    {columnTasks.map((task, index) => (
                      <Draggable
                        key={task.id}
                        draggableId={task.id}
                        index={index}
                        isDragDisabled={!task.can_change_status}
                      >
                        {(dragProvided, dragSnapshot) => (
                          <div
                            ref={dragProvided.innerRef}
                            {...dragProvided.draggableProps}
                            {...dragProvided.dragHandleProps}
                            className={
                              dragSnapshot.isDragging
                                ? 'opacity-90'
                                : 'transition-transform animate-in fade-in-0 fill-mode-both duration-500 motion-reduce:animate-none'
                            }
                            // CRITICAL: always spread the drag library's own
                            // positioning style (`draggableProps.style`). While
                            // dragging it carries the fixed-position transform
                            // that makes the card track the cursor — overriding it
                            // with a bare `style={undefined}` silently wiped that
                            // transform, so cross-column drags appeared to do
                            // nothing. Only the non-dragging entry-stagger delay is
                            // layered on top; it must never replace the drag style.
                            style={{
                              ...dragProvided.draggableProps.style,
                              ...(dragSnapshot.isDragging
                                ? {}
                                : { animationDelay: `${columnIndex * 70 + Math.min(index, 6) * 45}ms` }),
                            }}
                          >
                            <TaskCard task={task} onClick={() => onViewDetail(task.id)} />
                          </div>
                        )}
                      </Draggable>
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
