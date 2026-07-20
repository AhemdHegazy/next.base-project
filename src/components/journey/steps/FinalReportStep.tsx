import { useEffect, useState } from 'react';
import { Award, CheckCircle, FileText } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';

interface FinalReportData {
  student: { id: number; name: string };
  journey: { title_ar: string };
  earned: number;
  total: number;
  percentage: number;
  approved_steps: number;
  total_steps: number;
  passport?: {
    uuid: string;
    score_percentage: number;
    domain?: string;
    issued_at?: string | null;
  } | null;
}

/**
 * التقرير النهائي — read-only.
 *
 * Owns its data: `GET /student/journey/final-report` returns the totals and the
 * passport summary, both computed server-side. The «عرض الجواز» link opens the
 * public passport page; nothing here is recalculated. `onSave` is never called.
 */
export default function FinalReportStep(_: ActivityComponentProps<DisplayOnlyValue>) {
  const [report, setReport] = useState<FinalReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.passport.finalReport()
      .then(r => {
        const d = r.data as FinalReportData | { data: FinalReportData } | null;
        if (!d) return;
        setReport('student' in (d as FinalReportData) ? d as FinalReportData : (d as { data: FinalReportData }).data);
      })
      .catch(() => toast.error('فشل تحميل التقرير النهائي'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>;
  if (!report)  return <div className="text-center py-12 text-muted-foreground">لا توجد بيانات</div>;

  const pct = Math.round(report.percentage);

  return (
    <div className="space-y-5">
      {/* Hero banner */}
      <div className="relative rounded-2xl overflow-hidden border bg-gradient-to-br from-primary/10 via-background to-amber-50/40 dark:to-amber-950/10 p-6">
        <div className="absolute -top-6 -left-6 h-20 w-20 rounded-full bg-primary/5" />
        <div className="relative space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">التقرير النهائي</p>
              <h2 className="text-xl font-bold">{report.student.name}</h2>
              <p className="text-sm text-muted-foreground">{report.journey.title_ar}</p>
            </div>
            <FileText className="h-10 w-10 text-primary/50 shrink-0" />
          </div>

          {/* Score */}
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">النقاط المحققة</span>
              <span className="font-bold">{report.earned} / {report.total}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-amber-500 transition-all"
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground text-left">{pct}%</p>
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-card p-4 text-center">
          <p className="text-2xl font-bold text-primary">{report.approved_steps}</p>
          <p className="text-xs text-muted-foreground mt-1">نشاط معتمد</p>
        </div>
        <div className="rounded-xl border bg-card p-4 text-center">
          <p className="text-2xl font-bold text-amber-600">{report.total_steps}</p>
          <p className="text-xs text-muted-foreground mt-1">إجمالي الأنشطة</p>
        </div>
      </div>

      {/* Passport summary */}
      {report.passport ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-500" />
            <h3 className="font-semibold text-sm">جواز المعرفة المهاري</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {report.passport.domain && (
              <div>
                <p className="text-xs text-muted-foreground">المجال</p>
                <p className="font-medium">{report.passport.domain}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">مستوى التحقق</p>
              <p className="font-medium">{Math.round(report.passport.score_percentage)}%</p>
            </div>
            {report.passport.issued_at && (
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">تاريخ الإصدار</p>
                <p className="font-medium">
                  {new Date(report.passport.issued_at).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              </div>
            )}
          </div>
          <Button variant="outline" size="sm" className="w-full gap-2" asChild>
            <a href={`/passport/${report.passport.uuid}`} target="_blank" rel="noopener noreferrer">
              <Award className="h-4 w-4" />
              عرض الجواز
            </a>
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border bg-muted/30 p-4 flex items-center gap-3 text-sm text-muted-foreground">
          <CheckCircle className="h-5 w-5 shrink-0" />
          <p>سيصدر جواز المعرفة تلقائياً عند اكتمال جميع الأنشطة</p>
        </div>
      )}
    </div>
  );
}
