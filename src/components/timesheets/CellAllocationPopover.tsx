import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import { useAllProjectTasksList } from '@/hooks/useTasks';
import { TaskDetail } from '@/pages/admin/tasks/TaskDetail';
import { TaskTicket, type TaskTicketData } from './TaskTicket';
import type { Task, TaskRaciRole } from '@/types/task';
import type { TaskAllocation } from '@/types/timesheet';
import { allocationSum, unallocatedHours } from '@/utils/timesheetAllocations';

/** Round to the grid's 0.25h granularity and clamp to [0, 24]. */
const clampHours = (n: number): number => Math.min(24, Math.max(0, Math.round(n * 100) / 100));

function raciFor(task: Task, employeeId: string | null): TaskRaciRole | null {
  if (!employeeId) return null;
  // Strongest role wins if the user holds several on one task.
  const order: TaskRaciRole[] = ['responsible', 'accountable', 'consulted', 'informed'];
  const roles = (task.assignments ?? [])
    .filter((a) => a.employee_id === employeeId)
    .map((a) => a.raci_role);
  return order.find((r) => roles.includes(r)) ?? null;
}

function taskToTicket(task: Task, employeeId: string | null): TaskTicketData {
  return {
    id: task.id,
    title: task.title,
    projectCode: task.project?.code ?? null,
    statusName: task.status?.name ?? null,
    statusColor: task.status?.color ?? null,
    raciRole: raciFor(task, employeeId),
    dueDate: task.due_date ?? null,
  };
}

function summaryToTicket(alloc: TaskAllocation): TaskTicketData {
  return {
    id: alloc.task_id,
    title: alloc.task?.title ?? 'Task',
    projectCode: alloc.task?.project_code ?? null,
    statusName: alloc.task?.status_name ?? null,
    statusColor: alloc.task?.status_color ?? null,
    raciRole: null,
    dueDate: null,
  };
}

interface CellAllocationPopoverProps {
  projectId: string;
  date: string;
  rowLabel: string;
  /** The acting engineer's employee id — drives the RACI badge. */
  currentEmployeeId: string | null;
  /**
   * The cell's current hours as typed in the grid. A freshly-picked task
   * inherits whatever of it no other task has claimed, so opening this
   * panel on an 8h cell and adding one task keeps the cell at 8h.
   */
  cellHours: string;
  allocations: TaskAllocation[];
  note: string;
  disabled: boolean;
  onChangeAllocations: (next: TaskAllocation[]) => void;
  onChangeNote: (note: string) => void;
  children: React.ReactNode;
}

/**
 * Day-cell editor for a project row: split the cell's hours across one or
 * more project tasks (searchable picker → kanban-style tickets with a
 * per-task hours field) plus the free-text note. The cell total is the
 * sum of the allocations — the grid input is read-only once any exist.
 */
export function CellAllocationPopover({
  projectId,
  date,
  rowLabel,
  currentEmployeeId,
  cellHours,
  allocations,
  note,
  disabled,
  onChangeAllocations,
  onChangeNote,
  children,
}: CellAllocationPopoverProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // Project tasks for the picker — scoped server-side to what the user
  // may see. Fetched only while the popover is open.
  const { data: tasksData, isLoading } = useAllProjectTasksList(
    open ? projectId : '',
    { search: search.trim() || undefined },
  );
  const projectTasks = useMemo(() => tasksData ?? [], [tasksData]);
  const taskById = useMemo(
    () => new Map(projectTasks.map((t) => [t.id, t])),
    [projectTasks],
  );

  const allocatedIds = useMemo(() => new Set(allocations.map((a) => a.task_id)), [allocations]);
  const total = useMemo(() => allocationSum(allocations), [allocations]);

  const pickable = projectTasks.filter((t) => !allocatedIds.has(t.id));

  function addTask(task: Task) {
    onChangeAllocations([
      ...allocations,
      {
        task_id: task.id,
        // Inherit the cell's still-unclaimed hours rather than starting
        // at 0 — otherwise adding a task to an 8h cell would drop the
        // cell (whose total is the allocation sum) straight to zero.
        hours: unallocatedHours(cellHours, allocations),
        notes: null,
        task: {
          id: task.id,
          title: task.title,
          project_code: task.project?.code ?? null,
          status_name: task.status?.name ?? null,
          status_color: task.status?.color ?? null,
        },
      },
    ]);
    setSearch('');
  }

  function setHours(taskId: string, raw: string) {
    if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
    onChangeAllocations(
      allocations.map((a) =>
        a.task_id === taskId ? { ...a, hours: raw === '' ? 0 : clampHours(parseFloat(raw)) } : a,
      ),
    );
  }

  function removeTask(taskId: string) {
    onChangeAllocations(allocations.filter((a) => a.task_id !== taskId));
  }

  const ticketFor = (alloc: TaskAllocation): TaskTicketData => {
    const full = taskById.get(alloc.task_id);
    return full ? taskToTicket(full, currentEmployeeId) : summaryToTicket(alloc);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          {children}
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="start"
          className="w-[20rem] max-w-[calc(100vw-2rem)] p-0"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">{rowLabel}</p>
              <p className="text-[11px] text-muted-foreground">
                {format(parseISO(date), 'EEE d MMM yyyy')}
              </p>
            </div>
            <span className="shrink-0 rounded-md bg-primary/10 px-2 py-1 font-mono text-sm font-semibold text-primary tabular-nums">
              {total.toFixed(2).replace(/\.00$/, '')}h
            </span>
          </div>

          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-3 p-3">
              {/* Current allocations */}
              {allocations.length > 0 ? (
                <div className="space-y-2">
                  {allocations.map((alloc) => (
                    <div key={alloc.task_id} className="flex items-stretch gap-2">
                      <TaskTicket
                        data={ticketFor(alloc)}
                        className="flex-1"
                        onOpenDetail={() => setDetailTaskId(alloc.task_id)}
                      />
                      <div className="flex flex-col items-center justify-center gap-1">
                        <Input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Hours for ${alloc.task?.title ?? 'task'}`}
                          value={alloc.hours ? String(alloc.hours) : ''}
                          placeholder="0"
                          onChange={(e) => setHours(alloc.task_id, e.target.value)}
                          className="h-8 w-14 px-1 text-center font-mono text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => removeTask(alloc.task_id)}
                          className="text-muted-foreground transition-colors hover:text-destructive"
                          aria-label={`Remove ${alloc.task?.title ?? 'task'}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
                  No tasks yet. Search below to split this day's hours by task.
                </p>
              )}

              {/* A cell that totals 0h is not persisted — the backend only
                  stores entries with hours — so say so rather than letting
                  the picked tasks quietly vanish on the next page load. */}
              {allocations.length > 0 && total === 0 && (
                <p className="rounded-md border border-dashed border-amber-500/50 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-500">
                  Enter hours for at least one task — a 0h day isn't saved.
                </p>
              )}

              {/* Task picker */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tasks by title…"
                    className="h-8 ps-8 text-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : pickable.length === 0 ? (
                  <p className="px-1 py-2 text-center text-xs text-muted-foreground">
                    {search ? 'No matching tasks.' : 'No more tasks to add for this project.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {pickable.slice(0, 25).map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => addTask(task)}
                        className="group/add flex w-full items-center gap-2 text-start"
                      >
                        <TaskTicket data={taskToTicket(task, currentEmployeeId)} compact className="flex-1" />
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors group-hover/add:border-primary group-hover/add:text-primary">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              {/* Free-text note for the whole cell (per timesheet entry). */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Note
                </label>
                <Textarea
                  dir="auto"
                  value={note}
                  onChange={(e) => onChangeNote(e.target.value)}
                  placeholder="What did you work on?"
                  rows={2}
                  maxLength={1000}
                  className="text-sm"
                />
              </div>
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>

      {/* Inline task detail — reuses the same Sheet as the task board. */}
      <TaskDetail taskId={detailTaskId} onClose={() => setDetailTaskId(null)} />
    </>
  );
}
