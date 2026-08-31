/**
 * Accountant projects list (FEAT-009).
 *
 * Read-only list of the projects assigned to the logged-in accountant. The
 * backend already force-narrows GET /projects to the `project_accountant`
 * pivot for the caller (`ProjectController::index`), so this calls
 * useProjectsList with no extra scope param. No create/edit/delete
 * actions — accountants have no project-mutation rights (ProjectPolicy).
 * Rows link to the finance-only detail page.
 *
 * Pagination is mandatory (CLAUDE.md) — uses the shared DataTablePagination.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban, Search } from 'lucide-react';

import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { cn } from '@/lib/utils';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';
import { useProjectsList } from '@/hooks/useProjects';
import { useProjectStatuses } from '@/hooks/useProjectStatuses';
import type { ProjectListParams } from '@/types/project';

export default function AccountantProjectsList() {
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusId, setStatusId] = useState<string | 'all'>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo<ProjectListParams>(
    () => ({
      search: debouncedSearch || undefined,
      project_status_id: statusId === 'all' ? undefined : statusId,
      sort: 'created_at',
      direction: 'desc',
      page,
      per_page: perPage,
    }),
    [debouncedSearch, statusId, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useProjectsList(params);
  const statusesQuery = useProjectStatuses();

  const projects = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;
  const filtered = Boolean(debouncedSearch || statusId !== 'all');

  return (
    <AccountantLayout title="My projects">
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          {isLoading ? 'Loading…' : `${total} ${total === 1 ? 'project' : 'projects'} total`}
        </p>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by code, name, client…"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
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
          </CardContent>
        </Card>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-muted-foreground">
                  Couldn't load projects. The server may be unreachable.
                </p>
                <Button variant="outline" onClick={() => refetch()}>
                  Try again
                </Button>
              </div>
            ) : projects.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-12 text-center">
                <div className="rounded-full bg-muted p-4">
                  <FolderKanban className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-medium text-foreground">
                    {filtered ? 'No projects match your filters' : 'No projects assigned'}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {filtered
                      ? 'Try clearing the search or status filter.'
                      : 'Projects assigned to you will appear here.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <Table className="hidden text-sm md:table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projects.map(project => (
                      <TableRow
                        key={project.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/accountant/projects/${project.id}`)}
                      >
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {project.code}
                        </TableCell>
                        <TableCell className="font-medium">{project.name}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {project.client?.name_en ?? '—'}
                        </TableCell>
                        <TableCell>
                          <ProjectStatusBadge status={project.project_status} />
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
                      onClick={() => navigate(`/accountant/projects/${project.id}`)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-xs text-muted-foreground">{project.code}</div>
                          <div className="mt-1 font-medium">{project.name}</div>
                        </div>
                        <ProjectStatusBadge status={project.project_status} />
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {project.client?.name_en ?? '—'}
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
    </AccountantLayout>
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
        </div>
      ))}
    </div>
  );
}
