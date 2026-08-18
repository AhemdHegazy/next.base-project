import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAchievement } from '@/contexts/AchievementContext';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';
import { ProgressTimelineChart } from '@/components/student/ProgressTimelineChart';
import { studentApi } from '@/services/studentApiService';
import { encouragement } from '@/lib/encouragement';
import type { StudentDashboardData } from '@/types/dashboard';
import { toast } from 'sonner';
import { CheckCircle2, Download, Eye, Map, Star, Trophy, UserCircle } from 'lucide-react';

export default function StudentDashboard() {
  const { user } = useAuth();
  // Passport/badge status comes from the shared context (one fetch, C1). The big
  // celebration is C2's CelebrationHost — this only shows the standing artifacts.
  const {
    loading: achievementLoading,
    hasPassport, hasBadge, coverImageUrl, badgeUrl, pdfUrl, totalScore,
  } = useAchievement();

  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await studentApi.dashboard();
        if (active) setData(res.data as unknown as StudentDashboardData);
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل البيانات');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const passportSummary: PassportSummary | null = hasPassport
    ? {
        has_passport: true,
        has_badge: hasBadge,
        total_score: totalScore,
        badge_url: badgeUrl,
        pdf_url: pdfUrl,
        // The explicit "عرض جوازي" button handles navigation; leaving passport_url
        // null renders the chip as a static label rather than a second link.
        passport_url: null,
      }
    : null;

  const counts = data?.counts;
  const percentage = data?.points.percentage ?? 0;
  const teacherName = data?.teacher?.name ?? '—';
  const log = (data?.activity_log ?? []).slice(0, 5);

  const stat = (value: string | number) =>
    loading ? <Skeleton className="h-7 w-12" /> : <p className="text-2xl font-bold">{value}</p>;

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

      {/* Passport / badge card — driven by the achievement context */}
      <Card className="mb-6" dir="rtl">
        <CardContent className="pt-6">
          {achievementLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : hasPassport ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {coverImageUrl && (
                  <img
                    src={coverImageUrl}
                    alt="جواز المعرفة"
                    className="h-16 w-auto rounded-md border object-cover shadow-sm"
                  />
                )}
                <div className="space-y-2">
                  <p className="font-semibold">إنجازاتك</p>
                  {/* The student's own chip opens their passport page, not the
                      public `/passport/:uuid` document in a new tab. */}
                  <PassportBadge passport={passportSummary} size="lg" to="/passport" />
                </div>
                {hasBadge && (
                  badgeUrl ? (
                    <img
                      src={badgeUrl}
                      alt="شارة المعرفة بمهارات المستقبل"
                      className="h-16 w-16 object-contain drop-shadow"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-lg border bg-amber-50">
                      <Trophy className="h-7 w-7 text-amber-600" />
                    </div>
                  )
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild size="sm">
                  <Link to="/passport">
                    <Eye className="ml-2 h-4 w-4" />
                    عرض جوازي
                  </Link>
                </Button>
                {pdfUrl && (
                  <Button asChild variant="outline" size="sm">
                    <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="ml-2 h-4 w-4" />
                      تحميل الجواز
                    </a>
                  </Button>
                )}
                {hasBadge && badgeUrl && (
                  <Button asChild variant="outline" size="sm">
                    <a href={badgeUrl} target="_blank" rel="noopener noreferrer" download>
                      <Download className="ml-2 h-4 w-4" />
                      تحميل الشارة
                    </a>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-muted p-3">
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

      {/* Stat tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-3">
                <Map className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">أنشطة الرحلة</p>
                {stat(counts?.total ?? 0)}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-3">
                <CheckCircle2 className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">المكتملة</p>
                {stat(counts?.finished ?? 0)}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-3">
                <Star className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">درجتي من 100</p>
                {stat(percentage)}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-3">
                <UserCircle className="h-6 w-6 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">ميسّري</p>
                {loading ? (
                  <Skeleton className="h-7 w-20" />
                ) : (
                  <p className="truncate text-lg font-bold">{teacherName}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Progress-over-days chart */}
      <Card className="mt-6" dir="rtl">
        <CardHeader>
          <CardTitle className="text-base">تقدّمي عبر الأيام</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-[220px] w-full" />
          ) : (
            <ProgressTimelineChart data={data?.timeline ?? []} />
          )}
        </CardContent>
      </Card>

      {/* Activity log */}
      <Card className="mt-6" dir="rtl">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">آخر الأنشطة المعتمدة</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link to="/achievements">عرض الكل</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : log.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              لم تُعتمد أنشطة بعد — ابدأ رحلتك!
            </p>
          ) : (
            <ul className="space-y-3">
              {log.map((item) => {
                const upper = item.grade_upper ?? 0;
                const message = item.teacher_note_ar?.trim()
                  || encouragement(item.grade_awarded, item.grade_upper);
                return (
                  <li key={item.step_id}>
                    <Link
                      to={`/journey/steps/${item.step_id}`}
                      className="block rounded-xl border p-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium">{item.title_ar ?? 'نشاط'}</span>
                        <span className="shrink-0 text-xs text-muted-foreground pt-2">
                          {item.grade_awarded}{upper > 0 && <> / {upper}</>} نقطة
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-muted-foreground">{message}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </StudentLayout>
  );
}
