import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Users } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { type QueueItem, QUEUE_TYPE_LABEL as TYPE_LABEL, fmtQueueDate as fmtDate } from '@/components/teacher/reviewQueue';

/** Refresh the review queue so new submissions appear without a manual reload. */
const POLL_MS = 10_000;

export default function ApprovalQueue() {
  const navigate = useNavigate();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const r = await teacherApi.journey.queue();
      const d = r.data as QueueItem[] | { data: QueueItem[] };
      setItems(Array.isArray(d) ? d : (d as { data: QueueItem[] }).data ?? []);
    } catch {
      if (!opts?.silent) toast.error('فشل تحميل الطابور');
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') void load({ silent: true });
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load]);

  return (
    <TeacherLayout>
      <div className="space-y-5" dir="rtl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/teacher/journey')}>
            <ArrowRight className="h-4 w-4 ml-1" />
            لوحة الرحلة
          </Button>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            سلسلة المهام
            {items.length > 0 && <Badge variant="destructive">{items.length}</Badge>}
          </h1>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && items.length === 0 && (
          <div className="text-center py-20 text-muted-foreground">
            <ClipboardCheck className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>لا توجد تقديمات في انتظار المراجعة</p>
          </div>
        )}

        <div className="space-y-2">
          {items.map(item => {
            const isAttendance = item.kind === 'attendance';
            const onOpen = () => navigate(
              isAttendance
                ? `/teacher/journey/steps/${item.step?.id}/attendance`
                : `/teacher/journey/submissions/${item.id}`
            );

            return (
              <div
                key={item.id}
                className="flex items-center gap-4 rounded-xl border bg-card px-5 py-4 cursor-pointer hover:bg-accent/40 transition-colors"
                onClick={onOpen}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium flex items-center gap-2">
                    {isAttendance ? (item.step?.title_ar ?? '—') : (item.student?.name ?? '—')}
                    {isAttendance && (
                      <Badge variant="secondary" className="gap-1">
                        <Users className="h-3 w-3" />
                        حضور
                      </Badge>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {isAttendance ? (
                      <>بانتظار تسجيل حضور {item.waiting_count ?? 0} طالب</>
                    ) : (
                      <>
                        {item.step?.title_ar ?? '—'}
                        {item.step?.type && (
                          <span className="mr-2 text-xs bg-muted px-1.5 py-0.5 rounded">
                            {TYPE_LABEL[item.step.type] ?? item.step.type}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="text-left shrink-0 space-y-1">
                  {item.step?.grade_upper != null && (
                    <div className="text-xs text-muted-foreground pt-2">
                      حتى {item.step.grade_upper} نقطة
                    </div>
                  )}
                  {!isAttendance && <div className="text-xs text-muted-foreground pt-2">{fmtDate(item.updated_at)}</div>}
                </div>
                <Button size="sm" variant="outline">{isAttendance ? 'تسجيل الحضور' : 'مراجعة'}</Button>
              </div>
            );
          })}
        </div>
      </div>
    </TeacherLayout>
  );
}
