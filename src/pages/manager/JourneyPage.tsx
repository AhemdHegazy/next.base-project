import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowRight, Users, Map } from 'lucide-react';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { PassportStatsPanel } from '@/components/passport/PassportStatsPanel';
import type { PassportStatsData } from '@/types/passport';
import { cn } from '@/lib/utils';

interface TeacherRow {
  id: number;
  name: string;
  students_count: number;
  approved_count: number;
  pending_count: number;
  steps_count: number;
  percentage: number;
}

interface StudentRow {
  id: number;
  name: string;
  approved: number;
  pending: number;
  total_steps: number;
  earned: number;
  total: number;
  percentage: number;
}

interface OverviewData {
  journey?: { title_ar: string } | null;
  teachers: TeacherRow[];
  summary: { total_students: number; total_approved: number; total_pending: number };
  passport_stats?: PassportStatsData | null;
}

interface DrillData {
  teacher: { id: number; name: string };
  students: StudentRow[];
  journey?: { title_ar: string } | null;
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[100px]">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className="text-xs text-muted-foreground pt-2w-8 text-left">{pct}%</span>
    </div>
  );
}

export default function ManagerJourneyPage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [drill, setDrill]       = useState<DrillData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [drillLoading, setDrillLoading] = useState(false);

  useEffect(() => {
    managerApi.journey.overview()
      .then(r => {
        if (!r.data) return;
        const d = r.data as OverviewData | { data: OverviewData };
        setOverview('teachers' in (d as OverviewData) ? d as OverviewData : (d as { data: OverviewData }).data);
      })
      .catch(() => toast.error('فشل تحميل بيانات الرحلة'))
      .finally(() => setLoading(false));
  }, []);

  const openDrill = (teacherId: number) => {
    setDrillLoading(true);
    managerApi.journey.teacherStudents(teacherId)
      .then(r => {
        const d = r.data as DrillData | { data: DrillData };
        setDrill('teacher' in (d as DrillData) ? d as DrillData : (d as { data: DrillData }).data);
      })
      .catch(() => toast.error('فشل تحميل بيانات الميسر'))
      .finally(() => setDrillLoading(false));
  };

  return (
    <ManagerLayout title="الرحلة">
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center gap-3">
          {drill ? (
            <Button variant="ghost" size="sm" onClick={() => setDrill(null)}>
              <ArrowRight className="h-4 w-4 ml-1" />
              رجوع
            </Button>
          ) : null}
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Map className="h-6 w-6" />
            {drill ? `طلاب ${drill.teacher.name}` : 'متابعة رحلة المعرفة بمهارات المستقبل'}
          </h1>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && overview && !drill && (
          <>
            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: 'إجمالي الطلاب',    value: overview.summary.total_students, color: 'text-foreground' },
                { label: 'أنشطة معتمدة',     value: overview.summary.total_approved, color: 'text-green-600' },
                { label: 'قيد المراجعة',      value: overview.summary.total_pending,  color: 'text-amber-600' },
              ].map(card => (
                <div key={card.label} className="rounded-xl border bg-card p-4 text-center">
                  <p className={cn('text-2xl font-bold', card.color)}>{card.value}</p>
                  <p className="text-xs text-muted-foreground pt-2mt-1">{card.label}</p>
                </div>
              ))}
            </div>

            {/* Passport / badge counts per skill-domain */}
            <PassportStatsPanel stats={overview.passport_stats} />

            {/* Teachers table */}
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">الميسر</TableHead>
                    <TableHead className="text-right">الطلاب</TableHead>
                    <TableHead className="text-right">معتمدة</TableHead>
                    <TableHead className="text-right">انتظار</TableHead>
                    <TableHead className="text-right">التقدم</TableHead>
                    <TableHead className="text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.teachers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                        لا يوجد ميسرون في هذه المنطقة
                      </TableCell>
                    </TableRow>
                  )}
                  {overview.teachers.map(t => (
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
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => openDrill(t.id)}>
                          تفاصيل
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {/* Drill-down: teacher's students */}
        {drillLoading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {drill && !drillLoading && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الطالب</TableHead>
                  <TableHead className="text-right">معتمدة</TableHead>
                  <TableHead className="text-right">انتظار</TableHead>
                  <TableHead className="text-right">النقاط</TableHead>
                  <TableHead className="text-right">التقدم</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drill.students.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">لا يوجد طلاب</TableCell>
                  </TableRow>
                )}
                {drill.students.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-green-600 font-medium">{s.approved} / {s.total_steps}</TableCell>
                    <TableCell>
                      {s.pending > 0
                        ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{s.pending}</Badge>
                        : <span className="text-muted-foreground text-sm">—</span>}
                    </TableCell>
                    <TableCell className="font-medium">{s.earned} / {s.total}</TableCell>
                    <TableCell><ProgressBar pct={s.percentage} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </ManagerLayout>
  );
}
