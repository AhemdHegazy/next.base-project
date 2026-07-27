import { Paperclip, MessageSquare, Calendar, Users, UserCog } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { TaskStatusBadge } from './TaskStatusBadge';
import { hasIncompleteTaskData, isAssignedToMe, myRaciLabel, projectManagerNames, responsibleNames } from './raci';
import type { Task } from '@/types/task';
import { format, parseISO } from 'date-fns';

interface TaskCardProps {
  task: Task;
  onClick?: () => void;
}

export function TaskCard({ task, onClick }: TaskCardProps) {
  const { user } = useAuth();
  const managers = projectManagerNames(task, 1);
  const responsible = responsibleNames(task, 1);
  const commentCount  = task.comments_count ?? task.comments?.length ?? 0;
  const attachCount   = task.attachments_count ?? task.attachments?.length ?? 0;

  const mine = isAssignedToMe(task, user?.employee_id);
  const myRoles = mine ? myRaciLabel(task, user?.employee_id) : '';

  return (
    <Card
      className={cn(
        'cursor-pointer hover:shadow-md transition-all duration-1500 border hover:border-primary/30 overflow-hidden',
        // RACI needs-action: static accent ring (kept under reduced motion)
        // plus an expanding ping that motion-reduce users never see.
        mine && 'ring-2 ring-accent ring-offset-1 animate-raci-pulse motion-reduce:animate-none',
      )}
      style={task.status ? { borderLeft: `3px solid ${task.status.color}` } : undefined}
      onClick={onClick}
    >
      <CardContent className="p-4 space-y-3">
        {mine && (
          <Badge
            variant="outline"
            className="border-accent text-accent gap-1 text-[10px] font-medium px-1.5 py-0 h-5"
          >
            <UserCog className="h-3 w-3" />
            Assigned to you{myRoles && ` · ${myRoles}`}
          </Badge>
        )}
        {hasIncompleteTaskData(task) && (
          <Badge variant="destructive" className="text-[10px] font-medium px-1.5 py-0 h-5">
            Incomplete task data
          </Badge>
        )}
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium leading-snug line-clamp-2 flex-1">{task.title}</p>
          {task.status && <TaskStatusBadge status={task.status} size="sm" />}
        </div>

        {task.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">{task.description}</p>
        )}

        {(task.project || task.project?.client) && (
          <div className="flex flex-wrap gap-1.5">
            {task.project && (
              <Badge variant="secondary" className="text-xs font-normal px-2 py-0.5 max-w-[140px] truncate">
                {task.project.name}
              </Badge>
            )}
            {task.project?.client && (
              <Badge variant="outline" className="text-xs font-normal px-2 py-0.5 max-w-[140px] truncate">
                {task.project.client.name_en}
              </Badge>
            )}
          </div>
        )}

        {task.due_date && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3" />
            <span>Due {format(parseISO(task.due_date), 'MMM d, yyyy')}</span>
          </div>
        )}

        {managers.shown.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UserCog className="h-3 w-3" />
            <span className="truncate">PM: {managers.label}</span>
          </div>
        )}

        {responsible.shown.length > 0 && (
          <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Users className="mt-0.5 h-3 w-3 flex-shrink-0" />
            <span className="line-clamp-1">
              Responsible: {responsible.label}
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 text-xs text-muted-foreground pt-1 border-t">
          {commentCount > 0 && (
            <span className="flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {commentCount}
            </span>
          )}
          {attachCount > 0 && (
            <span className="flex items-center gap-1">
              <Paperclip className="h-3 w-3" />
              {attachCount}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
