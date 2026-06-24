import { useState } from 'react';
import { AlertCircle, Clock3, User } from 'lucide-react';
import { format, parseISO } from 'date-fns';

import { Skeleton } from '@/components/ui/skeleton';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { cn } from '@/lib/utils';
import { useTaskTimeAllocations } from '@/hooks/useTasks';

interface TaskLoggedHoursProps {
  taskId: string;
  /** Pre-computed total from the task resource — shown immediately. */
  totalHours?: number;
}

const STATUS_TINT: Record<string, string> = {
  draft: 'text-muted-foreground',
  submitted: 'text-amber-600',
  approved: 'text-emerald-600',
  rejected: 'text-destructive',
};

/**
 * "Logged hours" panel for Task Detail — the per-task rollup total plus a
 * paginated breakdown of every timesheet day-cell slice (date, employee,
 * hours, timesheet state). Admins/managers see who logged the time;
 * engineers see their own.
 */
export function TaskLoggedHours({ taskId, totalHours }: TaskLoggedHoursProps) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const { data, isLoading, isError, isFetching, refetch } = useTaskTimeAllocations(taskId, {
    page,
    per_page: perPage,
  });

  const rows = data?.data ?? [];
  const meta = data?.meta;
  const total = totalHours ?? rows.reduce((s, r) => s + r.hours, 0);

  return (
    <div className="space-y-4">
      {/* Total banner */}
      <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Clock3 className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Total logged</p>
          <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
            {(total ?? 0).toFixed(2).replace(/\.00$/, '')}
            <span className="ms-1 text-xs font-normal text-muted-foreground">hours</span>
          </p>
        </div>
      </div>

      {/* Breakdown */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-md" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-muted-foreground">Couldn't load the hours breakdown.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-sm font-medium text-primary underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-8 text-center">
          <p className="text-sm text-muted-foreground">No time has been logged against this task yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {row.work_date ? format(parseISO(row.work_date), 'EEE, MMM d, yyyy') : '—'}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User className="h-3 w-3" />
                    <span className="truncate">{row.employee?.display_name ?? 'Unknown'}</span>
                    {row.timesheet_status && (
                      <span
                        className={cn(
                          'ms-1 capitalize',
                          STATUS_TINT[row.timesheet_status] ?? 'text-muted-foreground',
                        )}
                      >
                        · {row.timesheet_status}
                      </span>
                    )}
                  </p>
                  {row.notes && (
                    <p dir="auto" className="mt-0.5 truncate text-xs text-muted-foreground/80">
                      {row.notes}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-foreground">
                  {row.hours.toFixed(2).replace(/\.00$/, '')}h
                </span>
              </li>
            ))}
          </ul>

          {meta && (
            <DataTablePagination
              page={meta.page}
              perPage={meta.per_page}
              total={meta.total}
              totalPages={meta.last_page}
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              disabled={isFetching}
              itemLabel={{ singular: 'entry', plural: 'entries' }}
            />
          )}
        </div>
      )}
    </div>
  );
}
