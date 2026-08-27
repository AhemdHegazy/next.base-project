/**
 * Employee profile → Tasks tab (FEAT-002).
 *
 * Lists the tasks this employee is assigned to (any RACI role), paginated via
 * the shared DataTablePagination. Reuses the existing tasks list endpoint with
 * the `assignee_employee_id` filter (already supported by ListTasksRequest /
 * TaskService) — no parallel endpoint. Clicking a row opens the shared
 * TaskDetail sheet. Role scoping is handled server-side by Task::scopeForUser.
 */
import { useState } from 'react';
import { ClipboardList } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { TaskDueDateLine } from '@/components/tasks/TaskDueDateLine';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { TaskDetail } from '@/pages/admin/tasks/TaskDetail';
import { useTasksList } from '@/hooks/useTasks';
import { DEFAULT_TASK_SORT, DEFAULT_TASK_SORT_DIRECTION } from '@/utils/taskDueDateSort';

export function EmployeeTasksTab({ employeeId }: { employeeId: string }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useTasksList({
    assignee_employee_id: employeeId,
    page,
    per_page: perPage,
    sort: DEFAULT_TASK_SORT,
    direction: DEFAULT_TASK_SORT_DIRECTION,
  });

  const tasks = data?.data ?? [];
  const meta = data?.meta;

  return (
    <Card>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-muted-foreground">Couldn't load this employee's tasks.</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="rounded-full bg-muted p-4">
              <ClipboardList className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-sm text-muted-foreground">No tasks assigned to this employee.</p>
          </div>
        ) : (
          <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Due</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map(task => (
                  <TableRow
                    key={task.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedTaskId(task.id)}
                  >
                    <TableCell className="font-medium">{task.title}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {task.project?.name ?? '—'}
                    </TableCell>
                    <TableCell>
                      {task.status ? <TaskStatusBadge status={task.status} size="sm" /> : '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {task.due_date ? (
                        <TaskDueDateLine dueDate={task.due_date} status={task.status} compact />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="border-t px-4 py-3">
              <DataTablePagination
                page={meta?.page ?? page}
                perPage={meta?.per_page ?? perPage}
                total={meta?.total ?? 0}
                totalPages={meta?.last_page ?? 1}
                onPageChange={setPage}
                onPerPageChange={pp => {
                  setPerPage(pp);
                  setPage(1);
                }}
                itemLabel={{ singular: 'task', plural: 'tasks' }}
                disabled={isFetching}
              />
            </div>
          </div>
        )}
      </CardContent>

      <TaskDetail taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />
    </Card>
  );
}
