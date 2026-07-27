import { AlertTriangle, Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { AppNotification } from '@/types/task';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useUnreadNotificationCount } from '@/hooks/useNotifications';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
import { formatDistanceToNow, parseISO } from 'date-fns';

export function NotificationBell() {
  const navigate     = useNavigate();
  const { area }     = useAreaPath();
  const { user }     = useAuth();
  const { data }     = useNotifications(1);
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const markRead     = useMarkNotificationRead();
  const markAllRead  = useMarkAllNotificationsRead();

  const recent = data?.data.slice(0, 5) ?? [];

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
      navigate(area(`/tasks?task=${n.data.task_id}`));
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

  /** Title + subtitle copy for one notification, keyed by its kind. */
  function describe(n: AppNotification): { title: string; subtitle?: string } {
    if (n.data.kind === 'project_hours_exceeded') {
      const over = typeof n.data.over_by === 'number' ? n.data.over_by.toFixed(1) : null;
      return {
        title: `${n.data.project_code ?? n.data.project_name ?? 'Project'} over estimated hours`,
        subtitle: over ? `Over by ${over}h` : n.data.project_name ?? undefined,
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

        <DropdownMenuSeparator />

        {recent.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
            No notifications
          </p>
        ) : (
          recent.map((n) => {
            const { title, subtitle } = describe(n);
            const isBudget = n.data.kind === 'project_hours_exceeded';
            return (
              <DropdownMenuItem
                key={n.id}
                className={`flex-col items-start gap-0.5 cursor-pointer px-3 py-2 ${!n.read_at ? 'bg-primary/5' : ''}`}
                onClick={() => handleClick(n)}
              >
                <div className="flex items-start justify-between w-full gap-2">
                  <span className="text-xs font-medium leading-snug line-clamp-2 flex items-center gap-1">
                    {isBudget && <AlertTriangle className="h-3 w-3 flex-shrink-0 text-destructive" aria-hidden="true" />}
                    {title}
                  </span>
                  {!n.read_at && (
                    <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-0.5" />
                  )}
                </div>
                {subtitle && (
                  <span className="text-xs text-muted-foreground">{subtitle}</span>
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
