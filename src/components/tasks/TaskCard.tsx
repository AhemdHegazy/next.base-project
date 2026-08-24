import { Paperclip, MessageSquare, Users, UserCog } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { TaskStatusBadge } from './TaskStatusBadge';
import { TaskDueDateLine } from './TaskDueDateLine';
import { stageChipLabel, viewerStatus } from './viewerStatus';
import { hasIncompleteTaskData, isAssignedToMe, myRaciLabel, projectManagerNames, responsibleNames } from './raci';
import type { Task } from '@/types/task';
interface TaskCardProps {
  task: Task;
  onClick?: () => void;
  /** In kanban columns the header already encodes status — skip the card stripe. */
  variant?: 'default' | 'board';
}

export function TaskCard({ task, onClick, variant = 'default' }: TaskCardProps) {
  const { user } = useAuth();
  const managers = projectManagerNames(task, 1);
  const responsible = responsibleNames(task, 1);
  const commentCount  = task.comments_count ?? task.comments?.length ?? 0;
  const attachCount   = task.attachments_count ?? task.attachments?.length ?? 0;

  const mine = isAssignedToMe(task, user?.employee_id);
  const myRoles = mine ? myRaciLabel(task, user?.employee_id) : '';
  const boardMode = variant === 'board';
  const statusColor = task.status?.color;

  return (
    <Card
      className={cn(
        'cursor-pointer overflow-hidden border-border/60 bg-card shadow-sm',
        'transition-shadow duration-200 hover:border-border hover:shadow-md',
        mine && 'bg-accent/[0.035]',
        !boardMode && statusColor && !mine && 'border-l-[3px]',
        !boardMode && mine && 'border-l-[3px] border-l-accent',
      )}
      style={
        !boardMode && statusColor && !mine
          ? { borderLeftColor: statusColor }
          : undefined
      }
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
        {/* Where the RACI chain currently stands for THIS viewer: whether it
            is their move, still upstream, or already signed off by them. */}
        {stageChipLabel(task) && (
          <Badge
            variant="outline"
            className={
              'ml-1 text-[10px] font-medium px-1.5 py-0 h-5 ' +
              (task.my_stage_state === 'active'
                ? 'border-primary text-primary'
                : 'border-muted-foreground/40 text-muted-foreground')
            }
          >
            {stageChipLabel(task)}
            {task.my_stage_state === 'pending' && task.current_raci_role
              ? ` · after ${task.current_raci_role}`
              : ''}
          </Badge>
        )}
        {hasIncompleteTaskData(task) && (
          <Badge variant="destructive" className="text-[10px] font-medium px-1.5 py-0 h-5">
            Incomplete task data
          </Badge>
        )}
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium leading-snug line-clamp-2 flex-1">{task.title}</p>
          {viewerStatus(task) && <TaskStatusBadge status={viewerStatus(task)!} size="sm" />}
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
          <TaskDueDateLine dueDate={task.due_date} status={task.status} />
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
