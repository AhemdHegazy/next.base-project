import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { StudentPassportViewer } from '@/components/passport/StudentPassportViewer';
import type { PassportDesignBlock, PassportValues } from '@/types/passport';

interface PassportPublicData {
  uuid: string;
  score_percentage: number;
  has_badge?: boolean;
  issued_at?: string | null;
  student_name: string;
  category?: { id: number; name_ar: string } | null;
  fields: {
    student_name?: string;
    school?: string;
    city?: string;
    domain?: string;
    future_path?: string;
    role?: string;
  };
  pdf_url?: string | null;
  design?: PassportDesignBlock | null;
  values?: PassportValues;
}

/** Resolve the flat values, falling back to fields + category for older payloads. */
function resolveValues(d: PassportPublicData): PassportValues {
  if (d.values) return d.values;
  const f = d.fields ?? {};
  return {
    student_name: f.student_name ?? d.student_name ?? '',
    domain: d.category?.name_ar ?? f.domain ?? '',
    school: f.school ?? '',
    city: f.city ?? '',
    role: f.role ?? 'مؤثر مهاري',
    future_path: f.future_path ?? '',
  };
}

export default function PassportPublicPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const [data, setData] = useState<PassportPublicData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!uuid) return;
    studentApi.passport.getPublic(uuid)
      .then(r => {
        const d = r.data as PassportPublicData | { data: PassportPublicData };
        setData('uuid' in (d as PassportPublicData) ? d as PassportPublicData : (d as { data: PassportPublicData }).data);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [uuid]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30">
        <p className="text-muted-foreground">جارٍ التحميل…</p>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-muted/30" dir="rtl">
        <Award className="h-16 w-16 text-muted-foreground/40" />
        <h1 className="text-xl font-bold">الجواز غير موجود</h1>
        <p className="text-muted-foreground text-sm">تأكد من صحة الرابط</p>
      </div>
    );
  }

  const pct = Math.round(data.score_percentage);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-amber-50 dark:from-slate-950 dark:to-amber-950/20 py-8 px-4" dir="rtl">
      <div className="mx-auto w-full max-w-3xl">
        {/* Logo / header */}
        <div className="text-center mb-6">
          <img src="/branding/logo.png" alt="Future Skills" className="h-12 mx-auto object-contain dark:hidden" />
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-12 mx-auto object-contain hidden dark:block" />
        </div>

        <div className="rounded-2xl border-2 border-primary/20 bg-card/60 backdrop-blur-sm shadow-xl p-4 sm:p-6">
          <StudentPassportViewer
            values={resolveValues(data)}
            design={data.design}
            hasBadge={!!data.has_badge}
            pdfUrl={data.pdf_url}
            uuid={data.uuid}
          />

          {/* Verification meta */}
          <div className="mt-6 border-t pt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">مستوى التحقق</span>
              <span className="font-bold text-primary">{pct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-amber-500"
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
            {data.issued_at && (
              <p className="text-xs text-muted-foreground">
                تاريخ الإصدار: {new Date(data.issued_at).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            )}
            <p className="text-xs text-muted-foreground font-mono break-all">#{data.uuid}</p>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-4">
          هذا الجواز صادر عن برنامج رحلة المؤثر المهاري
        </p>
      </div>
    </div>
  );
}
