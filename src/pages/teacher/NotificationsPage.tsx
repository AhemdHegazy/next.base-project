import { useState } from 'react';
import { Bell, CheckCheck, Package } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Notification {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: Date;
}

function timeAgo(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'الآن';
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  return `منذ ${Math.floor(diff / 86400)} يوم`;
}

export default function TeacherNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () =>
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

  const markRead = (id: string) =>
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );

  return (
    <TeacherLayout title="الإشعارات">
      <div dir="rtl" className="max-w-2xl mx-auto space-y-4">
        {/* Header row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold">الإشعارات</h2>
            {unreadCount > 0 && (
              <span className="text-xs font-bold bg-destructive text-destructive-foreground rounded-full px-2 py-0.5">
                {unreadCount}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllRead}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="h-4 w-4" />
              تحديد الكل كمقروء
            </Button>
          )}
        </div>

        {/* Notifications list */}
        <div className="rounded-lg border border-border overflow-hidden bg-card">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4 text-center px-6">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                <Package className="h-8 w-8 text-muted-foreground" />
              </div>
              <div>
                <p className="text-base font-medium text-foreground">لا توجد إشعارات</p>
                <p className="text-sm text-muted-foreground mt-1">ستظهر إشعاراتك الجديدة هنا</p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  onClick={() => markRead(n.id)}
                  className={cn(
                    'flex gap-3 px-5 py-4 text-right hover:bg-muted/50 transition-colors cursor-pointer',
                    !n.read && 'bg-primary/5'
                  )}
                >
                  {!n.read && (
                    <span className="mt-2 w-2 h-2 rounded-full bg-primary shrink-0" />
                  )}
                  <div className={cn('flex-1', n.read && 'pr-5')}>
                    <p className="text-sm font-medium leading-tight">{n.title}</p>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{n.body}</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </TeacherLayout>
  );
}
