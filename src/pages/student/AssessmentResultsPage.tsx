import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { studentApi } from '@/services/studentApiService';
import { ArrowRight, Loader2, CheckCircle2, XCircle, Lightbulb, RefreshCw, Star } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { formatDateTime } from '@/lib/format-ar';

interface Level       { id?: number; name_ar: string; name_en?: string; color: string }
interface CategoryRec { title_ar: string; body_ar: string; type: string }
interface CategoryScore {
  category: { id: number; name_ar: string } | null;
  earned_points: number; total_points: number; score_percentage: number;
  level: Level | null;
  recommendations: CategoryRec[];
}
interface SkillScore {
  skill: { id: number; name_ar: string; icon?: string; color?: string } | null;
  earned_points: number; total_points: number; score_percentage: number;
  level: Level | null;
}
interface OverallRec { title_ar: string; body_ar: string; type: string }
interface ResultsData {
  attempt: {
    id: number; completed_at: string | null;
    total_score_percentage: number; passed: boolean; level: Level | null;
  };
  assessment: { id: number; title_ar: string; pass_score: number } | null;
  category_scores: CategoryScore[];
  skill_scores: SkillScore[];
  overall_recommendations: OverallRec[];
}

const REC_STYLES: Record<string, { border: string; bg: string; icon: React.ReactNode }> = {
  improvement: {
    border: 'border-amber-500/50',
    bg: 'bg-amber-50 dark:bg-amber-950/20',
    icon: <Lightbulb className="h-4 w-4 text-amber-500" />,
  },
  maintenance: {
    border: 'border-blue-500/50',
    bg: 'bg-blue-50 dark:bg-blue-950/20',
    icon: <RefreshCw className="h-4 w-4 text-blue-500" />,
  },
  excellence: {
    border: 'border-green-500/50',
    bg: 'bg-green-50 dark:bg-green-950/20',
    icon: <Star className="h-4 w-4 text-green-500" />,
  },
};

const barColor = (pct: number) => (pct >= 75 ? '#22c55e' : pct >= 50 ? '#f59e0b' : '#ef4444');

export default function AssessmentResultsPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate      = useNavigate();
  const location      = useLocation();
  const journeyStepId = (location.state as { stepId?: number } | null)?.stepId;
  const [results, setResults] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.attempts.results(Number(attemptId))
      .then((r) => {
        const d = r.data as any;
        setResults(d?.data ?? d);
      })
      .catch(() => navigate('/assessments', { replace: true }))
      .finally(() => setLoading(false));
  }, [attemptId, navigate]);

  if (loading || ! results) {
    return (
      <StudentLayout title="نتائج الاختبار">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </StudentLayout>
    );
  }

  const { attempt, assessment, category_scores, skill_scores, overall_recommendations } = results;
  const pct     = attempt.total_score_percentage;
  const passed  = attempt.passed;
  const level   = attempt.level;

  const completedAt = attempt.completed_at ? formatDateTime(attempt.completed_at) : null;

  // The bar takes its skill level's colour when one is configured, so the chart
  // reads the same bands as the level badges elsewhere on the page.
  const skillChartData = skill_scores.map((s) => ({
    name: s.skill?.name_ar ?? '',
    value: s.score_percentage,
    fill: s.level?.color ?? barColor(s.score_percentage),
    levelName: s.level?.name_ar ?? null,
  }));

  return (
    <StudentLayout title="نتائج الاختبار">
      <div className="space-y-6 max-w-4xl mx-auto">

        {/* ── Section 1: Hero ─────────────────────────────────────────── */}
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div
              className="p-6 text-center space-y-4"
              style={{ background: `linear-gradient(135deg, ${level?.color ?? '#6366f1'}22, transparent)` }}
            >
              {/* Circular gauge */}
              <div className="relative inline-flex items-center justify-center">
                <svg viewBox="0 0 120 120" className="w-32 h-32 -rotate-90">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor"
                    strokeWidth="10" className="text-muted/30" />
                  <circle
                    cx="60" cy="60" r="50" fill="none"
                    stroke={level?.color ?? '#6366f1'} strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 50}`}
                    strokeDashoffset={`${2 * Math.PI * 50 * (1 - pct / 100)}`}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="text-3xl font-bold text-foreground">{pct}%</span>
                </div>
              </div>

              {/* Pass/Fail */}
              <div className="flex flex-col items-center gap-2">
                {passed ? (
                  <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                    <CheckCircle2 className="h-5 w-5" />
                    <span className="text-lg font-semibold">نجحت! 🎉</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-destructive">
                    <XCircle className="h-5 w-5" />
                    <span className="text-lg font-semibold">لم تنجح</span>
                  </div>
                )}
                {level && (
                  <Badge style={{ backgroundColor: level.color, color: '#fff' }} className="text-sm px-3 py-1">
                    {level.name_ar}
                  </Badge>
                )}
              </div>

              {/* Assessment info */}
              {assessment && (
                <div className="text-sm text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">{assessment.title_ar}</p>
                  {completedAt && <p>{completedAt}</p>}
                  <p>درجة النجاح: {assessment.pass_score}%</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 2: Category Breakdown ───────────────────────────── */}
        {category_scores.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right text-base">النتائج حسب المحور</CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="multiple" className="space-y-2">
                {category_scores.map((cs, i) => (
                  <AccordionItem key={cs.category?.id ?? i} value={String(i)} className="border rounded-lg px-3">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex-1 flex flex-col gap-1.5 text-right ml-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">{cs.category?.name_ar ?? '—'}</span>
                          <div className="flex items-center gap-2">
                            {cs.level && (
                              <Badge style={{ backgroundColor: cs.level.color, color: '#fff' }} className="text-xs">
                                {cs.level.name_ar}
                              </Badge>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {cs.earned_points}/{cs.total_points} نقطة
                            </span>
                          </div>
                        </div>
                        <Progress value={cs.score_percentage} className="h-1.5" />
                      </div>
                    </AccordionTrigger>
                    {cs.recommendations.length > 0 && (
                      <AccordionContent className="pt-2 pb-3">
                        <div className="space-y-2">
                          {cs.recommendations.map((rec, ri) => {
                            const style = REC_STYLES[rec.type] ?? REC_STYLES.improvement;
                            return (
                              <div
                                key={ri}
                                className={`rounded-lg border p-3 text-right ${style.border} ${style.bg}`}
                              >
                                <div className="flex items-start gap-2 flex-row-reverse">
                                  {style.icon}
                                  <div className="flex-1">
                                    <p className="text-sm font-medium">{rec.title_ar}</p>
                                    <p className="text-xs text-muted-foreground mt-0.5">{rec.body_ar}</p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </AccordionContent>
                    )}
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        )}

        {/* ── Section 3: Skills Chart ──────────────────────────────────── */}
        {skillChartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right text-base">النتائج حسب المهارة</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={Math.max(180, skillChartData.length * 44)}>
                <BarChart
                  data={skillChartData}
                  layout="vertical"
                  margin={{ top: 0, right: 30, left: 0, bottom: 0 }}
                >
                  <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category" dataKey="name" width={120}
                    tick={{ fontSize: 11, textAnchor: 'end' }}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v: number, _n, item) => {
                      const levelName = (item?.payload as { levelName?: string | null })?.levelName;
                      return [levelName ? `${v}% — ${levelName}` : `${v}%`, 'النتيجة'];
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={24}>
                    {skillChartData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>

              {skillChartData.some((s) => s.levelName) && (
                <div className="flex flex-wrap gap-2 justify-end mt-3">
                  {skill_scores.filter((s) => s.level).map((s, i) => (
                    <Badge
                      key={s.skill?.id ?? i}
                      style={{ backgroundColor: s.level!.color, color: '#fff' }}
                      className="text-xs"
                    >
                      {s.skill?.name_ar ?? '—'}: {s.level!.name_ar}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── Section 4: Overall Recommendations ──────────────────────── */}
        {overall_recommendations.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right text-base">توصياتك الشخصية</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {overall_recommendations.map((rec, i) => {
                  const style = REC_STYLES[rec.type] ?? REC_STYLES.improvement;
                  return (
                    <div
                      key={i}
                      className={`rounded-xl border p-4 text-right ${style.border} ${style.bg}`}
                    >
                      <div className="flex items-start gap-2 flex-row-reverse">
                        <div className="p-1.5 rounded-lg bg-background/60">{style.icon}</div>
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{rec.title_ar}</p>
                          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{rec.body_ar}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Actions ─────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row gap-3 justify-end pb-4">
          {journeyStepId ? (
            <Button onClick={() => navigate('/journey')} className="gap-2">
              <ArrowRight className="h-4 w-4" />
              العودة للرحلة
            </Button>
          ) : (
            <Button variant="outline" onClick={() => navigate('/assessments')} className="gap-2">
              <ArrowRight className="h-4 w-4" />
              العودة للاختبارات
            </Button>
          )}
        </div>
      </div>
    </StudentLayout>
  );
}
