import { useEffect, useState } from 'react';
import { Building2, School, Users, GraduationCap } from 'lucide-react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { Card, CardContent } from '@/components/ui/card';

interface OverviewTotals {
  departments?: number;
  schools?: number;
  teachers?: number;
  students?: number;
}

export default function ManagerReportsPage() {
  const [totals, setTotals] = useState<OverviewTotals | undefined>();

  useEffect(() => {
    managerApi.reports.overview()
      .then((r) => {
        const payload = r.data as { data?: { totals?: OverviewTotals }; totals?: OverviewTotals };
        setTotals(payload?.data?.totals ?? payload?.totals);
      })
      .catch((e) => console.error(e));
  }, []);

  const stats = [
    { icon: Building2,     label: 'الإدارات التعليمية', value: totals?.departments, color: 'bg-purple-500' },
    { icon: School,        label: 'المدارس',            value: totals?.schools,     color: 'bg-green-500' },
    { icon: Users,         label: 'الميسرون',           value: totals?.teachers,    color: 'bg-orange-500' },
    { icon: GraduationCap, label: 'الطلاب',             value: totals?.students,    color: 'bg-red-500' },
  ];

  return (
    <ManagerLayout title="التقارير">
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((s) => (
            <Card key={s.label}>
              <CardContent className="flex items-center gap-4 pt-6">
                <div className={`p-3 rounded-lg ${s.color}`}>
                  <s.icon className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{s.value ?? '—'}</p>
                  <p className="text-sm text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </ManagerLayout>
  );
}
