import type { ReactNode } from 'react';
import { Users, BadgeCheck, Award, CheckCircle2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { ChartCard, DonutChart, CategoryBars, DistributionBars, PerStudentBars } from './charts';
import { REPORT_COLORS, type ReportAnalytics, type ReportSummary, type LabelledCount, type StudentStat } from './types';

/** Per-student comparison: completed activities + earned points (student on X). */
export function PerStudentSection({ students }: { students: StudentStat[] }) {
  if (!students.length) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="الأنشطة المكتملة لكل طالب" description="عدد الأنشطة المعتمدة">
        <PerStudentBars students={students} metric="completed_activities" label="أنشطة مكتملة" color={REPORT_COLORS.completed} />
      </ChartCard>
      <ChartCard title="درجات الطلاب" description="النقاط المكتسبة">
        <PerStudentBars students={students} metric="points" label="النقاط" color={REPORT_COLORS.passport} />
      </ChartCard>
    </div>
  );
}

function StatTile({ icon, value, label, tint }: { icon: ReactNode; value: ReactNode; label: string; tint: string }) {
  return (
    // See ChartCard: a grid item must be allowed to shrink below its content.
    <Card className="min-w-0">
      <CardContent className="pt-5">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg shrink-0 ${tint}`}>{icon}</div>
          <div className="min-w-0">
            <p className="text-2xl font-bold leading-none">{value}</p>
            <p className="text-xs text-muted-foreground pt-2mt-1 truncate">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function SummaryTiles({ summary }: { summary: ReportSummary }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <StatTile icon={<Users className="h-5 w-5 text-primary" />} value={summary.total_students} label="إجمالي الطلاب" tint="bg-primary/10" />
      <StatTile icon={<BadgeCheck className="h-5 w-5 text-teal-600" />} value={summary.passports} label="حاصلون على الجواز" tint="bg-teal-500/10" />
      <StatTile icon={<Award className="h-5 w-5 text-amber-600" />} value={summary.badges} label="حاصلون على الشارة" tint="bg-amber-500/10" />
      <StatTile icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />} value={summary.completed} label="أكملوا الرحلة" tint="bg-emerald-500/10" />
    </div>
  );
}

const completedSlices = (completed: LabelledCount[]) => {
  const color: Record<string, string> = {
    'مكتمل': REPORT_COLORS.completed,
    'قيد التقدم': REPORT_COLORS.inProgress,
    'لم يبدأ': REPORT_COLORS.notStarted,
  };
  return completed.map((c) => ({ name: c.label, value: c.count, color: color[c.label] ?? REPORT_COLORS.neutral }));
};

/**
 * The charts common to every reports page + the teacher dashboard subset: the
 * three passport/badge ratio donuts, the per-domain bars, the completion donut,
 * and the progress / points distributions. Role pages add their own comparison
 * charts around this.
 */
export function ReportCharts({ data, dense = false }: { data: ReportAnalytics; dense?: boolean }) {
  const { summary, by_category, distributions } = data;
  const t = summary.total_students;

  return (
    <div className="space-y-4">
      <SummaryTiles summary={summary} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ChartCard title="الحاصلون على جواز المعرفة" description="مقابل غير الحاصلين">
          <DonutChart
            slices={[
              { name: 'حاصل', value: summary.passports, color: REPORT_COLORS.passport },
              { name: 'غير حاصل', value: summary.no_passport, color: REPORT_COLORS.neutral },
            ]}
            centerValue={`${summary.passport_pct}%`}
            centerLabel={`${summary.passports} من ${t}`}
          />
        </ChartCard>

        <ChartCard title="الشارة مقابل جميع الطلاب">
          <DonutChart
            slices={[
              { name: 'شارة', value: summary.badges, color: REPORT_COLORS.badge },
              { name: 'بدون', value: Math.max(0, t - summary.badges), color: REPORT_COLORS.neutral },
            ]}
            centerValue={`${summary.badge_pct}%`}
            centerLabel={`${summary.badges} من ${t}`}
          />
        </ChartCard>

        <ChartCard title="الشارة مقابل حاملي الجواز">
          <DonutChart
            slices={[
              { name: 'شارة', value: summary.badges, color: REPORT_COLORS.badge },
              { name: 'جواز فقط', value: Math.max(0, summary.passports - summary.badges), color: REPORT_COLORS.neutral },
            ]}
            centerValue={`${summary.badge_of_passport_pct}%`}
            centerLabel={`${summary.badges} من ${summary.passports}`}
          />
        </ChartCard>
      </div>

      <div className={`grid gap-4 ${dense ? 'lg:grid-cols-2' : 'lg:grid-cols-2'}`}>
        <ChartCard title="الجواز والشارة حسب المجال">
          <CategoryBars categories={by_category.categories} />
        </ChartCard>

        <ChartCard title="اكتمال الأنشطة" description="مكتمل / قيد التقدم / لم يبدأ">
          <DonutChart slices={completedSlices(distributions.completed)} centerValue={summary.completed} centerLabel="مكتمل" />
        </ChartCard>

        <ChartCard title="تقدم الطلاب في الأنشطة" description="نسبة الأنشطة المعتمدة">
          <DistributionBars data={distributions.progress} banded />
        </ChartCard>

        <ChartCard title="درجات الطلاب" description="نسبة النقاط المكتسبة">
          <DistributionBars data={distributions.points} banded />
        </ChartCard>
      </div>
    </div>
  );
}
