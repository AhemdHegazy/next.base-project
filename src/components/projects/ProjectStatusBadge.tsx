/**
 * Renders a project's lifecycle status as a colored badge.
 *
 * Replaces the old hardcoded active/archived badge variants — the
 * status name + color now come from the admin-managed `project_statuses`
 * table (nested on each project as `project_status`).
 */
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ProjectStatusRef } from '@/types/project';

interface ProjectStatusBadgeProps {
  status: ProjectStatusRef | null | undefined;
  className?: string;
}

export function ProjectStatusBadge({ status, className }: ProjectStatusBadgeProps) {
  if (!status) {
    return (
      <Badge variant="outline" className={cn('text-muted-foreground', className)}>
        —
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className={cn('gap-1.5', className)}>
      <span
        className="h-2 w-2 rounded-full flex-shrink-0 border"
        style={{ backgroundColor: status.color }}
        aria-hidden
      />
      {status.name}
    </Badge>
  );
}
