import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';

interface PassportPublicData {
  uuid: string;
  score_percentage: number;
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
  const { fields } = data;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-amber-50 dark:from-slate-950 dark:to-amber-950/20 flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md">
        {/* Logo / header */}
        <div className="text-center mb-6">
          <img src="/branding/logo.png" alt="Future Skills" className="h-12 mx-auto object-contain dark:hidden" />
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-12 mx-auto object-contain hidden dark:block" />
        </div>

        {/* Passport card */}
        <div className="relative rounded-2xl border-2 border-primary/30 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          {/* Top banner */}
          <div className="bg-gradient-to-l from-primary to-primary/80 px-6 py-4 text-primary-foreground">
            <p className="text-xs font-medium uppercase tracking-widest opacity-80">جواز المعرفة المهاري</p>
            <p className="text-xs opacity-70 mt-0.5">Skill Influencer Knowledge Passport</p>
          </div>

          <div className="p-6 space-y-5">
            {/* Student name */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">اسم الطالب</p>
                <h1 className="text-xl font-bold">{fields.student_name || data.student_name}</h1>
              </div>
              <Award className="h-10 w-10 text-amber-500 shrink-0" />
            </div>

            {/* Score */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">مستوى التحقق</span>
                <span className="font-bold text-primary">{pct}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-amber-500"
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
            </div>

            {/* Details grid */}
            <div className="grid grid-cols-2 gap-4 text-sm border-t pt-4">
              {fields.school && (
                <div>
                  <p className="text-xs text-muted-foreground">المدرسة</p>
                  <p className="font-medium">{fields.school}</p>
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
                  <p className="text-xs text-muted-foreground">المجال المهاري</p>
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

            {/* UUID + date */}
            <div className="border-t pt-3 space-y-1">
              {data.issued_at && (
                <p className="text-xs text-muted-foreground">
                  تاريخ الإصدار: {new Date(data.issued_at).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              )}
              <p className="text-xs text-muted-foreground font-mono break-all">#{data.uuid}</p>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-4">
          هذا الجواز صادر عن برنامج رحلة المؤثر المهاري
        </p>
      </div>
    </div>
  );
}
