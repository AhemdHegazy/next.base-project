import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Users, CheckCircle } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { PassportStatsPanel } from '@/components/passport/PassportStatsPanel';
import type { PassportStatsData } from '@/types/passport';

interface StudentRow {
  id: number;
  name: string;
  school?: string;
  approved_count: number;
  submitted_count: number;
  total_steps: number;
  earned_points: number;
  score_percentage: number;
}

interface DashboardData {
  students: StudentRow[];
  pending_count: number;
  passport_stats?: PassportStatsData | null;
}

export default function TeacherJourneyDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    teacherApi.journey.dashboard()
      .then(r => {
        const d = r.data as DashboardData | { data: DashboardData };
        setData('students' in (d as DashboardData) ? d as DashboardData : (d as { data: DashboardData }).data);
      })
      .catch(() => toast.error('فشل تحميل لوحة الرحلة'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <TeacherLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Users className="h-6 w-6" />
              لوحة الرحلة
            </h1>
            <p className="text-muted-foreground text-sm mt-1">متابعة تقدم الطلاب في رحلة المعرفة بمهارات المستقبل</p>
          </div>
          <Button onClick={() => navigate('/teacher/journey/queue')} className="relative">
            <ClipboardList className="h-4 w-4 ml-2" />
            سلسلة المهام
            {data && data.pending_count > 0 && (
              <Badge className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center p-0 bg-destructive">
                {data.pending_count}
              </Badge>
            )}
          </Button>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && data && <PassportStatsPanel stats={data.passport_stats} />}

        {!loading && data && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الطالب</TableHead>
                  <TableHead className="text-right">المدرسة</TableHead>
                  <TableHead className="text-right">معتمدة</TableHead>
                  <TableHead className="text-right">قيد المراجعة</TableHead>
                  <TableHead className="text-right">النقاط</TableHead>
                  <TableHead className="text-right">التقدم</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.students.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                      لا يوجد طلاب مسجلون
                    </TableCell>
                  </TableRow>
                )}
                {data.students.map(s => (
                  <TableRow key={s.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/teacher/journey/students/${s.id}`)}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{s.school ?? '—'}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1 text-green-600 font-medium">
                        <CheckCircle className="h-3.5 w-3.5" />
                        {s.approved_count} / {s.total_steps}
                      </span>
                    </TableCell>
                    <TableCell>
                      {s.submitted_count > 0
                        ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{s.submitted_count} انتظار</Badge>
                        : <span className="text-muted-foreground text-sm">—</span>
                      }
                    </TableCell>
                    <TableCell className="font-medium">{s.earned_points}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 rounded-full bg-muted overflow-hidden">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(s.score_percentage, 100)}%` }} />
                        </div>
                        <span className="text-xs text-muted-foreground pt-2">{s.score_percentage}%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); navigate(`/teacher/journey/students/${s.id}`); }}>
                        تفاصيل
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </TeacherLayout>
  );
}
