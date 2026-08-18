import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { ReportCharts, PerStudentSection } from '@/components/reports/ReportCharts';
import { ReportFilters, ReportsSkeleton } from '@/components/reports/ReportFilters';
import { ChartCard, ComparisonBars } from '@/components/reports/charts';
import { REPORT_COLORS, unwrap, type ComparisonRow, type ReportAnalytics } from '@/components/reports/types';

export default function ManagerReportsPage() {
  const [data, setData] = useState<ReportAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [teacherId, setTeacherId] = useState<number | undefined>();
  const [categoryId, setCategoryId] = useState<number | undefined>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.reports.analytics({ teacher_id: teacherId, category_id: categoryId });
      setData(unwrap<ReportAnalytics>(res));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل التقارير');
    } finally {
      setLoading(false);
    }
  }, [teacherId, categoryId]);

  useEffect(() => { load(); }, [load]);

  const comparison = (Array.isArray(data?.comparison) ? data?.comparison : []) as ComparisonRow[];

  return (
    <ManagerLayout title="التقارير">
      <div className="space-y-4" dir="rtl">
        {data?.filters ? (
          <ReportFilters
            filters={[
              { key: 'teacher_id', label: 'الميسر', allLabel: 'كل الميسرين', options: data.filters.teachers ?? [] },
              { key: 'category_id', label: 'المجال', allLabel: 'كل المجالات', options: data.filters.categories ?? [] },
            ]}
            values={{ teacher_id: teacherId, category_id: categoryId }}
            onChange={(key, v) => (key === 'teacher_id' ? setTeacherId(v) : setCategoryId(v))}
          />
        ) : null}

        {loading && !data ? (
          <ReportsSkeleton />
        ) : data ? (
          <>
            <ReportCharts data={data} />
            <PerStudentSection students={data.students ?? []} />
            {comparison.length > 0 && (
              <ChartCard title="مقارنة الميسرين" description="الطلاب / الجواز / الشارة / المكتمل لكل ميسر">
                <ComparisonBars
                  rows={comparison}
                  metrics={[
                    { key: 'students', label: 'الطلاب', color: REPORT_COLORS.students },
                    { key: 'passports', label: 'الجواز', color: REPORT_COLORS.passport },
                    { key: 'badges', label: 'الشارة', color: REPORT_COLORS.badge },
                    { key: 'completed', label: 'المكتمل', color: REPORT_COLORS.completed },
                  ]}
                />
              </ChartCard>
            )}
          </>
        ) : (
          <p className="text-center text-muted-foreground py-16">لا توجد بيانات</p>
        )}
      </div>
    </ManagerLayout>
  );
}
