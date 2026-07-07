import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface QueueItem {
  id: number;
  student?: { id: number; name: string };
  step?: { id: number; title_ar: string; type: string; grade_upper?: number; grade_lower?: number; is_primary?: boolean };
  status: string;
  updated_at?: string;
}

const TYPE_LABEL: Record<string, string> = {
  reflection:      'تأمل',
  guided_reading:  'قراءة موجهة',
  skill_plan:      'خطة مهارية',
  community_forum: 'مجتمع التطبيق',
  knowledge_map:   'خريطة المعرفة',
  compass:         'البوصلة المهارية',
  assessment:      'قياس',
};

const fmtDate = (d?: string) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('ar-SA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export default function ApprovalQueue() {
  const navigate = useNavigate();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    teacherApi.journey.queue()
      .then(r => {
        const d = r.data as QueueItem[] | { data: QueueItem[] };
        setItems(Array.isArray(d) ? d : (d as { data: QueueItem[] }).data ?? []);
      })
      .catch(() => toast.error('فشل تحميل الطابور'))
      .finally(() => setLoading(false));
  }, []);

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
            طابور المراجعة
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
          {items.map(item => (
            <div
              key={item.id}
              className="flex items-center gap-4 rounded-xl border bg-card px-5 py-4 cursor-pointer hover:bg-accent/40 transition-colors"
              onClick={() => navigate(`/teacher/journey/submissions/${item.id}`)}
            >
              <div className="flex-1 min-w-0">
                <div className="font-medium">{item.student?.name ?? '—'}</div>
                <div className="text-sm text-muted-foreground">
                  {item.step?.title_ar ?? '—'}
                  {item.step?.type && (
                    <span className="mr-2 text-xs bg-muted px-1.5 py-0.5 rounded">
                      {TYPE_LABEL[item.step.type] ?? item.step.type}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-left shrink-0 space-y-1">
                {item.step?.grade_upper != null && (
                  <div className="text-xs text-muted-foreground">
                    حتى {item.step.grade_upper} نقطة
                  </div>
                )}
                <div className="text-xs text-muted-foreground">{fmtDate(item.updated_at)}</div>
              </div>
              <Button size="sm" variant="outline">مراجعة</Button>
            </div>
          ))}
        </div>
      </div>
    </TeacherLayout>
  );
}
