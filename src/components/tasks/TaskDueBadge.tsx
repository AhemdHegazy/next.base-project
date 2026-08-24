import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { getTaskDueUrgency, type TaskDueUrgency } from '@/utils/taskDueUrgency';
import type { TaskStatus } from '@/types/task';

interface TaskDueBadgeProps {
  dueDate: string | null | undefined;
  status?: TaskStatus | null;
  className?: string;
}

export function TaskDueBadge({ dueDate, status, className }: TaskDueBadgeProps) {
  const urgency = getTaskDueUrgency({ due_date: dueDate ?? null, status });
  if (urgency === 'none') return null;

  return <TaskDueUrgencyBadge urgency={urgency} className={className} />;
}

export function TaskDueUrgencyBadge({
  urgency,
  className,
}: {
  urgency: Exclude<TaskDueUrgency, 'none'>;
  className?: string;
}) {
  if (urgency === 'overdue') {
    return (
      <Badge variant="destructive" className={cn('text-[10px] font-medium px-1.5 py-0 h-5', className)}>
        Overdue
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-medium px-1.5 py-0 h-5',
        className,
      )}
    >
      Today
    </Badge>
  );
}
