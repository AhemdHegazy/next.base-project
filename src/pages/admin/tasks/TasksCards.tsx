import { Skeleton } from '@/components/ui/skeleton';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useTasksList } from '@/hooks/useTasks';
import {
  DEFAULT_TASK_SORT,
  DEFAULT_TASK_SORT_DIRECTION,
} from '@/utils/taskDueDateSort';
import type { TaskListParams } from '@/types/task';

interface TasksCardsProps {
  filters: TaskListParams;
  page: number;
  perPage: number;
  sort?: string;
  direction?: 'asc' | 'desc';
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
  onViewDetail: (taskId: string) => void;
}

export function TasksCards({
  filters,
  page,
  perPage,
  sort = DEFAULT_TASK_SORT,
  direction = DEFAULT_TASK_SORT_DIRECTION,
  onPageChange,
  onPerPageChange,
  onViewDetail,
}: TasksCardsProps) {
  const params = { ...filters, page, per_page: perPage, sort, direction };
  const { data, isLoading, isFetching } = useTasksList(params);

  return (
    <div className="space-y-4">
      {isLoading ? (
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-36 rounded-lg animate-in fade-in-0 fill-mode-both duration-300 motion-reduce:animate-none"
              style={{ animationDelay: `${i * 50}ms` }}
            />
          ))}
        </div>
      ) : !data?.data.length ? (
        <p className="text-center text-sm text-muted-foreground py-16 animate-in fade-in-0 duration-300 motion-reduce:animate-none">
          No tasks found.
        </p>
      ) : (
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {data.data.map((task, i) => (
            <div
              key={task.id}
              className="animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both duration-500 ease-out motion-reduce:animate-none"
              style={{ animationDelay: `${Math.min(i, 9) * 45}ms` }}
            >
              <TaskCard task={task} onClick={() => onViewDetail(task.id)} />
            </div>
          ))}
        </div>
      )}

      <DataTablePagination
        page={page}
        perPage={perPage}
        total={data?.meta.total ?? 0}
        totalPages={data?.meta.last_page ?? 1}
        onPageChange={onPageChange}
        onPerPageChange={onPerPageChange}
        itemLabel={{ singular: 'task', plural: 'tasks' }}
        disabled={isLoading || isFetching}
      />
    </div>
  );
}
