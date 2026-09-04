import {
  AlertTriangle,
  ArrowRightLeft,
  AtSign,
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  UserPlus,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { AppNotification, TaskRaciRole } from '@/types/task';
import { RACI_ROLE_LABELS } from '@/types/task';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationFeed,
  useUnreadNotificationCount,
} from '@/hooks/useNotifications';
import { useNotificationSound, useNotificationSoundPref } from '@/hooks/useNotificationSound';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { formatDuration } from '@/utils/duration';
import { segmentShortLabel } from '@/utils/timesheetSegment';

/** Human label for a RACI role, tolerant of an unknown value from the API. */
function roleLabel(role?: TaskRaciRole): string {
  return role ? RACI_ROLE_LABELS[role] ?? role : '';
}

/**
 * "Aug 3 – Aug 9" for a timesheet week. Falls back gracefully: the dates are
 * plain YYYY-MM-DD strings from the API and either end may be missing.
 */
/**
 * A notification names a timesheet *segment* — a week clipped to a calendar
 * month — so it must state the real range, not just the start.
 */
function weekLabel(start?: string, end?: string): string | undefined {
  if (!start) return undefined;
  try {
    return end ? segmentShortLabel(start, end) : format(parseISO(start), 'd MMM');
  } catch {
    return end ? `${start} – ${end}` : start;
  }
}

export function NotificationBell() {
  const navigate     = useNavigate();
  const { area, myTimesheetsBase } = useAreaPath();
  const { user }     = useAuth();
  const { data }     = useNotificationFeed();
  const unreadCount  = useUnreadNotificationCount();
  const markRead     = useMarkNotificationRead();
  const markAllRead  = useMarkAllNotificationsRead();
  const { muted, setMuted } = useNotificationSoundPref();

  const recent = data?.data.slice(0, 5) ?? [];
  const newestUnread = data?.data.find((n) => !n.read_at);

  // Chime on arrival, plus a toast so a muted user (or one whose browser is
  // still blocking audio) gets the same cue visually.
  useNotificationSound(newestUnread?.id, unreadCount, muted, () => {
    if (newestUnread) toast(describe(newestUnread).title);
  });

  async function handleMarkAll() {
    try {
      await markAllRead.mutateAsync();
    } catch {
      toast.error('Failed to mark all as read');
    }
  }

  async function handleClick(n: AppNotification) {
    try {
      await markRead.mutateAsync(n.id);
    } catch {
      // ignore mark-read errors
    }
    // Route by notification kind: hours-budget breaches go to the project
    // detail; leave notifications go to the request detail (role-aware
    // path — engineers use the plain /leave area); everything else is a
    // task notification.
    if (n.data.kind === 'project_hours_exceeded' && n.data.project_id) {
      navigate(area(`/projects/${n.data.project_id}`));
    } else if (n.data.kind?.startsWith('leave_request') && n.data.leave_request_id) {
      navigate(leavePath(`/leave/requests/${n.data.leave_request_id}`));
    } else if (n.data.kind === 'leave_balance_adjusted') {
      navigate('/leave');
    } else if (n.data.task_id) {
      // Comment and mention notifications open the task straight on its
      // Comments tab, scrolled to the comment in question.
      const isComment = n.data.kind === 'task_commented' || n.data.kind === 'task_mentioned';
      const suffix = isComment && n.data.comment_id
        ? `/tasks?task=${n.data.task_id}&tab=comments&comment=${n.data.comment_id}`
        : `/tasks?task=${n.data.task_id}`;

      navigate(tasksPath(suffix));
    } else if (n.data.timesheet_id) {
      // A submission goes to a reviewer, so open it in their review queue's
      // editor; a decision goes to the sheet's owner, so open it in theirs.
      // Both `:id/edit` routes exist for every role that can receive the
      // matching notification.
      navigate(
        n.data.kind === 'timesheet_submitted'
          ? area(`/timesheets/${n.data.timesheet_id}/edit`)
          : `${myTimesheetsBase}/${n.data.timesheet_id}/edit`,
      );
    }
  }

  /**
   * Leave detail lives at /leave/requests/:id for engineers and under
   * the /admin | /manager area for management roles (`area()` always
   * prefixes, so pick by role, not by the built path).
   */
  function leavePath(suffix: string): string {
    return user?.role === 'admin' || user?.role === 'manager' ? area(suffix) : suffix;
  }

  /**
   * Same problem as leavePath, and it mattered more here: `useAreaPath`
   * returns '/admin' for any non-manager INCLUDING engineers, so routing task
   * notifications through `area()` sent an engineer to /admin/tasks — a route
   * their role cannot open. Engineers are the main audience for task
   * notifications, so this has to pick by role too.
   */
  function tasksPath(suffix: string): string {
    return user?.role === 'admin' || user?.role === 'manager' ? area(suffix) : suffix;
  }

  /** Leading icon for a notification, or null when it needs none. */
  function iconFor(n: AppNotification) {
    switch (n.data.kind) {
      case 'project_hours_exceeded':
        return <AlertTriangle className="h-3 w-3 flex-shrink-0 text-destructive" aria-hidden="true" />;
      case 'task_assigned':
        return <UserPlus className="h-3 w-3 flex-shrink-0 text-primary" aria-hidden="true" />;
      case 'task_handed_off':
        return <ArrowRightLeft className="h-3 w-3 flex-shrink-0 text-primary" aria-hidden="true" />;
      case 'task_chain_completed':
        return <CheckCircle2 className="h-3 w-3 flex-shrink-0 text-emerald-600" aria-hidden="true" />;
      case 'task_commented':
        return <MessageSquare className="h-3 w-3 flex-shrink-0 text-muted-foreground" aria-hidden="true" />;
      case 'task_mentioned':
        return <AtSign className="h-3 w-3 flex-shrink-0 text-primary" aria-hidden="true" />;
      case 'timesheet_submitted':
        return <ClipboardCheck className="h-3 w-3 flex-shrink-0 text-primary" aria-hidden="true" />;
      case 'timesheet_approved':
        return <CheckCircle2 className="h-3 w-3 flex-shrink-0 text-emerald-600" aria-hidden="true" />;
      case 'timesheet_rejected':
        return <XCircle className="h-3 w-3 flex-shrink-0 text-destructive" aria-hidden="true" />;
      default:
        return null;
    }
  }

  /** Title + subtitle copy for one notification, keyed by its kind. */
  function describe(n: AppNotification): { title: string; subtitle?: string } {
    if (n.data.kind === 'project_hours_exceeded') {
      const over = typeof n.data.over_by === 'number' ? formatDuration(n.data.over_by) : null;
      return {
        title: `${n.data.project_code ?? n.data.project_name ?? 'Project'} over estimated hours`,
        subtitle: over ? `Over by ${over}` : n.data.project_name ?? undefined,
      };
    }
    if (n.data.kind?.startsWith('leave_')) {
      const range =
        n.data.start_date && n.data.end_date
          ? `${n.data.start_date} → ${n.data.end_date}`
          : undefined;
      const who = n.data.employee_name ?? 'Employee';
      const type = n.data.leave_type ?? 'leave';
      switch (n.data.kind) {
        case 'leave_request_submitted':
          return { title: `${who} requested ${type}`, subtitle: range };
        case 'leave_request_resubmitted':
          return { title: `${who} resubmitted a ${type} request`, subtitle: range };
        case 'leave_request_approved':
          return { title: `Your ${type} request was approved`, subtitle: range };
        case 'leave_request_rejected':
          return { title: `Your ${type} request was rejected`, subtitle: n.data.rejection_reason ?? range };
        case 'leave_request_modification_requested':
          return { title: `Changes requested on your ${type} request`, subtitle: n.data.modification_message ?? range };
        case 'leave_request_cancelled':
          return { title: `Leave request ${n.data.request_number ?? ''} cancelled`.trim(), subtitle: range };
        case 'leave_request_cancellation_requested':
          return { title: `${who} asked to cancel approved leave`, subtitle: range };
        case 'leave_request_cancellation_rejected':
          return { title: 'Your leave cancellation was declined', subtitle: range };
        case 'leave_balance_adjusted':
          return {
            title: `Your ${type} balance was adjusted`,
            subtitle: n.data.reason ?? (typeof n.data.available_days === 'number' ? `${n.data.available_days} day(s) available` : undefined),
          };
        default:
          return { title: 'Leave update', subtitle: range };
      }
    }

    if (n.data.kind?.startsWith('timesheet_')) {
      const week = weekLabel(n.data.week_start_date, n.data.week_end_date);
      const hours = typeof n.data.total_hours === 'number' ? formatDuration(n.data.total_hours) : null;

      switch (n.data.kind) {
        case 'timesheet_submitted':
          return {
            title: `${n.data.employee_name ?? 'An employee'} submitted a timesheet`,
            subtitle: [week, hours].filter(Boolean).join(' · ') || undefined,
          };
        case 'timesheet_approved':
          return {
            title: `Your timesheet was approved`,
            subtitle: [week, n.data.approver_name ? `by ${n.data.approver_name}` : null]
              .filter(Boolean).join(' · ') || undefined,
          };
        case 'timesheet_rejected':
          return {
            title: 'Your timesheet was sent back',
            // The reason is the whole point — being told "rejected" without
            // being told why gives the engineer nothing to act on.
            subtitle: n.data.rejection_reason ?? week,
          };
      }
    }

    const task = n.data.task_title ?? 'a task';

    switch (n.data.kind) {
      case 'task_assigned':
        return {
          title: `New task: ${task}`,
          subtitle: [roleLabel(n.data.raci_role), n.data.project_name].filter(Boolean).join(' · ') || undefined,
        };
      case 'task_handed_off': {
        const from = n.data.from_raci_role ? ` (after ${roleLabel(n.data.from_raci_role)})` : '';
        return {
          title: `Your turn: ${task}`,
          subtitle: `Now with ${roleLabel(n.data.raci_role)}${from}`,
        };
      }
      case 'task_chain_completed':
        return {
          title: `Task completed: ${task}`,
          subtitle: n.data.completed_by ? `Finished by ${n.data.completed_by}` : n.data.project_name ?? undefined,
        };
      case 'task_commented':
        return {
          title: `${n.data.author_name ?? 'Someone'} commented on ${task}`,
          subtitle: n.data.comment_excerpt ?? n.data.project_name ?? undefined,
        };
      case 'task_mentioned':
        return {
          title: `${n.data.author_name ?? 'Someone'} mentioned you on ${task}`,
          subtitle: n.data.comment_excerpt ?? n.data.project_name ?? undefined,
        };
    }

    // Notification rows written before `kind` existed carry no discriminator.
    // Keep this fallback so the history in the table still renders.
    return {
      title: n.data.task_title ?? 'Notification',
      subtitle: n.data.project_name ?? undefined,
    };
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-[320px]">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0 text-sm font-semibold">
            Notifications
          </DropdownMenuLabel>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              onClick={(e) => {
                // Keep the dropdown open — muting is a setting, not a navigation.
                e.preventDefault();
                setMuted(!muted);
              }}
              title={muted ? 'Unmute notification sound' : 'Mute notification sound'}
              aria-label={muted ? 'Unmute notification sound' : 'Mute notification sound'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={handleMarkAll}
                disabled={markAllRead.isPending}
              >
                <CheckCheck className="h-3.5 w-3.5 mr-1" />
                Mark all read
              </Button>
            )}
          </div>
        </div>

        <DropdownMenuSeparator />

        {recent.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
            No notifications
          </p>
        ) : (
          recent.map((n) => {
            const { title, subtitle } = describe(n);
            const icon = iconFor(n);
            return (
              <DropdownMenuItem
                key={n.id}
                className={`flex-col items-start gap-0.5 cursor-pointer px-3 py-2 ${!n.read_at ? 'bg-primary/5' : ''}`}
                onClick={() => handleClick(n)}
              >
                <div className="flex items-start justify-between w-full gap-2">
                  <span className="text-xs font-medium leading-snug line-clamp-2 flex items-center gap-1">
                    {icon}
                    {title}
                  </span>
                  {!n.read_at && (
                    <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-0.5" />
                  )}
                </div>
                {subtitle && (
                  <span className="text-xs text-muted-foreground line-clamp-2">{subtitle}</span>
                )}
                <span className="text-xs text-muted-foreground mt-0.5">
                  {formatDistanceToNow(parseISO(n.created_at), { addSuffix: true })}
                </span>
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
