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
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useAllTasksList } from '@/hooks/useTasks';
import type { TaskListParams, Task } from '@/types/task';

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

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map(w => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function TasksByEmployee({ filters, onViewDetail }: TasksByEmployeeProps) {
  const { data, isLoading, isError, refetch } = useAllTasksList(filters);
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
      columns: Array.from(byEmployee.values()).sort((a, b) => a.name.localeCompare(b.name)),
      unassigned: noAssignee,
    };
  }, [tasks]);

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
    <div className="flex gap-3 overflow-x-auto pb-4 min-h-[400px] scrollbar-thin">
      {columns.map(col => (
        <EmployeeColumnView key={col.id} column={col} onViewDetail={onViewDetail} />
      ))}
      {unassigned.length > 0 && (
        <EmployeeColumnView
          key="__unassigned__"
          column={{ id: '__unassigned__', name: 'Unassigned', tasks: unassigned }}
          onViewDetail={onViewDetail}
          muted
        />
      )}
    </div>
  );
}

function EmployeeColumnView({
  column,
  onViewDetail,
  muted,
}: {
  column: EmployeeColumn;
  onViewDetail: (taskId: string) => void;
  muted?: boolean;
}) {
  return (
    <div className="flex w-[290px] flex-shrink-0 flex-col rounded-xl border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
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

      <div className="flex-1 space-y-2 p-2">
        {column.tasks.map(task => (
          <TaskCard key={`${column.id}-${task.id}`} task={task} onClick={() => onViewDetail(task.id)} />
        ))}
      </div>
    </div>
  );
}
