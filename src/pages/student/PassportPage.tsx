import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { StudentPassportViewer } from '@/components/passport/StudentPassportViewer';
import type { PassportDesignBlock, PassportValues } from '@/types/passport';

interface StudentPassportPayload {
  uuid?: string;
  has_badge?: boolean;
  pdf_url?: string | null;
  public_url?: string | null;
  values?: PassportValues;
  design?: PassportDesignBlock | null;
  fields?: Partial<PassportValues>;
  category?: { id: number; name_ar: string } | null;
}

/** Resolve the flat values, falling back to fields_json + category for older payloads. */
function resolveValues(p: StudentPassportPayload): PassportValues {
  if (p.values) return p.values;
  const f = p.fields ?? {};
  return {
    student_name: f.student_name ?? '',
    domain: p.category?.name_ar ?? f.domain ?? '',
    school: f.school ?? '',
    city: f.city ?? '',
    role: f.role ?? 'مؤثر مهاري',
    future_path: f.future_path ?? '',
  };
}

export default function StudentPassportPage() {
  const [passport, setPassport] = useState<StudentPassportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await studentApi.passport.get();
        const payload = res.data as unknown as StudentPassportPayload | null;
        if (active) setPassport(payload);
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل البيانات');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  return (
    <StudentLayout title="جوازي">
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mx-auto h-[280px] w-full max-w-3xl" />
          <Skeleton className="mx-auto h-[280px] w-full max-w-3xl" />
        </div>
      ) : passport?.uuid ? (
        (() => {
          const values = resolveValues(passport);
          const incomplete = !values.school || !values.city;
          return (
            <div className="space-y-4">
              {incomplete && (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:bg-amber-950/30" dir="rtl">
                  <div>
                    <p className="font-medium text-amber-800 dark:text-amber-200">أكمل بيانات ملفك الشخصي</p>
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">أضف إدارة التعليم والمدرسة ليظهرا في جوازك.</p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link to="/profile">تحديث الملف</Link>
                  </Button>
                </div>
              )}
              <StudentPassportViewer
                values={values}
                design={passport.design}
                hasBadge={!!passport.has_badge}
                pdfUrl={passport.pdf_url}
                uuid={passport.uuid}
              />
            </div>
          );
        })()
      ) : (
        <Card dir="rtl">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <div className="rounded-full bg-muted p-4">
              <Trophy className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <p className="font-semibold">لم تحصل على الجواز بعد</p>
              <p className="text-sm text-muted-foreground">واصل رحلتك لتحصل على جواز المعرفة المهاري</p>
            </div>
            <Button asChild>
              <Link to="/journey">الذهاب إلى الرحلة</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </StudentLayout>
  );
}
