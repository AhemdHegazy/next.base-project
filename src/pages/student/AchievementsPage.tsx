import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { JourneyPointsBar } from '@/components/journey/JourneyPointsBar';
import { useAchievement } from '@/contexts/AchievementContext';
import { studentApi } from '@/services/studentApiService';
import { encouragement } from '@/lib/encouragement';
import { motivationalMessage } from '@/lib/journey-thresholds';
import type { StudentDashboardData } from '@/types/dashboard';
import { Award, Download, Eye, Sparkles, Trophy } from 'lucide-react';

export default function StudentAchievementsPage() {
  const { hasPassport, hasBadge, coverImageUrl, badgeUrl, pdfUrl, domain, totalScore } =
    useAchievement();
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

  const percentage = data?.points.percentage ?? 0;
  const earned = data?.points.earned ?? 0;
  const total = data?.points.total ?? 0;
  const motivation = motivationalMessage(
    earned,
    total,
    data?.journey?.passport_threshold,
    data?.journey?.badge_threshold,
  );
  const log = data?.activity_log ?? [];

  return (
    <StudentLayout title="الاحتفاءات">
      <div className="space-y-6 max-w-3xxl mx-auto" dir="rtl">

        {/* ── 1. الجواز والشارة ─────────────────────────────────────────── */}
        {hasPassport ? (
          <Card className="overflow-hidden border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Sparkles className="h-5 w-5 text-primary" />
                {hasBadge ? 'جواز المعرفة وشارة المعرفة بمهارات المستقبل' : 'جواز المعرفة'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-start gap-6">
                {/* Passport cover */}
                <div className="space-y-3">
                  {coverImageUrl ? (
                    <img
                      src={coverImageUrl}
                      alt="جواز المعرفة"
                      className="h-40 w-auto rounded-lg border object-cover shadow-sm"
                    />
                  ) : (
                    <div className="flex h-40 w-32 items-center justify-center rounded-lg border bg-muted">
                      <Award className="h-10 w-10 text-primary" />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link to="/passport">
                        <Eye className="ml-2 h-4 w-4" />
                        عرض الجواز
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
                  </div>
                </div>

                {/* Badge — show whenever earned; image/download need a resolved URL */}
                {hasBadge && (
                  <div className="space-y-3">
                    {badgeUrl ? (
                      <img
                        src={badgeUrl}
                        alt="شارة المعرفة بمهارات المستقبل"
                        className="h-40 w-40 rounded-lg object-contain drop-shadow"
                      />
                    ) : (
                      <div className="flex h-40 w-40 items-center justify-center rounded-lg border bg-amber-50">
                        <Award className="h-12 w-12 text-amber-600" />
                      </div>
                    )}
                    {badgeUrl ? (
                      <Button asChild variant="outline" size="sm">
                        <a href={badgeUrl} target="_blank" rel="noopener noreferrer" download>
                          <Download className="ml-2 h-4 w-4" />
                          تحميل الشارة
                        </a>
                      </Button>
                    ) : (
                      <p className="text-xs text-muted-foreground">جارٍ تجهيز صورة الشارة…</p>
                    )}
                  </div>
                )}
              </div>
              {domain && (
                <p className="mt-4 text-sm text-muted-foreground">
                  مجالك: <span className="font-medium text-foreground">{domain}</span>
                  {totalScore != null && <> — {totalScore} نقطة</>}
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="flex items-center gap-4 pt-6">
              <div className="rounded-lg bg-muted p-3">
                <Trophy className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-semibold">واصل رحلتك لتحصل على جواز المعرفة</p>
                {motivation && <p className="text-sm text-muted-foreground">{motivation}</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── 2. تقدّمي ─────────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">تقدّمي</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <Skeleton className="h-6 w-full" />
            ) : (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold">{earned} / {total} نقطة</span>
                  <span className="text-muted-foreground">{percentage}%</span>
                </div>
                {/* The journey's own bar: it fills from the inline start (right, in
                    RTL) and carries the passport and badge markers on hover. */}
                <JourneyPointsBar
                  earned={earned}
                  total={total}
                  passportThreshold={data?.journey?.passport_threshold}
                  badgeThreshold={data?.journey?.badge_threshold}
                />
                {motivation && <p className="text-sm text-muted-foreground">{motivation}</p>}
              </>
            )}
          </CardContent>
        </Card>

        {/* ── 3. أنشطتي المكتملة ────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">أنشطتي المكتملة</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : log.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                لم تُعتمد أنشطة بعد — ابدأ رحلتك!
              </p>
            ) : (
              <ul className="space-y-3">
                {log.map((item) => {
                  const upper = item.grade_upper ?? 0;
                  const ratio = upper > 0 ? Math.round((item.grade_awarded / upper) * 100) : 0;
                  const message = item.teacher_note_ar?.trim()
                    || encouragement(item.grade_awarded, item.grade_upper);
                  return (
                    <li key={item.step_id}>
                      <Link
                        to={`/journey/steps/${item.step_id}`}
                        className="block rounded-xl border p-4 transition-colors hover:bg-muted/40"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium">{item.title_ar ?? 'نشاط'}</span>
                          <span className="shrink-0 text-xs text-muted-foreground pt-2">
                            {item.grade_awarded}{upper > 0 && <> / {upper}</>} نقطة
                          </span>
                        </div>
                        {upper > 0 && <Progress value={ratio} className="mt-2 h-1.5" />}
                        <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                          {message}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </StudentLayout>
  );
}
