import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CalendarClock, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { TaskDueUrgencyBadge } from '@/components/tasks/TaskDueBadge';
import { useOverdueTasksCount, useOverdueTasksList, useTaskAssigneeOptions } from '@/hooks/useTasks';
import { useEmployeeOptions } from '@/hooks/useEmployees';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useFeature } from '@/hooks/useFeatureFlags';
import { useAuth } from '@/contexts/AuthContext';
import { getAllProjects } from '@/services/projectsGateway';
import { getTaskDueUrgency, partitionTasksByDueUrgency } from '@/utils/taskDueUrgency';
import { toLocalDateString } from '@/utils/localDate';
import type { Task } from '@/types/task';
import type { EmployeeOption } from '@/types/employee';

function toIsoDate(date: Date | undefined): string | undefined {
  return date ? toLocalDateString(date) : undefined;
}

function assigneeOptionsFromEmployees(people: EmployeeOption[]): MultiSelectOption[] {
  return people.map((e) => ({
    value: e.id,
    label: e.display_name,
    keywords: [e.employee_code, e.full_name_en, e.full_name_ar, e.role].filter(Boolean).join(' '),
  }));
}

type DueReminderFilters = {
  project_ids?: string[];
  assignee_employee_ids?: string[];
  due_from?: string;
  due_to?: string;
};

/**
 * Header bell opening a side sheet of overdue and due-today tasks.
 * Filterable by project, team member (manager + engineer), and due-date
 * range. Available on every role shell that mounts the tasks module.
 */
export function OverdueTasksBell() {
  const navigate = useNavigate();
  const { tasksPath } = useAreaPath();
  const { user } = useAuth();
  const tasksEnabled = useFeature('tasks');
  const isPrivileged = user?.role === 'admin' || user?.role === 'manager';

  const [open, setOpen] = useState(false);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [dueFrom, setDueFrom] = useState<string | undefined>();
  const [dueTo, setDueTo] = useState<string | undefined>();

  const filters = useMemo<DueReminderFilters>(
    () => ({
      project_ids: projectIds.length ? projectIds : undefined,
      assignee_employee_ids: assigneeIds.length ? assigneeIds : undefined,
      due_from: dueFrom,
      due_to: dueTo,
    }),
    [projectIds, assigneeIds, dueFrom, dueTo],
  );

  const { data: countData } = useOverdueTasksCount(tasksEnabled);
  const { data: tasks, isLoading, isFetching } = useOverdueTasksList(filters, tasksEnabled && open);

  const { data: projects } = useQuery({
    queryKey: ['projects', 'filter-options', 'due-reminders'],
    queryFn: () => getAllProjects({ sort: 'code', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
    enabled: open && tasksEnabled,
  });

  const { data: teamOptions } = useEmployeeOptions(['user', 'manager'], isPrivileged && open);
  const { data: scopedAssignees } = useTaskAssigneeOptions(!isPrivileged && open);

  const badgeCount = countData?.meta.total ?? 0;
  const taskList = tasks ?? [];
  const filteredCount = taskList.length;
  const { overdue, today } = partitionTasksByDueUrgency(taskList);

  const projectOptions = useMemo(
    () =>
      (projects ?? []).map((p) => ({
        value: p.id,
        label: `${p.code} — ${p.name}`,
        keywords: [p.code, p.name, p.client?.name_en].filter(Boolean).join(' '),
      })),
    [projects],
  );

  const assigneeOptions = useMemo(() => {
    const people = isPrivileged ? (teamOptions?.data ?? []) : (scopedAssignees ?? []);
    return assigneeOptionsFromEmployees(people);
  }, [isPrivileged, teamOptions, scopedAssignees]);

  const hasFilters =
    projectIds.length > 0 ||
    assigneeIds.length > 0 ||
    !!dueFrom ||
    !!dueTo;

  if (!tasksEnabled) return null;

  function openTask(taskId: string) {
    setOpen(false);
    const params = new URLSearchParams({ task: taskId });
    navigate(`${tasksPath}?${params.toString()}`);
  }

  function clearFilters() {
    setProjectIds([]);
    setAssigneeIds([]);
    setDueFrom(undefined);
    setDueTo(undefined);
  }

  const dueFromDate = dueFrom ? parseISO(dueFrom) : null;
  const dueToDate = dueTo ? parseISO(dueTo) : null;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative h-9 w-9"
        aria-label={badgeCount > 0 ? `${badgeCount} due reminders` : 'No due reminders'}
        onClick={() => setOpen(true)}
      >
        <CalendarClock className="h-5 w-5" />
        {badgeCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          <SheetHeader className="shrink-0 space-y-0 border-b border-border/80 px-5 py-4 pe-14 text-start">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <SheetTitle>Due reminders</SheetTitle>
                <SheetDescription>
                  Past-due and due-today tasks that are not completed
                </SheetDescription>
              </div>
              {!isLoading && (
                <span
                  className="mt-0.5 shrink-0 rounded-md border border-border/80 bg-muted/60 px-2.5 py-1 text-xs font-medium tabular-nums text-foreground"
                  aria-live="polite"
                >
                  {isFetching ? '…' : `${filteredCount} task${filteredCount === 1 ? '' : 's'}`}
                </span>
              )}
            </div>
          </SheetHeader>

          <div className="shrink-0 space-y-3 border-b border-border/80 bg-muted/20 px-5 py-3">
            <MultiSelect
              options={projectOptions}
              selected={projectIds}
              onChange={setProjectIds}
              placeholder="All projects"
              searchPlaceholder="Search projects…"
              emptyText="No projects found."
              className="w-full"
            />
            <MultiSelect
              options={assigneeOptions}
              selected={assigneeIds}
              onChange={setAssigneeIds}
              placeholder="Any team member"
              searchPlaceholder="Search team…"
              emptyText="No team members found."
              className="w-full"
            />
            <div className="grid grid-cols-2 gap-2">
              <DatePickerInput
                value={dueFromDate}
                onChange={(date) => setDueFrom(toIsoDate(date))}
                placeholder="Due from"
                maxDate={dueToDate ?? undefined}
                className="h-9 w-full text-sm"
              />
              <DatePickerInput
                value={dueToDate}
                onChange={(date) => setDueTo(toIsoDate(date))}
                placeholder="Due to"
                minDate={dueFromDate ?? undefined}
                className="h-9 w-full text-sm"
              />
            </div>
            {hasFilters && (
              <Button variant="ghost" size="sm" className="h-8 px-2" onClick={clearFilters}>
                <X className="mr-1 h-3.5 w-3.5" />
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            {isLoading ? (
              <div className="space-y-2 px-5 py-4">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : filteredCount === 0 ? (
              <div className="flex flex-1 items-center justify-center px-5 py-8 text-center text-sm text-muted-foreground">
                {hasFilters ? 'No tasks match these filters.' : 'No overdue tasks'}
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3 pb-6">
                <div className="space-y-4">
                  <ReminderSection title="Past due" tasks={overdue} onSelect={openTask} />
                  <ReminderSection title="Due today" tasks={today} onSelect={openTask} />
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ReminderSection({
  title,
  tasks,
  onSelect,
}: {
  title: string;
  tasks: Task[];
  onSelect: (taskId: string) => void;
}) {
  if (tasks.length === 0) return null;

  return (
    <section className="space-y-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <ul className="space-y-1.5">
        {tasks.map((task) => {
          const urgency = getTaskDueUrgency(task);
          const projectLabel = task.project
            ? `${task.project.code} · ${task.project.name}`
            : null;

          return (
            <li key={task.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(task.id)}
                className="box-border flex w-full max-w-full flex-col gap-1.5 rounded-lg border border-border/80 bg-card p-3 text-start transition-colors hover:border-primary/30 hover:bg-muted/30"
              >
                <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
                    {task.title}
                  </span>
                  {urgency !== 'none' && (
                    <TaskDueUrgencyBadge
                      urgency={urgency}
                      className="justify-self-end whitespace-nowrap"
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {projectLabel && (
                    <span className="max-w-full truncate" title={projectLabel}>
                      {projectLabel}
                    </span>
                  )}
                  {task.due_date && (
                    <span className="shrink-0">
                      Due {format(parseISO(task.due_date), 'MMM d, yyyy')}
                    </span>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
