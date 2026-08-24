/**
 * Phase 1 — Projects list page
 *
 * - Header with "Add project" CTA
 * - Debounced search + status + kind filters
 * - Sortable column headers
 * - Shared DataTablePagination footer (mandatory per CLAUDE.md)
 * - Loading / empty / error states
 * - Row action menu: view, edit, toggle status, archive (soft-delete)
 *
 * Role scoping is enforced server-side by `ProjectPolicy`. Everyone
 * can read; only admins can mutate. The dropdown action items are
 * still shown to non-admins — the API will return 403 if they try to
 * submit, matching the same pattern as the Employees page.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Download,
  Eye,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { budgetLabel } from '@/utils/projectBudgetLabels';
import { formatDuration } from '@/utils/duration';

import {
  useChangeProjectStatus,
  useDeleteProject,
  useProjectsList,
} from '@/hooks/useProjects';
import { useActiveProjectKindsOptions } from '@/hooks/useProjectKinds';
import { useActiveClientsOptions } from '@/hooks/useClients';
import { useActiveServicesOptions } from '@/hooks/useServices';
import { useProjectStatuses } from '@/hooks/useProjectStatuses';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useManagerCandidates } from '@/hooks/useEmployees';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';
import { exportRowsToCsv } from '@/utils/csv';
import {
  type Project,
  type ProjectListParams,
  type ProjectStatus,
} from '@/types/project';

type SortKey = NonNullable<ProjectListParams['sort']>;

export default function ProjectsListPage() {
  const navigate = useNavigate();
  const { area } = useAreaPath();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusId, setStatusId] = useState<string | 'all'>('all');
  const [projectKindId, setProjectKindId] = useState<string | 'all'>('all');
  const [clientId, setClientId] = useState<string | 'all'>('all');
  const [serviceId, setServiceId] = useState<string | 'all'>('all');
  const [projectManagerIds, setProjectManagerIds] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>('created_at');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // Debounce search → 300 ms
  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const hasActiveFilter = Boolean(
    debouncedSearch ||
      statusId !== 'all' ||
      projectKindId !== 'all' ||
      clientId !== 'all' ||
      serviceId !== 'all' ||
      projectManagerIds.length > 0,
  );

  // Unfiltered list: newest first. Any search/filter: order by project code.
  useEffect(() => {
    if (hasActiveFilter) {
      setSort('code');
      setDirection('asc');
    } else {
      setSort('created_at');
      setDirection('desc');
    }
  }, [hasActiveFilter, debouncedSearch, statusId, projectKindId, clientId, serviceId, projectManagerIds]);

  const params = useMemo<ProjectListParams>(
    () => ({
      search: debouncedSearch || undefined,
      project_status_id: statusId === 'all' ? undefined : statusId,
      project_kind_id: projectKindId === 'all' ? undefined : projectKindId,
      client_id: clientId === 'all' ? undefined : clientId,
      service_id: serviceId === 'all' ? undefined : serviceId,
      project_manager_ids: projectManagerIds.length > 0 ? projectManagerIds : undefined,
      sort,
      direction,
      page,
      per_page: perPage,
    }),
    [
      debouncedSearch,
      statusId,
      projectKindId,
      clientId,
      serviceId,
      projectManagerIds,
      sort,
      direction,
      page,
      perPage,
    ],
  );

  const { data, isLoading, isError, refetch, isFetching } = useProjectsList(params);
  const kindsQuery = useActiveProjectKindsOptions();
  const clientsQuery = useActiveClientsOptions();
  const servicesQuery = useActiveServicesOptions();
  const statusesQuery = useProjectStatuses();
  const managerCandidatesQuery = useManagerCandidates(isAdmin);
  const deleteMutation = useDeleteProject();
  const changeStatusMutation = useChangeProjectStatus();

  const managerOptions: MultiSelectOption[] = useMemo(
    () =>
      (managerCandidatesQuery.data?.data ?? []).map(employee => ({
        value: employee.id,
        label: employee.employee_code
          ? `${employee.display_name} (${employee.employee_code})`
          : employee.display_name,
      })),
    [managerCandidatesQuery.data],
  );

  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);

  const handleSort = (key: SortKey) => {
    if (sort === key) {
      setDirection(direction === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(key);
      setDirection('asc');
    }
    setPage(1);
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.code} archived.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive project.');
      },
    });
  };

  const handleChangeStatus = (project: Project, projectStatusId: string) => {
    if (project.project_status_id === projectStatusId) return;
    changeStatusMutation.mutate(
      { id: project.id, projectStatusId },
      {
        onSuccess: updated => {
          toast.success(`${updated.code} marked as ${updated.project_status?.name ?? 'updated'}.`);
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Failed to update status.');
        },
      },
    );
  };

  const projects = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  // CSV export — current page, respecting active filters. Bump
  // per_page to 100 for a fuller export.
  const handleExport = () => {
    if (projects.length === 0) {
      toast.info('Nothing to export on this page.');
      return;
    }
    exportRowsToCsv('projects', projects, [
      { header: 'Code', value: p => p.code },
      { header: 'Name', value: p => p.name },
      { header: 'Client', value: p => p.client?.name_en ?? '' },
      { header: 'Services', value: p => projectServicesText(p) },
      { header: 'Sector', value: p => p.project_kind?.name ?? '' },
      { header: 'Status', value: p => p.project_status?.name ?? '' },
      { header: 'Created', value: p => p.created_at },
    ]);
    toast.success(`Exported ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}.`);
  };

  return (
    <AdminLayout title="Projects">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? 'Loading…'
              : `${total} ${total === 1 ? 'project' : 'projects'} total`}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
            <Button asChild>
              <Link to={area('/projects/new')}>
                <Plus className="mr-2 h-4 w-4" />
                Add project
              </Link>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative xl:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by code, name, client…"
                value={searchInput}
                onChange={event => setSearchInput(event.target.value)}
                className="pl-9"
                aria-label="Search projects"
              />
            </div>

            <Select
              value={statusId}
              onValueChange={value => {
                setStatusId(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {statusesQuery.data?.map(s => (
                  <SelectItem key={s.id} value={s.id}>
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full border flex-shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={projectKindId}
              onValueChange={value => {
                setProjectKindId(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by project sector">
                <SelectValue placeholder="All sectors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sectors</SelectItem>
                {kindsQuery.data?.data.map(kind => (
                  <SelectItem key={kind.id} value={kind.id}>
                    {kind.name} ({kind.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={clientId}
              onValueChange={value => {
                setClientId(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by client">
                <SelectValue placeholder="All clients" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All clients</SelectItem>
                {clientsQuery.data?.data.map(client => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name_en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={serviceId}
              onValueChange={value => {
                setServiceId(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by service">
                <SelectValue placeholder="All services" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All services</SelectItem>
                {servicesQuery.data?.data.map(service => (
                  <SelectItem key={service.id} value={service.id}>
                    {service.name_en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {isAdmin && (
              <MultiSelect
                options={managerOptions}
                selected={projectManagerIds}
                onChange={values => {
                  setProjectManagerIds(values);
                  setPage(1);
                }}
                placeholder="All project managers"
                searchPlaceholder="Search project managers…"
                emptyText="No project managers."
                disabled={managerCandidatesQuery.isLoading}
                className="w-full"
              />
            )}
          </CardContent>
        </Card>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : projects.length === 0 ? (
              <EmptyState
                filtered={hasActiveFilter}
              />
            ) : (
              <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
                <Table className="hidden text-sm md:table [&_th]:h-9 [&_th]:px-3 [&_th]:py-0 [&_td]:px-3 [&_td]:py-1.5">
                  <TableHeader>
                    <TableRow>
                      <SortableHead
                        label="Code"
                        sortKey="code"
                        current={sort}
                        direction={direction}
                        onSort={handleSort}
                      />
                      <SortableHead
                        label="Name"
                        sortKey="name"
                        current={sort}
                        direction={direction}
                        onSort={handleSort}
                      />
                      <TableHead>Client</TableHead>
                      <TableHead>Services</TableHead>
                      <TableHead>Sector</TableHead>
                      <SortableHead
                        label="Status"
                        sortKey="status"
                        current={sort}
                        direction={direction}
                        onSort={handleSort}
                      />
                      <TableHead className="w-[60px]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projects.map(project => (
                      <TableRow
                        key={project.id}
                        className={cn(
                          'h-10 cursor-pointer',
                          project.is_over_estimate && 'bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60',
                        )}
                        onClick={() => navigate(area(`/projects/${project.id}`))}
                      >
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {project.code}
                        </TableCell>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            {project.image_url ? (
                              <img
                                src={project.image_url}
                                alt={project.name}
                                className="h-8 w-8 flex-shrink-0 rounded object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-muted">
                                <FolderKanban className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                              </div>
                            )}
                            <span className="min-w-0 truncate">{project.name}</span>
                            {project.is_over_estimate && (
                              <TooltipProvider delayDuration={200}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Badge
                                      variant="destructive"
                                      className="flex-shrink-0 gap-1 whitespace-nowrap"
                                    >
                                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                      {budgetLabel('overBy')} {formatDuration(project.over_by ?? 0)}
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {formatDuration(project.actual_hours_all ?? 0)} {budgetLabel('actual')} ·{' '}
                                    {formatDuration(project.estimated_hours ?? 0)} {budgetLabel('estimated')}
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {project.client?.name_en ?? '—'}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {projectServicesText(project)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {project.project_kind?.name ?? '—'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ProjectStatusBadge status={project.project_status} />
                        </TableCell>
                        <TableCell onClick={event => event.stopPropagation()}>
                          <RowActions
                            project={project}
                            statuses={statusesQuery.data ?? []}
                            onChangeStatus={statusId => handleChangeStatus(project, statusId)}
                            onDelete={() => setPendingDelete(project)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {projects.map(project => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => navigate(area(`/projects/${project.id}`))}
                      className={cn(
                        'w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40',
                        project.is_over_estimate && 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-xs text-muted-foreground">
                            {project.code}
                          </div>
                          <div className="mt-1 font-medium">{project.name}</div>
                        </div>
                        <ProjectStatusBadge status={project.project_status} />
                      </div>
                      {project.is_over_estimate && (
                        <Badge variant="destructive" className="mt-2 gap-1">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {budgetLabel('overBy')} {formatDuration(project.over_by ?? 0)}
                        </Badge>
                      )}
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{project.client?.name_en ?? '—'}</span>
                        <span>·</span>
                        <span>{projectServicesText(project)}</span>
                        <span>·</span>
                        <span>{project.project_kind?.name ?? '—'}</span>
                      </div>
                    </button>
                  ))}
                </div>

                <DataTablePagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPerPageChange={setPerPage}
                  itemLabel={{ singular: 'project', plural: 'projects' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={open => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will soft-delete <strong>{pendingDelete?.code}</strong> — existing
              timesheet entries pointing at it stay intact, it just disappears from
              the default project picker. You can restore it from a database tool if
              needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Archiving…' : 'Archive project'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

function projectServicesText(project: Project): string {
  const services = project.services?.length ? project.services : (project.service ? [project.service] : []);
  if (services.length === 0) return '—';
  if (services.length <= 2) return services.map(service => service.name_en).join(', ');

  return `${services.slice(0, 2).map(service => service.name_en).join(', ')} +${services.length - 2} more`;
}

function SortableHead({
  label,
  sortKey,
  current,
  direction,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  direction: 'asc' | 'desc';
  onSort: (key: SortKey) => void;
}) {
  const isActive = current === sortKey;
  const Icon = isActive ? (direction === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <TableHead>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wide transition-colors',
          isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {label}
        <Icon className="h-3 w-3" />
      </button>
    </TableHead>
  );
}

function RowActions({
  project,
  statuses,
  onChangeStatus,
  onDelete,
}: {
  project: Project;
  statuses: ProjectStatus[];
  onChangeStatus: (statusId: string) => void;
  onDelete: () => void;
}) {
  const { area } = useAreaPath();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open project actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to={area(`/projects/${project.id}`)}>
            <Eye className="mr-2 h-4 w-4" />
            View
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={area(`/projects/${project.id}/edit`)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Tag className="mr-2 h-4 w-4" />
            Change status
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {statuses.length === 0 ? (
              <DropdownMenuItem disabled>No statuses</DropdownMenuItem>
            ) : (
              statuses.map(s => (
                <DropdownMenuItem
                  key={s.id}
                  disabled={s.id === project.project_status_id}
                  onClick={() => onChangeStatus(s.id)}
                >
                  <span
                    className="mr-2 h-2.5 w-2.5 rounded-full border flex-shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.name}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-8 w-8 rounded" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load projects. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  const { area } = useAreaPath();

  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <FolderKanban className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">
          {filtered ? 'No projects match your filters' : 'No projects yet'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? 'Try clearing one of the filters above.'
            : 'Create your first project to start logging hours against it.'}
        </p>
      </div>
      {!filtered && (
        <Button asChild>
          <Link to={area('/projects/new')}>
            <Plus className="mr-2 h-4 w-4" />
            Add first project
          </Link>
        </Button>
      )}
    </div>
  );
}
