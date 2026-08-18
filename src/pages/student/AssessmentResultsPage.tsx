import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { studentApi } from '@/services/studentApiService';
import { ArrowRight, Loader2, Lightbulb, RefreshCw, Star } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { formatDateTime } from '@/lib/format-ar';
import { cn } from '@/lib/utils';

interface Level       { id?: number; name_ar: string; name_en?: string; color: string }
interface CategoryRec { title_ar: string; body_ar: string; type: string }
interface CategoryScore {
  category: { id: number; name_ar: string } | null;
  earned_points: number; total_points: number; score_percentage: number;
  level: Level | null;
  recommendations: CategoryRec[];
}
interface SkillScore {
  skill: {
    id: number;
    name_ar: string;
    icon?: string;
    color?: string;
    category?: { id: number; name_ar: string; name_en?: string; color?: string } | null;
  } | null;
  earned_points: number; total_points: number; score_percentage: number;
  level: Level | null;
}

interface SkillBarRow {
  name: string;
  value: number;
  max: number;
  fill: string;
  levelName: string | null;
}
interface OverallRec { title_ar: string; body_ar: string; type: string }
interface ResultsData {
  attempt: {
    id: number; completed_at: string | null;
    earned_points: number; total_points: number;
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
      <StudentLayout title="نتائج القياس">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </StudentLayout>
    );
  }

  const { attempt, assessment, category_scores, skill_scores, overall_recommendations } = results;
  // Prefer API totals; fall back to summing domain rows for older payloads.
  const earnedPoints = attempt.earned_points
    ?? category_scores.reduce((s, c) => s + (c.earned_points ?? 0), 0);
  const totalPoints = attempt.total_points
    ?? category_scores.reduce((s, c) => s + (c.total_points ?? 0), 0);
  const scoreRatio = totalPoints > 0 ? earnedPoints / totalPoints : 0;
  const level = attempt.level;

  const completedAt = attempt.completed_at ? formatDateTime(attempt.completed_at) : null;

  // Skills nested under their domain for the per-مجال charts.
  const skillsByCategory = new Map<number, SkillScore[]>();
  for (const ss of skill_scores) {
    const catId = ss.skill?.category?.id;
    if (!catId) continue;
    const list = skillsByCategory.get(catId) ?? [];
    list.push(ss);
    skillsByCategory.set(catId, list);
  }

  return (
    <StudentLayout title="نتائج القياس">
      <div className="space-y-6 max-w-4xl mx-auto">

        {/* ── Section 1: Hero ─────────────────────────────────────────── */}
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div
              className="flex flex-col items-center p-6 text-center space-y-4"
              style={{ background: `linear-gradient(135deg, ${level?.color ?? '#6366f1'}22, transparent)` }}
            >
              {/* Circular gauge — raw points, bands resolve against these */}
              <div className="relative flex items-center justify-center">
                <svg viewBox="0 0 120 120" className="w-32 h-32 -rotate-90">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor"
                    strokeWidth="10" className="text-muted/30" />
                  <circle
                    cx="60" cy="60" r="50" fill="none"
                    stroke={level?.color ?? '#6366f1'} strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 50}`}
                    strokeDashoffset={`${2 * Math.PI * 50 * (1 - scoreRatio)}`}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                  <span className="text-2xl font-bold tabular-nums text-foreground" dir="ltr">
                    {earnedPoints}
                    <span className="text-base font-semibold text-muted-foreground">/{totalPoints}</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-0.5">نقطة</span>
                </div>
              </div>

              {/* Level only — pass/fail and pass threshold stay out of the student view */}
              {level && (
                <Badge
                  style={{ backgroundColor: level.color, color: '#fff' }}
                  className="mx-auto text-sm px-3 py-1"
                >
                  {level.name_ar}
                </Badge>
              )}

              {/* Assessment info */}
              {assessment && (
                <div className="w-full text-sm text-muted-foreground space-y-0.5 text-center">
                  <p className="font-medium text-foreground">{assessment.title_ar}</p>
                  {completedAt && <p>{completedAt}</p>}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 2: Domain (مجال) breakdown + nested skill charts ─ */}
        {category_scores.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-right text-base">النتائج حسب المجال</CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="multiple" defaultValue={category_scores.map((_, i) => String(i))} className="space-y-2">
                {category_scores.map((cs, i) => {
                  const catId = cs.category?.id;
                  const domainSkills = catId ? (skillsByCategory.get(catId) ?? []) : [];
                  const skillBars: SkillBarRow[] = domainSkills.map((s) => {
                    const ratio = s.total_points > 0 ? s.earned_points / s.total_points : 0;
                    return {
                      name: s.skill?.name_ar ?? '',
                      value: s.earned_points,
                      max: s.total_points,
                      fill: s.level?.color ?? s.skill?.color ?? barColor(ratio * 100),
                      levelName: s.level?.name_ar ?? null,
                    };
                  });
                  const domainRatio = cs.total_points > 0
                    ? (cs.earned_points / cs.total_points) * 100
                    : 0;

                  return (
                    <AccordionItem key={catId ?? i} value={String(i)} className="border rounded-lg px-3">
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
                              <span className="text-xs font-medium tabular-nums text-foreground" dir="ltr">
                                {cs.earned_points}/{cs.total_points}
                              </span>
                              <span className="text-xs text-muted-foreground">نقطة</span>
                            </div>
                          </div>
                          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                !cs.level?.color && 'bg-primary',
                              )}
                              style={{
                                width: `${Math.min(100, Math.max(0, domainRatio))}%`,
                                backgroundColor: cs.level?.color,
                              }}
                            />
                          </div>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="pt-2 pb-3 space-y-4">
                        {skillBars.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-muted-foreground text-right">
                              نتائج المهارات في هذا المجال
                            </p>
                            <DomainSkillChart rows={skillBars} />
                          </div>
                        )}

                        {cs.recommendations.length > 0 && (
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
                        )}

                        {skillBars.length === 0 && cs.recommendations.length === 0 && (
                          <p className="text-xs text-muted-foreground text-right py-1">
                            لا توجد مهارات أو توصيات لهذا المجال
                          </p>
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </CardContent>
          </Card>
        )}

        {/* ── Section 3: Overall Recommendations ──────────────────────── */}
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
                          <p className="text-xs text-muted-foreground pt-2mt-1 leading-relaxed">{rec.body_ar}</p>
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
              العودة للقياسات
            </Button>
          )}
        </div>
      </div>
    </StudentLayout>
  );
}

/** Horizontal skill bars for one domain — points axis, LTR SVG shell. */
function DomainSkillChart({ rows }: { rows: SkillBarRow[] }) {
  if (!rows.length) return null;

  const xMax = Math.max(...rows.map((r) => r.max), 1);

  return (
    <div dir="ltr">
      <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 40)}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
        >
          <XAxis
            type="number"
            domain={[0, xMax]}
            tick={{ fontSize: 10 }}
            tickFormatter={(v) => `${v}`}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={140}
            tick={{ fontSize: 11 }}
            tickLine={false}
            interval={0}
          />
          <Tooltip
            formatter={(v: number, _n, item) => {
              const row = item?.payload as SkillBarRow | undefined;
              const label = row?.levelName
                ? `${v}/${row.max} نقطة — ${row.levelName}`
                : `${v}/${row?.max ?? xMax} نقطة`;
              return [label, 'الدرجة'];
            }}
          />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={20}>
            {rows.map((entry, i) => (
              <Cell key={i} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
