import { useMemo, useState } from 'react';
import { Clock, Plus, Search, Trash2, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';

import { Input } from '@/components/ui/input';
import { DurationPair } from '@/components/ui/duration-pair';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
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
import { formatDuration, roundHours } from '@/utils/duration';

function raciFor(task: Task, employeeId: string | null): TaskRaciRole | null {
  if (!employeeId) return null;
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
  currentEmployeeId: string | null;
  cellHours: string;
  allocations: TaskAllocation[];
  note: string;
  disabled: boolean;
  onChangeAllocations: (next: TaskAllocation[]) => void;
  onChangeNote: (note: string) => void;
  children: React.ReactNode;
}

/**
 * Day-cell editor for a project row: split hours across tasks plus a note.
 * Layout follows a compact "day ledger" — teal-accent header, stacked task
 * cards with duration wells, searchable picker below.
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

  function setTaskHours(taskId: string, decimalHours: number) {
    onChangeAllocations(
      allocations.map((a) =>
        a.task_id === taskId ? { ...a, hours: roundHours(Math.min(24, Math.max(0, decimalHours))) } : a,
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
          className="flex w-[min(100vw-2rem,26rem)] max-h-[min(72vh,38rem)] flex-col overflow-hidden border-border/80 p-0 shadow-lg"
        >
          {/* Header — project context + day total */}
          <div className="relative shrink-0 border-b border-border/80 bg-gradient-to-br from-primary/10 via-background to-background px-4 py-3">
            <div
              aria-hidden
              className="absolute inset-y-0 start-0 w-1 bg-primary"
            />
            <div className="flex items-start justify-between gap-3 ps-1">
              <div className="min-w-0 flex-1 space-y-1">
                <p
                  className="truncate text-sm font-semibold leading-snug text-foreground"
                  title={rowLabel}
                >
                  {rowLabel}
                </p>
                <p className="text-xs text-muted-foreground">
                  {format(parseISO(date), 'EEEE, d MMM yyyy')}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Cell total
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-primary">
                  <Clock className="h-3.5 w-3.5 opacity-70" aria-hidden />
                  {formatDuration(total, { emptyZero: true }) || '0h'}
                </span>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {/* Logged tasks */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Logged tasks
                </h3>
                {allocations.length > 0 && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                    {allocations.length}
                  </span>
                )}
              </div>

              {allocations.length > 0 ? (
                <div className="space-y-2.5">
                  {allocations.map((alloc) => (
                    <article
                      key={alloc.task_id}
                      className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-sm"
                    >
                      <TaskTicket
                        data={ticketFor(alloc)}
                        className="rounded-none border-0 border-b border-border/60 bg-transparent shadow-none hover:border-border/60"
                        onOpenDetail={() => setDetailTaskId(alloc.task_id)}
                      />
                      <div className="flex items-center gap-2 bg-muted/30 px-3 py-2">
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          Duration
                        </span>
                        <DurationPair
                          size="compact"
                          value={alloc.hours}
                          onChange={(h) => setTaskHours(alloc.task_id, h)}
                          aria-label={`Duration for ${alloc.task?.title ?? 'task'}`}
                          className="ms-auto flex-1 max-w-[9.5rem]"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => removeTask(alloc.task_id)}
                          aria-label={`Remove ${alloc.task?.title ?? 'task'}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 px-4 py-5 text-center">
                  <ListChecksIcon />
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    No tasks yet. Search below to split this day&apos;s hours by task.
                  </p>
                </div>
              )}

              {allocations.length > 0 && total === 0 && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                  Enter hours for at least one task — a 0h day is not saved.
                </p>
              )}
            </section>

            {/* Task picker */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Add task
              </h3>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks by title…"
                  className="h-9 border-border/80 bg-background ps-9 pe-9 text-sm shadow-sm"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {isLoading ? (
                <div className="space-y-2 pt-1">
                  <Skeleton className="h-11 w-full rounded-lg" />
                  <Skeleton className="h-11 w-full rounded-lg" />
                </div>
              ) : pickable.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  {search ? 'No matching tasks.' : 'No more tasks to add for this project.'}
                </p>
              ) : (
                <ScrollArea className="h-40 rounded-lg border border-border/60 bg-muted/10">
                  <div className="space-y-1 p-2">
                    {pickable.slice(0, 25).map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => addTask(task)}
                        className={cn(
                          'group/add flex w-full items-center gap-2 rounded-md p-1 text-start',
                          'transition-colors hover:bg-background',
                        )}
                      >
                        <TaskTicket
                          data={taskToTicket(task, currentEmployeeId)}
                          compact
                          className="flex-1 border-transparent bg-transparent shadow-none group-hover/add:border-primary/20 group-hover/add:bg-card"
                        />
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/80',
                            'bg-background text-muted-foreground shadow-sm transition-all',
                            'group-hover/add:border-primary group-hover/add:bg-primary group-hover/add:text-primary-foreground',
                          )}
                        >
                          <Plus className="h-4 w-4" />
                        </span>
                      </button>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </section>
          </div>

          {/* Note */}
          <div className="shrink-0 space-y-2 border-t border-border/80 bg-muted/20 px-4 py-3">
            <label
              htmlFor={`cell-note-${projectId}-${date}`}
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Note
            </label>
            <Textarea
              id={`cell-note-${projectId}-${date}`}
              dir="auto"
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="What did you work on?"
              rows={2}
              maxLength={1000}
              className="resize-none border-border/80 bg-background text-sm shadow-sm"
            />
          </div>
        </PopoverContent>
      </Popover>

      <TaskDetail taskId={detailTaskId} onClose={() => setDetailTaskId(null)} />
    </>
  );
}

function ListChecksIcon() {
  return (
    <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-muted">
      <Clock className="h-4 w-4 text-muted-foreground" aria-hidden />
    </div>
  );
}
