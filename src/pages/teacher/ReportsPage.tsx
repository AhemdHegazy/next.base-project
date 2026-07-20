import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { ReportCharts, PerStudentSection } from '@/components/reports/ReportCharts';
import { ReportFilters, ReportsSkeleton } from '@/components/reports/ReportFilters';
import { unwrap, type ReportAnalytics } from '@/components/reports/types';

export default function TeacherReportsPage() {
  const [data, setData] = useState<ReportAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryId, setCategoryId] = useState<number | undefined>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await teacherApi.reports.analytics({ category_id: categoryId });
      setData(unwrap<ReportAnalytics>(res));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل التقارير');
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => { load(); }, [load]);

  return (
    <TeacherLayout title="التقارير">
      <div className="space-y-4" dir="rtl">
        {data?.filters?.categories?.length ? (
          <ReportFilters
            filters={[{ key: 'category_id', label: 'المجال', allLabel: 'كل المجالات', options: data.filters.categories }]}
            values={{ category_id: categoryId }}
            onChange={(_, v) => setCategoryId(v)}
          />
        ) : null}

        {loading && !data ? (
          <ReportsSkeleton />
        ) : data ? (
          <>
            <ReportCharts data={data} />
            <PerStudentSection students={data.students ?? []} />
          </>
        ) : (
          <p className="text-center text-muted-foreground py-16">لا توجد بيانات</p>
        )}
      </div>
    </TeacherLayout>
  );
}
