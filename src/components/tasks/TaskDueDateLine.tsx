import { Calendar } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { TaskDueBadge } from './TaskDueBadge';
import { getTaskDueUrgency } from '@/utils/taskDueUrgency';
import type { TaskStatus } from '@/types/task';

interface TaskDueDateLineProps {
  dueDate: string | null | undefined;
  status?: TaskStatus | null;
  compact?: boolean;
  className?: string;
}

/** Due date row with optional Overdue / Today badge — shared across task views. */
export function TaskDueDateLine({ dueDate, status, compact, className }: TaskDueDateLineProps) {
  if (!dueDate) return null;

  const urgency = getTaskDueUrgency({ due_date: dueDate, status });
  const dateLabel = format(parseISO(dueDate), compact ? 'MMM d' : 'MMM d, yyyy');

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5 text-xs', className)}>
      <Calendar className="h-3 w-3 shrink-0 text-muted-foreground" />
      <span
        className={cn(
          urgency === 'overdue' && 'font-medium text-destructive',
          urgency === 'today' && 'font-medium text-amber-700 dark:text-amber-400',
          urgency === 'none' && 'text-muted-foreground',
        )}
      >
        Due {dateLabel}
      </span>
      <TaskDueBadge dueDate={dueDate} status={status} />
    </div>
  );
}
