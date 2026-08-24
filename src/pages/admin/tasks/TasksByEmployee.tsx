/**
 * "By Employee" tasks view (FEAT-006).
 *
 * One column per employee, each listing the tasks that employee is assigned
 * to (any RACI role), so an admin/manager can scan workload across the team
 * at a glance. A task with multiple assignees appears in each of their
 * columns; tasks with no assignee collapse into a trailing "Unassigned"
 * column. Employees with zero matching tasks are hidden (the column set is
 * derived from the filtered task set, not the full roster), keeping the view
 * scannable when filters are narrow.
 *
 * Drag-to-reassign: dragging a card from one employee's column to another
 * transfers ALL of the source employee's RACI roles on that task to the
 * target employee (the card represents that person's whole involvement). It
 * applies optimistically, then persists via `PUT /tasks/{id}` — there's no
 * single-assignment endpoint, so `TaskService::syncAssignments` replaces the
 * full set; we send the existing assignments with the source employee swapped
 * for the target. The "Unassigned" column is neither a drag source nor a drop
 * target. The backend enforces the editAssignments policy + that the target is
 * a project member (422), surfaced on the failure toast.
 *
 * Filters (search / status / client / project / due-date range / engineer
 * multi-select) come from the shared page-level <TaskFilters>; manager role
 * scoping is already enforced server-side by Task::scopeForUser, so a manager
 * only sees employees/tasks on projects they manage.
 *
 * Pagination: like the Board view, this fetches the full filtered task set
 * via useAllTasksList (which pages through the list endpoint at its 100/page
 * cap) and groups client-side — a per-column or single paginator can't model
 * "every employee's whole workload at once". This is the documented
 * exception to the DataTablePagination rule for a grouped/aggregated board.
 */
import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { DragDropContext, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TaskCard } from '@/components/tasks/TaskCard';
import { DraggableTaskCard } from '@/components/tasks/DraggableTaskCard';
import { useAllTasksList, useUpdateTask } from '@/hooks/useTasks';
import { sortTasksByDueDate } from '@/utils/taskDueDateSort';
import { cn } from '@/lib/utils';
import type { TaskListParams, Task, TaskRaciRole } from '@/types/task';

interface TasksByEmployeeProps {
  filters: TaskListParams;
  onViewDetail: (taskId: string) => void;
}

interface EmployeeColumn {
  id: string;
  name: string;
  code?: string;
  tasks: Task[];
}

const UNASSIGNED_ID = '__unassigned__';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map(w => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Build the full `{ employee_id, raci_role }[]` payload for a reassignment:
 * every existing assignment, with `fromEmpId` replaced by `toEmpId`, deduped
 * by employee+role so transferring a role the target already holds just
 * merges. Sent to `PUT /tasks/{id}`, which replaces the whole assignment set.
 */
function buildReassignedAssignments(
  task: Task,
  fromEmpId: string,
  toEmpId: string,
): { employee_id: string; raci_role: TaskRaciRole }[] {
  const seen = new Set<string>();
  const out: { employee_id: string; raci_role: TaskRaciRole }[] = [];
  for (const a of task.assignments ?? []) {
    const empId = a.employee?.id ?? a.employee_id;
    const target = empId === fromEmpId ? toEmpId : empId;
    const dedupeKey = `${target}:${a.raci_role}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ employee_id: target, raci_role: a.raci_role });
  }
  return out;
}

/**
 * Optimistically rewrite the moved task's assignments (swap `fromEmpId` for
 * the target employee, dedupe) so the by-employee `useMemo` re-buckets the
 * card into the target's column the instant it's dropped — before the update
 * round-trips. The target's display fields come from its existing column.
 */
function reassignTaskOptimistic(
  list: Task[],
  taskId: string,
  fromEmpId: string,
  toEmployee: { id: string; display_name: string; employee_code: string },
): Task[] {
  return list.map((t) => {
    if (t.id !== taskId) return t;
    const seen = new Set<string>();
    const assignments = (t.assignments ?? [])
      .map((a) => {
        const empId = a.employee?.id ?? a.employee_id;
        if (empId !== fromEmpId) return a;
        return {
          ...a,
          employee_id: toEmployee.id,
          employee: {
            id: toEmployee.id,
            display_name: toEmployee.display_name,
            employee_code: toEmployee.employee_code,
            avatar_url: null,
          },
        };
      })
      .filter((a) => {
        const empId = a.employee?.id ?? a.employee_id;
        const dedupeKey = `${empId}:${a.raci_role}`;
        if (seen.has(dedupeKey)) return false;
        seen.add(dedupeKey);
        return true;
      });
    return { ...t, assignments };
  });
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * Turn a reassignment failure into a readable toast. The backend's
 * project-membership error lists raw employee UUIDs ("…not assigned to this
 * project: <uuid>, <uuid>") — swap those for the display names we already have
 * on the cards so the message is human.
 */
function reassignErrorMessage(err: unknown, nameById: Map<string, string>): string {
  const raw = apiErrorMessage(err, 'Failed to reassign task');
  return raw.replace(UUID_RE, (id) => nameById.get(id.toLowerCase()) ?? 'an employee');
}

export function TasksByEmployee({ filters, onViewDetail }: TasksByEmployeeProps) {
  const { data, isLoading, isError, refetch } = useAllTasksList(filters);
  const qc = useQueryClient();
  const updateTaskMutation = useUpdateTask();
  const tasks = useMemo(() => data ?? [], [data]);

  const { columns, unassigned } = useMemo(() => {
    const byEmployee = new Map<string, EmployeeColumn>();
    const noAssignee: Task[] = [];

    for (const task of tasks) {
      const assignments = task.assignments ?? [];
      if (assignments.length === 0) {
        noAssignee.push(task);
        continue;
      }
      // A person may hold more than one RACI role on a task — count them once.
      const seen = new Set<string>();
      for (const a of assignments) {
        const empId = a.employee?.id ?? a.employee_id;
        if (!empId || seen.has(empId)) continue;
        seen.add(empId);

        const existing = byEmployee.get(empId);
        if (existing) {
          existing.tasks.push(task);
        } else {
          byEmployee.set(empId, {
            id: empId,
            name: a.employee?.display_name ?? 'Unknown',
            code: a.employee?.employee_code,
            tasks: [task],
          });
        }
      }
    }

    return {
      columns: Array.from(byEmployee.values())
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((col) => ({ ...col, tasks: sortTasksByDueDate(col.tasks) })),
      unassigned: sortTasksByDueDate(noAssignee),
    };
  }, [tasks]);

  function onDragEnd(result: DropResult) {
    const { source, destination, draggableId } = result;
    if (!destination) return;

    const fromEmpId = source.droppableId;
    const toEmpId = destination.droppableId;
    if (fromEmpId === toEmpId) return; // intra-column order isn't persisted
    if (fromEmpId === UNASSIGNED_ID || toEmpId === UNASSIGNED_ID) return; // employees only

    const taskId = draggableId.split('::')[1];
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    if (!task.can_edit_assignments) {
      toast.error("You can't change this task's assignments");
      return;
    }

    const toCol = columns.find((c) => c.id === toEmpId);

    // Employee-id → display name, for turning the backend's UUID-laden
    // validation error into a readable toast. Covers every current assignee
    // plus the drop target.
    const nameById = new Map<string, string>();
    for (const a of task.assignments ?? []) {
      const id = a.employee?.id ?? a.employee_id;
      const name = a.employee?.display_name;
      if (id && name) nameById.set(id.toLowerCase(), name);
    }
    if (toCol) nameById.set(toEmpId.toLowerCase(), toCol.name);

    // Optimistically move the card into the target column, then persist.
    const key = ['tasks', 'all', filters] as const;
    const previous = qc.getQueryData<Task[]>(key);
    qc.setQueryData<Task[]>(key, (old) =>
      reassignTaskOptimistic(old ?? [], taskId, fromEmpId, {
        id: toEmpId,
        display_name: toCol?.name ?? 'Employee',
        employee_code: toCol?.code ?? '',
      }),
    );

    updateTaskMutation.mutate(
      { id: taskId, payload: { assignments: buildReassignedAssignments(task, fromEmpId, toEmpId) } },
      {
        onSuccess: () => toast.success(`Reassigned to ${toCol?.name ?? 'employee'}`),
        onError: (err) => {
          qc.setQueryData(key, previous); // roll back the optimistic move
          toast.error(reassignErrorMessage(err, nameById));
        },
      },
    );
  }

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="min-w-[280px] flex-shrink-0 space-y-2">
            <Skeleton className="h-9 w-full rounded-lg" />
            {Array.from({ length: 3 }).map((_, j) => (
              <Skeleton key={j} className="h-28 rounded-lg" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <p className="text-sm text-muted-foreground">Couldn't load tasks.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Try again
        </button>
      </div>
    );
  }

  if (columns.length === 0 && unassigned.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Users className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-sm text-muted-foreground">No tasks match the current filters.</p>
      </div>
    );
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex gap-3 overflow-x-auto pb-4 min-h-[400px] scrollbar-thin">
        {columns.map(col => (
          <EmployeeColumnView key={col.id} column={col} onViewDetail={onViewDetail} droppable />
        ))}
        {unassigned.length > 0 && (
          <EmployeeColumnView
            key={UNASSIGNED_ID}
            column={{ id: UNASSIGNED_ID, name: 'Unassigned', tasks: unassigned }}
            onViewDetail={onViewDetail}
            muted
          />
        )}
      </div>
    </DragDropContext>
  );
}

function EmployeeColumnView({
  column,
  onViewDetail,
  muted,
  droppable,
}: {
  column: EmployeeColumn;
  onViewDetail: (taskId: string) => void;
  muted?: boolean;
  /** When true, the card list is a drop target and its cards are draggable. */
  droppable?: boolean;
}) {
  return (
    <div className="flex w-[290px] flex-shrink-0 flex-col rounded-lg border border-border/60 bg-muted/10 overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border/40 bg-card px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {!muted && (
            <Avatar className="h-7 w-7 flex-shrink-0">
              <AvatarFallback className="bg-primary/10 text-[10px] font-medium text-primary">
                {initials(column.name)}
              </AvatarFallback>
            </Avatar>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{column.name}</div>
            {column.code && (
              <div className="truncate font-mono text-[10px] text-muted-foreground">
                {column.code}
              </div>
            )}
          </div>
        </div>
        <span className="flex-shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {column.tasks.length}
        </span>
      </div>

      {droppable ? (
        <Droppable droppableId={column.id}>
          {(provided, snapshot) => (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              // The drop-zone reserve slot (`provided.placeholder`) is styled
              // into a dashed "ghost" so the landing spot reads like Trello's.
              className={cn(
                'flex-1 space-y-2 p-2 min-h-[80px] transition-colors',
                '[&_[data-rfd-placeholder-context-id]]:rounded-lg [&_[data-rfd-placeholder-context-id]]:border-2 [&_[data-rfd-placeholder-context-id]]:border-dashed [&_[data-rfd-placeholder-context-id]]:border-primary/30 [&_[data-rfd-placeholder-context-id]]:bg-primary/5',
                snapshot.isDraggingOver && 'bg-primary/5',
              )}
            >
              {column.tasks.map((task, index) => (
                <DraggableTaskCard
                  key={`${column.id}-${task.id}`}
                  task={task}
                  draggableId={`${column.id}::${task.id}`}
                  index={index}
                  isDragDisabled={!task.can_edit_assignments}
                  onClick={() => onViewDetail(task.id)}
                />
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      ) : (
        <div className="flex-1 space-y-2 p-2">
          {column.tasks.map(task => (
            <TaskCard key={`${column.id}-${task.id}`} task={task} onClick={() => onViewDetail(task.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
