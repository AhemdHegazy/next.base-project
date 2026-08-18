import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { teacherApi } from '@/services/teacherApiService';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartCard, DonutChart, CategoryBars } from '@/components/reports/charts';
import { SummaryTiles } from '@/components/reports/ReportCharts';
import { REPORT_COLORS, unwrap, type ReportAnalytics } from '@/components/reports/types';
import { type QueueItem, QUEUE_TYPE_LABEL, queueItemHref } from '@/components/teacher/reviewQueue';
import { TeacherInviteCard } from '@/components/teacher/TeacherInviteCard';

/** Top-5 review queue with a count badge and a "view more" link. */
function ReviewQueueWidget() {
  const navigate = useNavigate();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    teacherApi.journey.queue()
      .then((r) => {
        const d = r.data as QueueItem[] | { data: QueueItem[] };
        setItems(Array.isArray(d) ? d : (d as { data: QueueItem[] }).data ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const top = items.slice(0, 5);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            سلسلة المهام
            {items.length > 0 && <Badge variant="destructive">{items.length}</Badge>}
          </CardTitle>
          {items.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => navigate('/teacher/journey/queue')}>
              عرض المزيد
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
        ) : top.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">لا توجد تقديمات في انتظار المراجعة</div>
        ) : (
          top.map((item) => {
            const attendance = item.kind === 'attendance';
            return (
              <button
                key={item.id}
                onClick={() => navigate(queueItemHref(item))}
                className="w-full flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-right hover:bg-accent/40 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">
                    {attendance ? (item.step?.title_ar ?? '—') : (item.student?.name ?? '—')}
                  </div>
                  <div className="text-xs text-muted-foreground pt-2truncate">
                    {attendance
                      ? `بانتظار تسجيل حضور ${item.waiting_count ?? 0} طالب`
                      : (item.step?.title_ar ?? '—')}
                  </div>
                </div>
                {item.step?.type && (
                  <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded shrink-0">
                    {QUEUE_TYPE_LABEL[item.step.type] ?? item.step.type}
                  </span>
                )}
              </button>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

export default function TeacherDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState<ReportAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    teacherApi.reports.analytics()
      .then((r) => setAnalytics(unwrap<ReportAnalytics>(r)))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const s = analytics?.summary;

  return (
    <TeacherLayout title="الرئيسية">
      <TeacherInviteCard />

      {/* Welcome */}
      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-2xl">مرحباً بعودتك، {user?.name || 'ميسر'}!</CardTitle>
          <CardDescription className="text-base">أدِر طلابك وتابع رحلتهم التعليمية.</CardDescription>
        </CardHeader>
      </Card>

      {loading && !analytics ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
      ) : s ? (
        <div className="mb-6"><SummaryTiles summary={s} /></div>
      ) : null}

      {/* Review queue + quick links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2"><ReviewQueueWidget /></div>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">روابط سريعة</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Button variant="outline" className="w-full justify-between" onClick={() => navigate('/teacher/students')}>
              <span>قائمة الطلاب</span><Users className="h-4 w-4" />
            </Button>
            <Button variant="outline" className="w-full justify-between" onClick={() => navigate('/teacher/reports')}>
              <span>التقارير الكاملة</span><ArrowLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" className="w-full justify-between" onClick={() => navigate('/teacher/journey')}>
              <span>لوحة الرحلة</span><ArrowLeft className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Subset of the reports charts */}
      {s && analytics && (
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="الحاصلون على الجواز">
            <DonutChart
              slices={[
                { name: 'حاصل', value: s.passports, color: REPORT_COLORS.passport },
                { name: 'غير حاصل', value: s.no_passport, color: REPORT_COLORS.neutral },
              ]}
              centerValue={`${s.passport_pct}%`}
              centerLabel={`${s.passports} من ${s.total_students}`}
            />
          </ChartCard>
          <ChartCard title="الشارة مقابل جميع الطلاب">
            <DonutChart
              slices={[
                { name: 'شارة', value: s.badges, color: REPORT_COLORS.badge },
                { name: 'بدون', value: Math.max(0, s.total_students - s.badges), color: REPORT_COLORS.neutral },
              ]}
              centerValue={`${s.badge_pct}%`}
              centerLabel={`${s.badges} من ${s.total_students}`}
            />
          </ChartCard>
          <ChartCard title="حسب المجال">
            <CategoryBars categories={analytics.by_category.categories} />
          </ChartCard>
        </div>
      )}
    </TeacherLayout>
  );
}
