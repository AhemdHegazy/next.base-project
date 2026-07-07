import { useEffect, useState } from 'react';
import { MapPin, Building2, School, Users, UserCheck, GraduationCap } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';

interface OverviewTotals {
  areas?: number;
  departments?: number;
  schools?: number;
  managers?: number;
  teachers?: number;
  students?: number;
}

interface AreaStat {
  id: number;
  name_ar: string;
  name_en?: string;
  departments_count: number;
  schools_count: number;
  teachers_count: number;
  students_count: number;
}

interface TeacherStat {
  id: number;
  name: string;
  students_count: number;
  avg_grade: number | null;
}

export default function AdminReportsPage() {
  const [totals, setTotals] = useState<OverviewTotals | undefined>();
  const [byArea, setByArea] = useState<AreaStat[]>([]);
  const [byTeacher, setByTeacher] = useState<TeacherStat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const p1 = adminApi.reports.overview()
      .then((r) => {
        const payload = r.data as { data?: { totals?: OverviewTotals }; totals?: OverviewTotals };
        setTotals(payload?.data?.totals ?? payload?.totals);
      })
      .catch((e) => console.error(e));

    const p2 = adminApi.reports.byArea()
      .then((r) => {
        const payload = r.data as { data?: AreaStat[] } | AreaStat[];
        setByArea(Array.isArray(payload) ? payload : (payload?.data ?? []));
      })
      .catch((e) => console.error(e));

    const p3 = adminApi.reports.byTeacher()
      .then((r) => {
        const payload = r.data as { data?: TeacherStat[] } | TeacherStat[];
        setByTeacher(Array.isArray(payload) ? payload : (payload?.data ?? []));
      })
      .catch((e) => console.error(e));

    Promise.allSettled([p1, p2, p3]).finally(() => setLoading(false));
  }, []);

  const statCards = [
    { icon: GraduationCap, label: 'الطلاب',    value: totals?.students,    color: 'bg-red-500' },
    { icon: Users,         label: 'الميسرون',  value: totals?.teachers,    color: 'bg-orange-500' },
    { icon: UserCheck,     label: 'المنسقون',  value: totals?.managers,    color: 'bg-yellow-500' },
    { icon: School,        label: 'المدارس',   value: totals?.schools,     color: 'bg-green-500' },
    { icon: Building2,     label: 'الإدارات التعليمية',  value: totals?.departments, color: 'bg-purple-500' },
    { icon: MapPin,        label: 'المناطق',   value: totals?.areas,       color: 'bg-blue-500' },
  ];

  return (
    <AdminLayout title="التقارير">
      <div className="space-y-8">
        {/* Totals */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {statCards.map((s, idx) => (
            <Card key={s.label} className="admin-card-in" style={{ animationDelay: `${idx * 60}ms` }}>
              <CardContent className="flex flex-row-reverse items-center gap-3 pt-5 pb-5">
                <div className={`p-3 rounded-xl ${s.color} shrink-0`}>
                  <s.icon className="h-5 w-5 text-white" />
                </div>
                <div className="text-right min-w-0">
                  {loading ? (
                    <Skeleton className="h-7 w-12 mb-1" />
                  ) : (
                    <p className="text-2xl font-bold leading-none" dir="ltr">{s.value ?? '—'}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1 truncate">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* By Area */}
        {(loading || byArea.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right">حسب المنطقة</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">المنطقة</TableHead>
                    <TableHead className="text-right">الإدارات التعليمية</TableHead>
                    <TableHead className="text-right">المدارس</TableHead>
                    <TableHead className="text-right">الميسرون</TableHead>
                    <TableHead className="text-right">الطلاب</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={5} rows={5} />
                  ) : (
                    byArea.map((row, idx) => (
                      <TableRow key={row.id} className="admin-row-in" style={{ animationDelay: `${idx * 30}ms` }}>
                        <TableCell className="text-right font-medium">{row.name_ar}</TableCell>
                        <TableCell className="text-right" dir="ltr">{row.departments_count}</TableCell>
                        <TableCell className="text-right" dir="ltr">{row.schools_count}</TableCell>
                        <TableCell className="text-right" dir="ltr">{row.teachers_count}</TableCell>
                        <TableCell className="text-right" dir="ltr">{row.students_count}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* By Teacher */}
        {(loading || byTeacher.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right">حسب الميسر</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">الميسر</TableHead>
                    <TableHead className="text-right">عدد الطلاب</TableHead>
                    <TableHead className="text-right">متوسط الدرجات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={3} rows={5} />
                  ) : (
                    byTeacher.map((row, idx) => (
                      <TableRow key={row.id} className="admin-row-in" style={{ animationDelay: `${idx * 30}ms` }}>
                        <TableCell className="text-right font-medium">{row.name}</TableCell>
                        <TableCell className="text-right" dir="ltr">{row.students_count}</TableCell>
                        <TableCell className="text-right" dir="ltr">
                          {row.avg_grade != null ? Number(row.avg_grade).toFixed(1) : '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
