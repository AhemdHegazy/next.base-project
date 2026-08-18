import { useEffect, useState } from 'react';
import { CheckCircle, Clock, Circle, TrendingUp } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';

interface StepRow {
  id: number;
  title_ar: string;
  type: string;
  grade_upper?: number | null;
  status: string;
  grade_awarded?: number | null;
}

interface CategoryScore {
  category?: { id: number; name_ar: string } | null;
  score_percentage: number;
  earned_points: number;
  total_points: number;
  level?: { name_ar: string; color?: string | null } | null;
}

interface ReportData {
  steps: StepRow[];
  category_scores: CategoryScore[];
  summary: { earned: number; total: number; percentage: number };
}

const STATUS_ICON = {
  approved:    <CheckCircle className="h-4 w-4 text-green-600" />,
  submitted:   <Clock className="h-4 w-4 text-amber-500" />,
  in_progress: <Circle className="h-4 w-4 text-blue-500" />,
  not_started: <Circle className="h-4 w-4 text-muted-foreground/40" />,
};
const STATUS_LABEL: Record<string, string> = {
  approved: 'معتمدة', submitted: 'قيد المراجعة', in_progress: 'جارٍ', not_started: 'لم تبدأ',
};

/**
 * مستوى التقدم — read-only.
 *
 * Owns its data: `GET /student/journey/progress-report` returns the per-activity
 * breakdown and the post-assessment domain scores, both computed server-side.
 * Nothing here is recalculated, and `JourneyData.progress` is deliberately not
 * substituted — it carries journey totals, not this endpoint's per-step rows.
 * The student cannot save or submit, so `onSave` is never called.
 */
export default function ProgressReportStep(_: ActivityComponentProps<DisplayOnlyValue>) {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.passport.progressReport()
      .then(r => {
        const d = r.data as ReportData | { data: ReportData };
        setData('steps' in (d as ReportData) ? d as ReportData : (d as { data: ReportData }).data);
      })
      .catch(() => toast.error('فشل تحميل تقرير التقدم'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>;
  if (!data)   return <div className="text-center py-12 text-muted-foreground">لا توجد بيانات</div>;

  const { summary, steps, category_scores } = data;

  return (
    <div className="space-y-6">
      {/* Overall score */}
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">ملخص التقدم</h3>
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">مجموع النقاط</span>
            <span className="font-bold">{summary.earned} / {summary.total}</span>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-amber-500 transition-all"
              style={{ width: `${Math.min(summary.percentage, 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground pt-2text-left">{summary.percentage}%</p>
        </div>
      </div>

      {/* Per-step breakdown */}
      <div className="space-y-2">
        <h3 className="font-semibold text-sm">تفصيل الأنشطة</h3>
        {steps.map(s => (
          <div key={s.id} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
            {STATUS_ICON[s.status as keyof typeof STATUS_ICON] ?? STATUS_ICON.not_started}
            <span className="flex-1 text-sm font-medium">{s.title_ar}</span>
            <div className="text-right shrink-0">
              <p className={cn('text-xs font-medium',
                s.status === 'approved' ? 'text-green-600' :
                s.status === 'submitted' ? 'text-amber-600' : 'text-muted-foreground'
              )}>
                {STATUS_LABEL[s.status] ?? s.status}
              </p>
              {s.grade_awarded != null && (
                <p className="text-xs text-green-600 font-semibold">درجتك: {s.grade_awarded}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Category scores from post-assessment */}
      {category_scores.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-sm">مستوى المهارات (القياس البعدي)</h3>
          {category_scores.map((cs, i) => (
            <div key={i} className="rounded-xl border bg-card px-4 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{cs.category?.name_ar ?? '—'}</span>
                {cs.level && (
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ background: cs.level.color ? `${cs.level.color}20` : undefined, color: cs.level.color ?? undefined }}
                  >
                    {cs.level.name_ar}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-all"
                    style={{ width: `${Math.min(cs.score_percentage, 100)}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground pt-2text-left">{Math.round(cs.score_percentage)}%</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
