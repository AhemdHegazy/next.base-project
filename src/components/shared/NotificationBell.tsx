import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Package } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useSound } from '@/contexts/SoundContext';
import { SoundMuteToggle } from '@/components/shared/SoundMuteToggle';
import { studentApi } from '@/services/studentApiService';
import { teacherApi } from '@/services/teacherApiService';
import { managerApi } from '@/services/managerApiService';
import { adminApi } from '@/services/adminApiService';
import { followNotificationLink } from '@/lib/notification-link';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Notification {
  id: string;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  createdAt: Date;
}

interface ApiNotification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  created_at: string | null;
}

function timeAgo(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'الآن';
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  return `منذ ${Math.floor(diff / 86400)} يوم`;
}

/** How often the badge asks the server for a fresh count. Matches the chat poll. */
const POLL_MS = 10_000;

/** Every role has a wired notification backend; pick the matching API client. */
const NOTI_API = {
  student: studentApi.notifications,
  teacher: teacherApi.notifications,
  manager: managerApi.notifications,
  admin: adminApi.notifications,
} as const;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { playNotification } = useSound();

  const api = user?.role ? NOTI_API[user.role as keyof typeof NOTI_API] : undefined;

  const notificationsPath = user?.role === 'student' ? '/notifications' : `/${user?.role ?? 'admin'}/notifications`;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const load = useCallback(async () => {
    if (!api) return;
    try {
      const res = await api.list({ per_page: 10 });
      const payload = res.data as unknown as { data: ApiNotification[] };
      setNotifications((payload?.data ?? []).map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        link: n.link,
        read: n.read,
        createdAt: n.created_at ? new Date(n.created_at) : new Date(),
      })));
    } catch (err) {
      console.error(err);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  // Keep the badge fresh without needing the popover to be opened. Poll the cheap
  // count endpoint and only re-fetch the list when the server disagrees with us.
  const unreadRef = useRef(unreadCount);
  useEffect(() => { unreadRef.current = unreadCount; }, [unreadCount]);

  // The server's own previous count, seeded lazily on the first response so a fresh
  // login never dings and marking things read — which lowers it — stays silent.
  const lastServerCount = useRef<number | null>(null);

  useEffect(() => {
    if (!api) return;

    const tick = async () => {
      if (document.visibilityState !== 'visible') return; // nothing to hear on a hidden tab
      try {
        const res = await api.unreadCount();
        const next = (res.data as unknown as { count: number })?.count ?? 0;
        const previous = lastServerCount.current;
        lastServerCount.current = next;

        // Only a rise is news. `playNotification` gates itself on the mute flag.
        if (previous !== null && next > previous) playNotification();
        if (next !== unreadRef.current) load();
      } catch (err) {
        console.error(err);
      }
    };

    const poll = () => { void tick(); };
    const id = window.setInterval(poll, POLL_MS);

    // Coming back to the tab should update the badge now, not up to 10s later.
    document.addEventListener('visibilitychange', poll);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [api, load, playNotification]);

  const handleOpenChange = (o: boolean) => {
    setOpen(o);
    if (o) load();
  };

  const markAllRead = async () => {
    if (!api) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    try {
      await api.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const handleClick = async (n: Notification) => {
    if (n.link) {
      setOpen(false);
      followNotificationLink(n.link, navigate);
    }
    if (n.read) return;
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    if (!api) return;
    try {
      await api.markRead(n.id);
    } catch (err) {
      console.error(err);
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: false } : x)));
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-full"
          aria-label="الإشعارات"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center px-1 leading-none">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        dir="rtl"
        className="w-[calc(100vw-2rem)] sm:w-[360px] max-w-[360px] p-0 overflow-hidden flex flex-col"
        style={{ maxHeight: '480px' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h3 className="font-semibold text-sm">الإشعارات</h3>
          {/* The mute sits at the outer edge so it holds still as the conditional
              mark-all-read button appears and disappears beside it. */}
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={markAllRead}
                className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                تحديد الكل كمقروء
              </Button>
            )}
            <SoundMuteToggle />
          </div>
        </div>

        {/* Notifications list (scrollable) */}
        <div className="overflow-y-auto flex-1">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-6">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <Package className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">لا توجد إشعارات</p>
                <p className="text-xs text-muted-foreground mt-1">ستظهر إشعاراتك الجديدة هنا</p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    'flex gap-3 px-4 py-3 text-right hover:bg-muted/50 transition-colors cursor-pointer',
                    !n.read && 'bg-primary/5'
                  )}
                  onClick={() => handleClick(n)}
                >
                  {!n.read && (
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />
                  )}
                  <div className={cn('flex-1', n.read && 'pr-5')}>
                    <p className="text-sm font-medium leading-tight">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.body}</p>
                    <p className="text-[10px] text-muted-foreground/60 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Sticky bottom bar */}
        <div className="border-t border-border px-4 py-2.5 shrink-0 bg-muted/30">
          <Button
            variant="ghost"
            size="sm"
            className="w-full h-8 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => { setOpen(false); navigate(notificationsPath); }}
          >
            عرض جميع الإشعارات
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
