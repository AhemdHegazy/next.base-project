import { useEffect, useState } from 'react';
import { Award, Clock, Share2, ExternalLink, Download, BadgeCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { studentApi } from '@/services/studentApiService';
import { cn } from '@/lib/utils';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';
import { formatDate } from '@/lib/format-ar';

interface PassportData {
  uuid: string;
  score_percentage: number;
  total_score?: number | null;
  has_badge?: boolean;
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
  pdf_url?: string | null;
  badge_url?: string | null;
}

/**
 * Which of the two award documents this activity is.
 *
 * It arrives in the normalised config (`ActivityConfig::normalize`), never from
 * the activity type or the URL: under the unified contract a component is handed
 * its config and its value, and is told nothing about the journey around it.
 */
export type DocumentKind = 'passport' | 'badge';

interface PassportConfig {
  document_kind?: DocumentKind;
}

const DOCUMENT_LABELS: Record<DocumentKind, { title: string; subtitle: string }> = {
  passport: { title: 'جواز المعرفة المهاري', subtitle: 'وثيقة تثبت إتمامك لرحلة المعرفة بمهارات المستقبل' },
  badge:    { title: 'شارة التحفيز',          subtitle: 'شارة تقدير على إتمام مراحل الرحلة' },
};

function PassportCard({ passport }: { passport: PassportData }) {
  const { fields } = passport;
  const pct = Math.round(passport.score_percentage);

  const copyLink = () => {
    navigator.clipboard.writeText(passport.public_url);
  };

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-background to-amber-50/30 dark:to-amber-950/10 p-6 overflow-hidden">
        <div className="absolute -top-8 -left-8 h-24 w-24 rounded-full bg-primary/5" />
        <div className="absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-amber-400/10" />

        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest">جواز المعرفة المهاري</p>
              <h2 className="text-lg font-bold mt-0.5">{fields.student_name}</h2>
            </div>
            <Award className="h-10 w-10 text-amber-500 shrink-0" />
          </div>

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
            {passport.total_score != null && (
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">مجموع النقاط</p>
                <p className="font-medium">{passport.total_score}</p>
              </div>
            )}
          </div>

          {passport.issued_at && (
            <p className="text-xs text-muted-foreground">
              صدر في: {formatDate(passport.issued_at)}
            </p>
          )}
        </div>
      </div>

      {passport.has_badge && (
        <div className="rounded-xl border bg-gradient-to-br from-amber-50 to-yellow-100 dark:from-amber-950/30 dark:to-yellow-950/30 p-5 flex items-center gap-4">
          {passport.badge_url ? (
            <img src={passport.badge_url} alt="بادج المعرفة بمهارات المستقبل" className="h-20 w-20 object-contain" />
          ) : (
            <div className="h-20 w-20 rounded-full bg-amber-200/60 flex items-center justify-center">
              <BadgeCheck className="h-10 w-10 text-amber-700" />
            </div>
          )}
          <div className="flex-1">
            <p className="font-bold">بادج المعرفة بمهارات المستقبل</p>
            <p className="text-xs text-muted-foreground mt-1">حصلت على البادج لتخطي عتبة المعرفة بمهارات المستقبل</p>
          </div>
        </div>
      )}

      {passport.pdf_url ? (
        <div className="rounded-lg overflow-hidden border bg-card">
          <div className="px-4 py-2 bg-muted/50 text-xs font-medium flex items-center justify-between">
            <span>معاينة جواز المعرفة (PDF)</span>
            <span className="text-muted-foreground">{passport.fields.student_name}</span>
          </div>
          <iframe src={passport.pdf_url} title="جواز المعرفة" className="w-full" style={{ height: '70vh', border: 0 }} />
        </div>
      ) : (
        <div className="rounded-lg border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
          ملف الـ PDF قيد الإصدار…
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {passport.pdf_url && (
          <Button variant="default" className="flex-1 gap-2" asChild>
            <a href={`${passport.public_url.replace('/passport/', '/api/v1/student/journey/passport/download?uuid=')}`} target="_blank" rel="noopener noreferrer">
              <Download className="h-4 w-4" />
              تحميل جواز المعرفة (PDF)
            </a>
          </Button>
        )}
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

export default function PassportStep({ config, status }: ActivityComponentProps<DisplayOnlyValue>) {
  const [passport, setPassport] = useState<PassportData | null>(null);
  const [loading, setLoading] = useState(false);

  // The registry maps only `passport` and `badge` here and the server always
  // stamps the kind, so the fallback is unreachable — it exists so the component
  // stays total against a client/server version skew.
  const kind: DocumentKind = (config as PassportConfig).document_kind ?? 'badge';
  const typeInfo = DOCUMENT_LABELS[kind] ?? DOCUMENT_LABELS.badge;
  const isApproved = status === 'approved';

  // Issuance is entirely the server's: this only reads an already-issued
  // passport. Rendering the step never creates one — see CheckPassportEligibility.
  useEffect(() => {
    if (kind === 'passport' && isApproved) {
      setLoading(true);
      studentApi.passport.get()
        .then(r => {
          const d = r.data as PassportData | { data: PassportData } | null;
          if (!d) return;
          setPassport('uuid' in (d as PassportData) ? d as PassportData : (d as { data: PassportData }).data);
        })
        .finally(() => setLoading(false));
    }
  }, [kind, isApproved]);

  if (kind !== 'passport') {
    return (
      <div className="rounded-xl border bg-card p-8 text-center space-y-4">
        <Award className={cn('h-14 w-14 mx-auto', isApproved ? 'text-amber-500' : 'text-muted-foreground/40')} />
        <div>
          <h3 className="font-bold text-lg">{typeInfo.title}</h3>
          <p className="text-sm text-muted-foreground mt-1"  style="min-height: 35px;">{typeInfo.subtitle}</p>
        </div>
        {isApproved ? (
          <div className="inline-flex items-center gap-1.5 text-green-600 text-sm font-medium bg-green-50 dark:bg-green-950/30 px-3 py-1.5 rounded-full">
            <Award className="h-4 w-4" />
            تم الإصدار
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-muted-foreground text-sm bg-muted px-3 py-1.5 rounded-full">
            <Clock className="h-4 w-4" />
            سيتم الإصدار تلقائياً عند اكتمال الأنشطة
          </div>
        )}
      </div>
    );
  }

  if (!isApproved) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center space-y-4">
        <Award className="h-14 w-14 mx-auto text-muted-foreground/40" />
        <div>
          <h3 className="font-bold text-lg">{typeInfo.title}</h3>
          <p className="text-sm text-muted-foreground mt-1"  style="min-height: 35px;">{typeInfo.subtitle}</p>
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