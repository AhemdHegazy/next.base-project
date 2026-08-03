import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Building2, School, Users, GraduationCap } from 'lucide-react';
import { managerApi } from '@/services/managerApiService';
import { Skeleton } from '@/components/ui/skeleton';

interface Totals { departments?: number; schools?: number; teachers?: number; students?: number }
interface Department { id: number; name_ar: string; name_en?: string; schools_count?: number }

export default function ManagerDashboard() {
  const { user } = useAuth();
  const [totals, setTotals]           = useState<Totals | undefined>();
  const [department, setDepartment]   = useState<Department | null>(null);
  const [loading, setLoading]         = useState(true);

  useEffect(() => {
    Promise.all([
      managerApi.reports.overview().then((r) => {
        const p = r.data as { data?: Totals; totals?: Totals } | Totals;
        const t = (p as { data?: Totals }).data ?? (p as { totals?: Totals }).totals ?? (p as Totals);
        setTotals(t);
      }).catch(() => {}),
      managerApi.departments.list({ no_pagination: true }).then((r) => {
        const p = r.data as { data?: Department[] } | Department[];
        const list = Array.isArray(p) ? p : (p.data ?? []);
        setDepartment(list[0] ?? null);
      }).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const stats = [
    { icon: School,        label: 'المدارس',  value: totals?.schools,  color: 'bg-green-500' },
    { icon: Users,         label: 'الميسرون', value: totals?.teachers, color: 'bg-orange-500' },
    { icon: GraduationCap, label: 'الطلاب',   value: totals?.students, color: 'bg-blue-500' },
  ];

  return (
    <ManagerLayout title="الرئيسية">
      {/* Welcome + Department */}
      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-2xl text-right">
            مرحباً، {user?.name || 'منسق'}!
          </CardTitle>
          {loading ? (
            <Skeleton className="h-5 w-64 mt-1" />
          ) : department ? (
            <div className="flex items-center gap-2 text-base text-muted-foreground mt-1" dir="rtl">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <span>الإدارة التعليمية: <strong className="text-foreground">{department.name_ar}</strong></span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground mt-1"  style="min-height: 35px;">لم يتم تعيين إدارة تعليمية لهذا الحساب.</p>
          )}
        </CardHeader>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-4 pt-6">
              <div className={`p-3 rounded-lg ${s.color}`}>
                <s.icon className="h-6 w-6 text-white" />
              </div>
              <div>
                {loading ? (
                  <Skeleton className="h-7 w-12 mb-1" />
                ) : (
                  <p className="text-2xl font-bold">{s.value ?? '—'}</p>
                )}
                <p className="text-sm text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </ManagerLayout>
  );
}
