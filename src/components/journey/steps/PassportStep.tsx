import { useEffect, useState } from 'react';
import { Award, Clock, Share2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { studentApi } from '@/services/studentApiService';
import { cn } from '@/lib/utils';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface PassportData {
  uuid: string;
  score_percentage: number;
  issued_at?: string | null;
  category?: { id: number; name_ar: string } | null;
  fields: {
    student_name?: string;
    school?: string;
    city?: string;
    domain?: string;
    future_path?: string;
    role?: string;
  };
  public_url: string;
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
}

const TYPE_LABELS: Record<string, { title: string; subtitle: string }> = {
  passport:        { title: 'جواز المعرفة المهاري',   subtitle: 'وثيقة تثبت إتمامك لرحلة المؤثر المهاري' },
  badge:           { title: 'شارة التحفيز',             subtitle: 'شارة تقدير على إتمام مراحل الرحلة' },
  progress_report: { title: 'مستوى التقدم المهاري',    subtitle: 'تقرير تفصيلي بمستوى تقدمك في الرحلة' },
  nominations_view:{ title: 'الاحتفاءات الداخلية',     subtitle: 'خرائط المعرفة المميزة من مجتمعك' },
  final_report:    { title: 'التقرير النهائي',          subtitle: 'ملخص شامل لرحلتك المهارية' },
};

function PassportCard({ passport }: { passport: PassportData }) {
  const { fields } = passport;
  const pct = Math.round(passport.score_percentage);

  const copyLink = () => {
    navigator.clipboard.writeText(passport.public_url);
  };

  return (
    <div className="space-y-4">
      {/* Passport card */}
      <div className="relative rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-background to-amber-50/30 dark:to-amber-950/10 p-6 overflow-hidden">
        {/* Decorative circles */}
        <div className="absolute -top-8 -left-8 h-24 w-24 rounded-full bg-primary/5" />
        <div className="absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-amber-400/10" />

        <div className="relative space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest">جواز المعرفة المهاري</p>
              <h2 className="text-lg font-bold mt-0.5">{fields.student_name}</h2>
            </div>
            <Award className="h-10 w-10 text-amber-500 shrink-0" />
          </div>

          {/* Score bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>مستوى التحقق</span>
              <span className="font-semibold text-foreground">{pct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-amber-500 transition-all"
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>

          {/* Fields grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            {fields.school && (
              <div>
                <p className="text-xs text-muted-foreground">المدرسة</p>
                <p className="font-medium truncate">{fields.school}</p>
              </div>
            )}
            {fields.city && (
              <div>
                <p className="text-xs text-muted-foreground">المدينة</p>
                <p className="font-medium">{fields.city}</p>
              </div>
            )}
            {fields.domain && (
              <div>
                <p className="text-xs text-muted-foreground">المجال</p>
                <p className="font-medium">{fields.domain}</p>
              </div>
            )}
            {fields.role && (
              <div>
                <p className="text-xs text-muted-foreground">الدور</p>
                <p className="font-medium">{fields.role}</p>
              </div>
            )}
          </div>

          {/* UUID + issued date */}
          {passport.issued_at && (
            <p className="text-xs text-muted-foreground">
              صدر في: {new Date(passport.issued_at).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1 gap-2" onClick={copyLink}>
          <Share2 className="h-4 w-4" />
          نسخ الرابط
        </Button>
        <Button variant="outline" className="flex-1 gap-2" asChild>
          <a href={passport.public_url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            عرض عام
          </a>
        </Button>
      </div>
    </div>
  );
}

export default function PassportStep({ step, submission }: Props) {
  const [passport, setPassport] = useState<PassportData | null>(null);
  const [loading, setLoading] = useState(false);

  const typeInfo = TYPE_LABELS[step.type] ?? { title: step.title_ar, subtitle: '' };
  const isApproved = submission?.status === 'approved';

  useEffect(() => {
    if (step.type === 'passport' && isApproved) {
      setLoading(true);
      studentApi.passport.get()
        .then(r => {
          const d = r.data as PassportData | { data: PassportData } | null;
          if (!d) return;
          setPassport('uuid' in (d as PassportData) ? d as PassportData : (d as { data: PassportData }).data);
        })
        .finally(() => setLoading(false));
    }
  }, [step.type, isApproved]);

  // Badge, progress_report, nominations_view, final_report — simple status view
  if (step.type !== 'passport') {
    return (
      <div className="rounded-xl border bg-card p-8 text-center space-y-4">
        <Award className={cn('h-14 w-14 mx-auto', isApproved ? 'text-amber-500' : 'text-muted-foreground/40')} />
        <div>
          <h3 className="font-bold text-lg">{typeInfo.title}</h3>
          <p className="text-sm text-muted-foreground mt-1">{typeInfo.subtitle}</p>
        </div>
        {isApproved ? (
          <div className="inline-flex items-center gap-1.5 text-green-600 text-sm font-medium bg-green-50 dark:bg-green-950/30 px-3 py-1.5 rounded-full">
            <Award className="h-4 w-4" />
            تم الإصدار
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-muted-foreground text-sm bg-muted px-3 py-1.5 rounded-full">
            <Clock className="h-4 w-4" />
            سيتم الإصدار تلقائياً عند اكتمال الخطوات
          </div>
        )}
      </div>
    );
  }

  // Passport step
  if (!isApproved) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center space-y-4">
        <Award className="h-14 w-14 mx-auto text-muted-foreground/40" />
        <div>
          <h3 className="font-bold text-lg">{typeInfo.title}</h3>
          <p className="text-sm text-muted-foreground mt-1">{typeInfo.subtitle}</p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-muted-foreground text-sm bg-muted px-3 py-1.5 rounded-full">
          <Clock className="h-4 w-4" />
          سيتم إصدار جوازك تلقائياً عند اكتمال الرحلة
        </div>
      </div>
    );
  }

  if (loading) {
    return <div className="text-center py-12 text-muted-foreground">جارٍ تحميل الجواز…</div>;
  }

  if (!passport) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center space-y-3">
        <Award className="h-14 w-14 mx-auto text-amber-500" />
        <p className="font-semibold">جوازك قيد الإعداد</p>
        <p className="text-sm text-muted-foreground">سيظهر جوازك هنا خلال لحظات</p>
      </div>
    );
  }

  return <PassportCard passport={passport} />;
}
