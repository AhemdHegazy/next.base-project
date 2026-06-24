import { useEffect, useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import { Search, X, UserCheck } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MultiSelect } from '@/components/ui/multi-select';
import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useProjectsList } from '@/hooks/useProjects';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useEmployeesList } from '@/hooks/useEmployees';
import { useAuth } from '@/contexts/AuthContext';
import type { TaskListParams } from '@/types/task';

interface TaskFiltersProps {
  filters: TaskListParams;
  onChange: (partial: Partial<TaskListParams>) => void;
}

const ALL = '__all__';

/** Date <-> 'YYYY-MM-DD' helpers, matching the TaskForm convention. */
function toIsoDate(date: Date | undefined): string | undefined {
  return date ? date.toISOString().slice(0, 10) : undefined;
}

/**
 * Role-aware task filter bar, shared by `/admin/tasks` (admin + manager)
 * and `/tasks` (engineer). Every role gets Search (title or description),
 * Status, Client, Project and the Due-date range — Client comes before
 * Project and narrows the Project options to that client's projects.
 * Clients, Projects and Engineers are all multi-select.
 *
 * Admins and managers additionally get a multi-select Engineer filter
 * (`assignee_employee_ids`); managers — who have a linked employee
 * record — also get an "Assigned to me" shortcut. Admins do NOT (they
 * rarely have an employee record and own no tasks). Visibility is driven
 * off the role so the two surfaces never drift.
 *
 * i18n: this codebase has no i18n runtime wired up (no react-i18next /
 * ar.json / en.json — see AuthContext + the tasks module). We follow that
 * established convention here with hardcoded English copy rather than
 * introducing a one-off translation layer.
 */
export function TaskFilters({ filters, onChange }: TaskFiltersProps) {
  const { user } = useAuth();
  const isPrivileged = user?.role === 'admin' || user?.role === 'manager';
  const isManager = user?.role === 'manager';
  const myEmployeeId = user?.employee_id ?? null;

  const [searchInput, setSearchInput] = useState(filters.search ?? '');
  const { data: statuses } = useTaskStatuses();
  const { data: projects } = useProjectsList({ per_page: 100 });
  const { data: clients } = useActiveClientsOptions();
  // Global engineer roster for the assignee filter — independent of the
  // project selection so the control is never disabled. Privileged-only.
  const { data: employees } = useEmployeesList(
    isPrivileged
      ? { status: 'active', per_page: 100, sort: 'full_name_en', direction: 'asc' }
      : {},
  );

  // Memoised so their array identity is stable across renders (they feed
  // the option useMemos below and `onChange` deps).
  const clientIds = useMemo(() => filters.client_ids ?? [], [filters.client_ids]);
  const projectIds = useMemo(() => filters.project_ids ?? [], [filters.project_ids]);
  const assigneeIds = useMemo(
    () => filters.assignee_employee_ids ?? [],
    [filters.assignee_employee_ids],
  );

  // Debounce free-text search so we don't refetch on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      onChange({ search: searchInput.trim() || undefined, page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const clientOptions = useMemo(
    () => (clients?.data ?? []).map((c) => ({ value: c.id, label: c.name_en })),
    [clients],
  );

  // Project options are scoped to the selected client(s): when one or more
  // clients are picked, only their projects show; otherwise all projects.
  const projectOptions = useMemo(() => {
    const list = projects?.data ?? [];
    const scoped =
      clientIds.length === 0
        ? list
        : list.filter((p) => p.client && clientIds.includes(p.client.id));
    return scoped.map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` }));
  }, [projects, clientIds]);

  const engineerOptions = useMemo(
    () => (employees?.data ?? []).map((e) => ({ value: e.id, label: e.display_name })),
    [employees],
  );

  const dueFrom = filters.due_from ? parseISO(filters.due_from) : null;
  const dueTo = filters.due_to ? parseISO(filters.due_to) : null;

  const assignedToMe = !!myEmployeeId && assigneeIds.includes(myEmployeeId);

  const hasFilters =
    !!filters.search ||
    !!filters.status_id ||
    clientIds.length > 0 ||
    projectIds.length > 0 ||
    assigneeIds.length > 0 ||
    !!filters.due_from ||
    !!filters.due_to;

  function clearAll() {
    setSearchInput('');
    onChange({
      search: undefined,
      status_id: undefined,
      client_ids: undefined,
      project_ids: undefined,
      assignee_employee_ids: undefined,
      due_from: undefined,
      due_to: undefined,
      page: 1,
    });
  }

  function handleClientsChange(values: string[]) {
    // Drop any selected projects that no longer belong to a selected client.
    const allowed = new Set(
      (projects?.data ?? [])
        .filter((p) => values.length === 0 || (p.client && values.includes(p.client.id)))
        .map((p) => p.id),
    );
    const keptProjects = projectIds.filter((id) => allowed.has(id));
    onChange({
      client_ids: values.length ? values : undefined,
      project_ids: keptProjects.length ? keptProjects : undefined,
      page: 1,
    });
  }

  function handleProjectsChange(values: string[]) {
    onChange({ project_ids: values.length ? values : undefined, page: 1 });
  }

  function handleEngineersChange(values: string[]) {
    onChange({ assignee_employee_ids: values.length ? values : undefined, page: 1 });
  }

  function toggleAssignedToMe() {
    if (!myEmployeeId) return;
    const next = assignedToMe
      ? assigneeIds.filter((id) => id !== myEmployeeId)
      : [...assigneeIds, myEmployeeId];
    onChange({ assignee_employee_ids: next.length ? next : undefined, page: 1 });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Search — title or description (all roles) */}
      <div className="relative min-w-[180px] flex-1 sm:flex-none">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          placeholder="Search title or description..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="pl-8 h-9 text-sm"
        />
      </div>

      {/* Status (all roles) */}
      <Select
        value={filters.status_id ?? ALL}
        onValueChange={(v) => onChange({ status_id: v === ALL ? undefined : v, page: 1 })}
      >
        <SelectTrigger className="h-9 w-[150px] text-sm">
          <SelectValue placeholder="All statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All statuses</SelectItem>
          {statuses?.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              <span className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                {s.name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Client (all roles) — comes before Project and scopes its options. */}
      <MultiSelect
        options={clientOptions}
        selected={clientIds}
        onChange={handleClientsChange}
        placeholder="All clients"
        searchPlaceholder="Search clients..."
        emptyText="No clients found."
        className="w-[170px]"
      />

      {/* Project (all roles — already role-scoped server-side) */}
      <MultiSelect
        options={projectOptions}
        selected={projectIds}
        onChange={handleProjectsChange}
        placeholder="All projects"
        searchPlaceholder="Search projects..."
        emptyText={clientIds.length ? 'No projects for this client.' : 'No projects found.'}
        className="w-[190px]"
      />

      {/* Due-date range (all roles) — inclusive, on the engineer due date. */}
      <DatePickerInput
        value={dueFrom}
        onChange={(date) => onChange({ due_from: toIsoDate(date), page: 1 })}
        placeholder="Due from"
        maxDate={dueTo ?? undefined}
        className="h-9 w-[150px] text-sm"
      />
      <DatePickerInput
        value={dueTo}
        onChange={(date) => onChange({ due_to: toIsoDate(date), page: 1 })}
        placeholder="Due to"
        minDate={dueFrom ?? undefined}
        className="h-9 w-[150px] text-sm"
      />

      {/* Assignee filters — admin/manager only. "Assigned to me" is a
          manager shortcut; admins get the multi-engineer select only. */}
      {isManager && (
        <Button
          type="button"
          variant={assignedToMe ? 'secondary' : 'outline'}
          size="sm"
          className="h-9"
          disabled={!myEmployeeId}
          title={
            myEmployeeId
              ? 'Show only tasks assigned to me'
              : 'Your account has no linked employee record'
          }
          onClick={toggleAssignedToMe}
          aria-pressed={assignedToMe}
        >
          <UserCheck className="h-4 w-4 mr-1.5" />
          Assigned to me
        </Button>
      )}

      {isPrivileged && (
        <MultiSelect
          options={engineerOptions}
          selected={assigneeIds}
          onChange={handleEngineersChange}
          placeholder="Any engineer"
          searchPlaceholder="Search engineers..."
          emptyText="No engineers found."
          className="w-[180px]"
        />
      )}

      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={clearAll} className="h-9 px-2">
          <X className="h-4 w-4 mr-1" />
          Clear
        </Button>
      )}
    </div>
  );
}
