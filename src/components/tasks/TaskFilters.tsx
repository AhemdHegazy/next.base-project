import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import { Search, X } from 'lucide-react';
import { toLocalDateString } from '@/utils/localDate';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useEmployeeOptions } from '@/hooks/useEmployees';
import { useTaskAssigneeOptions } from '@/hooks/useTasks';
import { useAuth } from '@/contexts/AuthContext';
import { getAllProjects } from '@/services/projectsGateway';
import type { TaskListParams } from '@/types/task';
import type { EmployeeOption } from '@/types/employee';

interface TaskFiltersProps {
  filters: TaskListParams;
  onChange: (partial: Partial<TaskListParams>) => void;
}

const ALL = '__all__';

/** Date <-> 'YYYY-MM-DD' helpers, matching the TaskForm convention. */
function toIsoDate(date: Date | undefined): string | undefined {
  return date ? toLocalDateString(date) : undefined;
}

function assigneeOptionsFromEmployees(people: EmployeeOption[]): MultiSelectOption[] {
  return people.map((e) => ({
    value: e.id,
    label: e.display_name,
    keywords: [e.employee_code, e.full_name_en, e.full_name_ar, e.role]
      .filter(Boolean)
      .join(' '),
  }));
}

/**
 * Role-aware task filter bar, shared by `/admin/tasks` (admin + manager)
 * and `/tasks` (engineer). Every role gets searchable filters for
 * title/description, status, client, project, due-date range, and
 * assignee (managers + engineers). Client narrows the project list.
 *
 * Admins/managers load assignees from `/employees/options` (company-wide
 * managers + engineers). Engineers use `/tasks/assignee-options` scoped
 * to teammates on tasks they can see.
 */
export function TaskFilters({ filters, onChange }: TaskFiltersProps) {
  const { user } = useAuth();
  const isPrivileged = user?.role === 'admin' || user?.role === 'manager';

  const [searchInput, setSearchInput] = useState(filters.search ?? '');
  const { data: statuses } = useTaskStatuses();
  const { data: projects } = useQuery({
    queryKey: ['projects', 'filter-options', 'tasks'],
    queryFn: () => getAllProjects({ sort: 'code', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
  const { data: clients } = useActiveClientsOptions();
  const { data: teamOptions } = useEmployeeOptions(['user', 'manager'], isPrivileged);
  const { data: scopedAssignees } = useTaskAssigneeOptions(!isPrivileged);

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
    () =>
      (clients?.data ?? []).map((c) => ({
        value: c.id,
        label: c.name_en,
        keywords: [c.name_en, c.name_ar].filter(Boolean).join(' '),
      })),
    [clients],
  );

  const projectOptions = useMemo(() => {
    const list = projects ?? [];
    const scoped =
      clientIds.length === 0
        ? list
        : list.filter((p) => p.client && clientIds.includes(p.client.id));
    return scoped.map((p) => ({
      value: p.id,
      label: `${p.code} — ${p.name}`,
      keywords: [p.code, p.name, p.client?.name_en].filter(Boolean).join(' '),
    }));
  }, [projects, clientIds]);

  const assigneeOptions = useMemo(() => {
    const people = isPrivileged ? (teamOptions?.data ?? []) : (scopedAssignees ?? []);
    return assigneeOptionsFromEmployees(people);
  }, [isPrivileged, teamOptions, scopedAssignees]);

  const dueFrom = filters.due_from ? parseISO(filters.due_from) : null;
  const dueTo = filters.due_to ? parseISO(filters.due_to) : null;

  const hasFilters =
    !!filters.search ||
    !!filters.status_id ||
    clientIds.length > 0 ||
    projectIds.length > 0 ||
    assigneeIds.length > 0 ||
    !!filters.due_from ||
    !!filters.due_to ||
    !!filters.overdue;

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
      overdue: undefined,
      page: 1,
    });
  }

  function handleClientsChange(values: string[]) {
    const allowed = new Set(
      (projects ?? [])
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

  function handleAssigneesChange(values: string[]) {
    onChange({ assignee_employee_ids: values.length ? values : undefined, page: 1 });
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {/* Row 1 — text + entity pickers */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search title or description..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-9 pl-8 text-sm"
          />
        </div>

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
                    className="h-2 w-2 flex-shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <MultiSelect
          options={clientOptions}
          selected={clientIds}
          onChange={handleClientsChange}
          placeholder="All clients"
          searchPlaceholder="Search clients..."
          emptyText="No clients found."
          className="w-[170px]"
        />

        <MultiSelect
          options={projectOptions}
          selected={projectIds}
          onChange={handleProjectsChange}
          placeholder="All projects"
          searchPlaceholder="Search projects..."
          emptyText={clientIds.length ? 'No projects for this client.' : 'No projects found.'}
          className="w-[190px]"
        />

        <MultiSelect
          options={assigneeOptions}
          selected={assigneeIds}
          onChange={handleAssigneesChange}
          placeholder="Any team member"
          searchPlaceholder="Search team..."
          emptyText="No team members found."
          className="w-[190px]"
        />
      </div>

      {/* Row 2 — due-date range + urgency + clear */}
      <div className="flex flex-wrap items-center gap-2">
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

        <Select
          value={filters.overdue ?? ALL}
          onValueChange={(v) =>
            onChange({
              overdue: v === ALL ? undefined : (v as 'only' | 'exclude'),
              page: 1,
            })
          }
        >
          <SelectTrigger className="h-9 w-[160px] text-sm">
            <SelectValue placeholder="Due urgency" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All due dates</SelectItem>
            <SelectItem value="only">Overdue only</SelectItem>
            <SelectItem value="exclude">Not overdue</SelectItem>
          </SelectContent>
        </Select>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearAll} className="h-9 px-2">
            <X className="mr-1 h-4 w-4" />
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}
