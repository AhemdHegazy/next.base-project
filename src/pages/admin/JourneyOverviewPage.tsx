import { useEffect, useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Users, Map, Award, TrendingUp } from 'lucide-react';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface AreaRow {
  id: number;
  name_ar: string;
  students_count: number;
  approved_count: number;
  pending_count: number;
  steps_count: number;
  percentage: number;
}

interface TeacherRow {
  id: number;
  name: string;
  students_count: number;
  approved_count: number;
  pending_count: number;
  steps_count: number;
  percentage: number;
}

interface Summary {
  total_students: number;
  total_approved: number;
  total_pending: number;
  passports_issued: number;
  overall_pct: number;
}

interface OverviewData {
  journey?: { id: number; title_ar: string } | null;
  summary: Summary;
  areas: AreaRow[];
  teachers: TeacherRow[];
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground w-10 text-left">{pct}%</span>
    </div>
  );
}

type Tab = 'areas' | 'teachers';

export default function AdminJourneyOverviewPage() {
  const [data, setData]       = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab]         = useState<Tab>('areas');

  useEffect(() => {
    adminApi.journeyOverview.get()
      .then(r => {
        if (!r.data) return;
        const d = r.data as OverviewData | { data: OverviewData };
        setData('summary' in (d as OverviewData) ? d as OverviewData : (d as { data: OverviewData }).data);
      })
      .catch(() => toast.error('فشل تحميل بيانات الرحلة'))
      .finally(() => setLoading(false));
  }, []);

  const summaryCards = data ? [
    { label: 'إجمالي الطلاب',    value: data.summary.total_students,   icon: Users,      color: 'text-foreground' },
    { label: 'خطوات معتمدة',     value: data.summary.total_approved,   icon: TrendingUp, color: 'text-green-600' },
    { label: 'قيد المراجعة',      value: data.summary.total_pending,    icon: Map,        color: 'text-amber-600' },
    { label: 'جوازات صادرة',      value: data.summary.passports_issued, icon: Award,      color: 'text-primary' },
  ] : [];

  return (
    <AdminLayout title="متابعة الرحلة">
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center gap-3">
          <Map className="h-6 w-6" />
          <div>
            <h1 className="text-2xl font-bold">متابعة رحلة المؤثر المهاري</h1>
            {data?.journey && (
              <p className="text-sm text-muted-foreground mt-0.5">{data.journey.title_ar}</p>
            )}
          </div>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && !data && (
          <div className="text-center py-20 text-muted-foreground">لا توجد رحلة نشطة</div>
        )}

        {!loading && data && (
          <>
            {/* Overall progress bar */}
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">التقدم الإجمالي</span>
                <span className="text-sm font-bold text-primary">{data.summary.overall_pct}%</span>
              </div>
              <div className="h-3 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-primary to-primary/70 transition-all"
                  style={{ width: `${Math.min(data.summary.overall_pct, 100)}%` }}
                />
              </div>
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {summaryCards.map(card => (
                <div key={card.label} className="rounded-xl border bg-card p-4 text-center">
                  <card.icon className={cn('h-6 w-6 mx-auto mb-1', card.color)} />
                  <p className={cn('text-2xl font-bold', card.color)}>{card.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{card.label}</p>
                </div>
              ))}
            </div>

            {/* Tab switcher */}
            <div className="flex gap-2 border-b">
              {(['areas', 'teachers'] as Tab[]).map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    'pb-2 px-4 text-sm font-medium border-b-2 -mb-px transition-colors',
                    tab === t
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t === 'areas' ? 'المناطق' : 'الميسرون'}
                </button>
              ))}
            </div>

            {/* Areas table */}
            {tab === 'areas' && (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">المنطقة</TableHead>
                      <TableHead className="text-right">الطلاب</TableHead>
                      <TableHead className="text-right">معتمدة</TableHead>
                      <TableHead className="text-right">انتظار</TableHead>
                      <TableHead className="text-right">التقدم</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.areas.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                          لا توجد بيانات
                        </TableCell>
                      </TableRow>
                    )}
                    {data.areas.map(a => (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium">{a.name_ar}</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-muted-foreground" />
                            {a.students_count}
                          </span>
                        </TableCell>
                        <TableCell className="text-green-600 font-medium">{a.approved_count}</TableCell>
                        <TableCell>
                          {a.pending_count > 0
                            ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{a.pending_count}</Badge>
                            : <span className="text-muted-foreground text-sm">—</span>}
                        </TableCell>
                        <TableCell><ProgressBar pct={a.percentage} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Teachers table */}
            {tab === 'teachers' && (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">الميسر</TableHead>
                      <TableHead className="text-right">الطلاب</TableHead>
                      <TableHead className="text-right">معتمدة</TableHead>
                      <TableHead className="text-right">انتظار</TableHead>
                      <TableHead className="text-right">التقدم</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.teachers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                          لا توجد بيانات
                        </TableCell>
                      </TableRow>
                    )}
                    {data.teachers.map(t => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">{t.name}</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-muted-foreground" />
                            {t.students_count}
                          </span>
                        </TableCell>
                        <TableCell className="text-green-600 font-medium">{t.approved_count}</TableCell>
                        <TableCell>
                          {t.pending_count > 0
                            ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{t.pending_count}</Badge>
                            : <span className="text-muted-foreground text-sm">—</span>}
                        </TableCell>
                        <TableCell><ProgressBar pct={t.percentage} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
