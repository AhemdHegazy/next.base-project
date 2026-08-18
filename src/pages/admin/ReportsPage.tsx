import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { ReportCharts, PerStudentSection } from '@/components/reports/ReportCharts';
import { ReportFilters, ReportsSkeleton } from '@/components/reports/ReportFilters';
import { ChartCard, ComparisonBars, CategoryCrossTab } from '@/components/reports/charts';
import { REPORT_COLORS, unwrap, type ComparisonRow, type ReportAnalytics } from '@/components/reports/types';

type Grouping = 'areas' | 'managers' | 'teachers';
const GROUP_LABEL: Record<Grouping, string> = { areas: 'المناطق', managers: 'المنسقون', teachers: 'الميسرون' };

interface AdminFilters { area_id?: number; manager_id?: number; teacher_id?: number; category_id?: number }

export default function AdminReportsPage() {
  const [data, setData] = useState<ReportAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<AdminFilters>({});
  const [grouping, setGrouping] = useState<Grouping>('teachers');
  const [crossMetric, setCrossMetric] = useState<'passports' | 'badges'>('passports');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.reports.analytics(filters as Record<string, number | undefined>);
      setData(unwrap<ReportAnalytics>(res));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل التقارير');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (key: string, v: number | undefined) => setFilters((p) => ({ ...p, [key]: v }));

  const grouped = (data?.comparison && !Array.isArray(data.comparison))
    ? data.comparison
    : { areas: [], managers: [], teachers: [] };
  const rows: ComparisonRow[] = grouped[grouping] ?? [];

  return (
    <AdminLayout title="التقارير">
      <div className="space-y-4" dir="rtl">
        {data?.filters ? (
          <ReportFilters
            filters={[
              { key: 'area_id', label: 'المنطقة', allLabel: 'كل المناطق', options: data.filters.areas ?? [] },
              { key: 'manager_id', label: 'المنسق', allLabel: 'كل المنسقين', options: data.filters.managers ?? [] },
              { key: 'teacher_id', label: 'الميسر', allLabel: 'كل الميسرين', options: data.filters.teachers ?? [] },
              { key: 'category_id', label: 'المجال', allLabel: 'كل المجالات', options: data.filters.categories ?? [] },
            ]}
            values={filters as Record<string, number | undefined>}
            onChange={setFilter}
          />
        ) : null}

        {loading && !data ? (
          <ReportsSkeleton />
        ) : data ? (
          <>
            <ReportCharts data={data} />
            <PerStudentSection students={data.students ?? []} />

            <ChartCard
              title="المقارنة بين الوحدات"
              description="الطلاب / الجواز / الشارة / المكتمل"
              action={
                <div className="flex gap-1">
                  {(['areas', 'managers', 'teachers'] as Grouping[]).map((g) => (
                    <Button key={g} size="sm" variant={grouping === g ? 'default' : 'outline'} className="h-7 px-2 text-xs" onClick={() => setGrouping(g)}>
                      {GROUP_LABEL[g]}
                    </Button>
                  ))}
                </div>
              }
            >
              <ComparisonBars
                rows={rows}
                metrics={[
                  { key: 'students', label: 'الطلاب', color: REPORT_COLORS.students },
                  { key: 'passports', label: 'الجواز', color: REPORT_COLORS.passport },
                  { key: 'badges', label: 'الشارة', color: REPORT_COLORS.badge },
                  { key: 'completed', label: 'المكتمل', color: REPORT_COLORS.completed },
                ]}
              />
            </ChartCard>

            {data.category_cross_tab && data.category_cross_tab.length > 0 && (
              <ChartCard
                title="الجواز/الشارة لكل ميسر حسب المجال"
                action={
                  <div className="flex gap-1">
                    <Button size="sm" variant={crossMetric === 'passports' ? 'default' : 'outline'} className="h-7 px-2 text-xs" onClick={() => setCrossMetric('passports')}>الجواز</Button>
                    <Button size="sm" variant={crossMetric === 'badges' ? 'default' : 'outline'} className="h-7 px-2 text-xs" onClick={() => setCrossMetric('badges')}>الشارة</Button>
                  </div>
                }
              >
                <CategoryCrossTab units={data.category_cross_tab} categories={data.filters?.categories ?? []} metric={crossMetric} />
              </ChartCard>
            )}
          </>
        ) : (
          <p className="text-center text-muted-foreground py-16">لا توجد بيانات</p>
        )}
      </div>
    </AdminLayout>
  );
}
