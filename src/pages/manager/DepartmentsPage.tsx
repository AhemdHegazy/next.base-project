import { useEffect, useState } from 'react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { Building2, School, GraduationCap, Users } from 'lucide-react';

interface Department {
  id: number; name_ar: string; name_en: string; schools_count?: number;
}

export default function ManagerDepartmentsPage() {
  const { enabled: enFields, arLabel } = useEnglishFields();
  const [department, setDepartment] = useState<Department | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    managerApi.departments.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: Department[] } | Department[];
        const list = Array.isArray(payload) ? payload : (payload.data ?? []);
        setDepartment(list[0] ?? null);
      })
      .catch((e) => { console.error(e); toast.error('فشل تحميل بيانات الإدارة التعليمية'); })
      .finally(() => setLoading(false));
  }, []);

  return (
    <ManagerLayout title="الإدارة التعليمية">
      <div className="max-w-lg">
        {loading ? (
          <Card>
            <CardHeader><Skeleton className="h-6 w-48" /></CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </CardContent>
          </Card>
        ) : department ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-right" dir="rtl">
                <Building2 className="h-5 w-5 text-primary" />
                {department.name_ar}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y text-sm" dir="rtl">
                {([
                  [arLabel('الاسم'), department.name_ar],
                  ...(enFields ? [['الاسم (إنجليزي)', department.name_en]] : []),
                  ['عدد المدارس', String(department.schools_count ?? 0)],
                ] as [string, string | number | undefined][]).map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between items-center py-3">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-medium">{value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <p className="text-muted-foreground text-center py-12">لم يتم تعيين إدارة تعليمية لهذا الحساب.</p>
        )}
      </div>
    </ManagerLayout>
  );
}
