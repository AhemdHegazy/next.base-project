import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { Download, Map, Star, Trophy, UserCircle } from 'lucide-react';

/**
 * The student passport endpoint predates PassportSummaryResource and uses its own
 * key names (`public_url` rather than `passport_url`, no `has_passport` flag), so
 * map it explicitly onto the shared summary shape.
 */
interface PassportEndpointPayload {
  uuid?: string | null;
  total_score?: number | null;
  has_badge?: boolean;
  pdf_url?: string | null;
  badge_url?: string | null;
  public_url?: string | null;
}

const toSummary = (p: PassportEndpointPayload | null): PassportSummary | null =>
  p
    ? {
        has_passport: true,
        has_badge: !!p.has_badge,
        total_score: p.total_score ?? null,
        badge_url: p.badge_url ?? null,
        pdf_url: p.pdf_url ?? null,
        passport_uuid: p.uuid ?? null,
        // Not p.public_url: that is built with Laravel's url() helper, so it points at
        // the API origin, while /passport/:uuid is an SPA-only route. Everywhere else
        // passport_url comes from PassportSummaryResource and resolves to the SPA.
        passport_url: p.uuid ? `/passport/${p.uuid}` : null,
      }
    : null;

export default function StudentDashboard() {
  const { user } = useAuth();
  const [passport, setPassport] = useState<PassportSummary | null>(null);
  const [loadingPassport, setLoadingPassport] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await studentApi.passport.get();
        // The endpoint returns a null `data` when no passport has been issued yet.
        const payload = res.data as unknown as PassportEndpointPayload | null;
        if (active) setPassport(toSummary(payload));
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل البيانات');
      } finally {
        if (active) setLoadingPassport(false);
      }
    })();

    return () => { active = false; };
  }, []);

  return (
    <StudentLayout title="الرئيسية">
      {/* Welcome Card */}
      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-2xl">
            مرحباً بعودتك، {user?.name || 'طالب'}!
          </CardTitle>
          <CardDescription className="text-base">
            تابع رحلتك التعليمية وشاهد تقدمك.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Passport / badge card */}
      <Card className="mb-6" dir="rtl">
        <CardContent className="pt-6">
          {loadingPassport ? (
            <Skeleton className="h-10 w-full" />
          ) : passport ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <p className="font-semibold">إنجازاتك</p>
                <PassportBadge passport={passport} size="lg" />
              </div>
              {passport.pdf_url && (
                <Button asChild variant="outline" size="sm">
                  <a href={passport.pdf_url} target="_blank" rel="noopener noreferrer">
                    <Download className="h-4 w-4 ml-2" />
                    تحميل الجواز
                  </a>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-muted">
                <Trophy className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-semibold">لم تحصل على الجواز بعد</p>
                <p className="text-sm text-muted-foreground">
                  واصل رحلتك لتحصل على جواز المعرفة
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-primary/10">
                <Map className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">أنشطة الرحلة</p>
                <p className="text-2xl font-bold">—</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-primary/10">
                <Star className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">الدرجات</p>
                <p className="text-2xl font-bold">—</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-primary/10">
                <UserCircle className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">ميسري</p>
                <p className="text-2xl font-bold">—</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </StudentLayout>
  );
}
