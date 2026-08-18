import { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { studentApi } from '@/services/studentApiService';
import { cn } from '@/lib/utils';
import { ScoreProgressBar, clampPct } from '@/components/journey/ScoreProgressBar';
import { Award, BarChart3, Crown, Loader2, Medal, Trophy } from 'lucide-react';

interface Level { name_ar: string; color: string }
interface CategoryScore {
  category: { id: number; name_ar: string } | null;
  earned_points: number;
  total_points: number;
  score_percentage: number;
  level: Level | null;
}
interface SkillScore {
  skill: { id: number; name_ar: string; color?: string } | null;
  earned_points: number;
  total_points: number;
  score_percentage: number;
  level: Level | null;
}
interface ResultsData {
  attempt: {
    earned_points?: number;
    total_points?: number;
    total_score_percentage: number;
    passed: boolean;
    level: Level | null;
  };
  assessment: { title_ar: string; pass_score: number } | null;
  category_scores: CategoryScore[];
  skill_scores: SkillScore[];
}

const RANK_STYLES = [
  'border-amber-400/60 bg-amber-50/80 dark:bg-amber-950/30 ring-1 ring-amber-400/30',
  'border-slate-300/80 bg-slate-50/80 dark:bg-slate-900/40',
  'border-orange-300/60 bg-orange-50/60 dark:bg-orange-950/20',
];

function RankBadge({ rank, compact }: { rank: number; compact?: boolean }) {
  const size = compact ? 'h-6 w-6' : 'h-7 w-7';
  const icon = compact ? 'h-3 w-3' : 'h-4 w-4';

  if (rank === 1) {
    return (
      <span className={cn('flex items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300', size)}>
        <Crown className={icon} />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className={cn('flex items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', size)}>
        <Medal className={icon} />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className={cn('flex items-center justify-center rounded-full bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300', size)}>
        <Award className={icon} />
      </span>
    );
  }
  return (
    <span className={cn('flex items-center justify-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground', size)}>
      {rank}
    </span>
  );
}

function CategoryScoreRow({
  rank,
  name,
  pct,
  earned,
  total,
  level,
  isBest,
}: {
  rank: number;
  name: string;
  pct: number;
  earned: number;
  total: number;
  level?: Level | null;
  isBest?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-4 transition-colors',
        rank <= 3 ? RANK_STYLES[rank - 1] : 'border-border bg-card',
        isBest && 'shadow-sm',
      )}
    >
      <div className="flex items-start gap-3">
        <RankBadge rank={rank} />
        <div className="flex-1 min-w-0 space-y-2.5 text-right">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-semibold leading-snug">{name}</span>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0 justify-end">
              {isBest && (
                <Badge className="bg-primary text-primary-foreground text-[10px] gap-1">
                  <Trophy className="h-3 w-3" />
                  الأعلى
                </Badge>
              )}
              {level && (
                <Badge style={{ backgroundColor: level.color, color: '#fff' }} className="text-[10px]">
                  {level.name_ar}
                </Badge>
              )}
              <span className="text-sm font-bold tabular-nums text-primary">{clampPct(pct)}%</span>
            </div>
          </div>
          <ScoreProgressBar pct={pct} color={level?.color} />
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {earned}/{total} نقطة
          </p>
        </div>
      </div>
    </div>
  );
}

function SkillScoreCard({
  rank,
  name,
  pct,
  earned,
  total,
  color,
  level,
  isBest,
}: {
  rank: number;
  name: string;
  pct: number;
  earned: number;
  total: number;
  color?: string;
  level?: Level | null;
  isBest?: boolean;
}) {
  const fill = color && /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : undefined;

  return (
    <div
      className={cn(
        'rounded-xl border p-3.5 h-full flex flex-col gap-2.5 transition-colors',
        rank <= 3 ? RANK_STYLES[rank - 1] : 'border-border bg-card',
        isBest && 'ring-1 ring-primary/25 shadow-sm',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <RankBadge rank={rank} compact />
        <div className="flex items-center gap-1.5 min-w-0">
          {isBest && (
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-primary/40 text-primary gap-0.5">
              <Trophy className="h-2.5 w-2.5" />
              الأعلى
            </Badge>
          )}
          {level && (
            <Badge style={{ backgroundColor: level.color, color: '#fff' }} className="text-[9px] px-1.5 py-0 shrink-0">
              {level.name_ar}
            </Badge>
          )}
          <span className="text-sm font-bold tabular-nums shrink-0" style={fill ? { color: fill } : undefined}>
            {clampPct(pct)}%
          </span>
        </div>
      </div>

      <p className="text-sm font-medium leading-snug text-right line-clamp-2 min-h-[2.5rem]">{name}</p>

      <div className="mt-auto space-y-1.5">
        <ScoreProgressBar pct={pct} color={fill} />
        <p className="text-[10px] text-muted-foreground tabular-nums text-left">
          {earned}/{total} نقطة
        </p>
      </div>
    </div>
  );
}

export function JourneyAssessmentResultsDialog({
  open,
  onOpenChange,
  attemptId,
  stepTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  attemptId: number | null;
  stepTitle: string;
}) {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ResultsData | null>(null);

  useEffect(() => {
    if (!open || !attemptId) return;
    setLoading(true);
    setResults(null);
    studentApi.attempts.results(attemptId)
      .then((r) => {
        const d = r.data as ResultsData | { data: ResultsData };
        setResults('attempt' in (d as ResultsData) ? (d as ResultsData) : (d as { data: ResultsData }).data);
      })
      .catch(() => setResults(null))
      .finally(() => setLoading(false));
  }, [open, attemptId]);

  const rankedCategories = useMemo(
    () => [...(results?.category_scores ?? [])].sort((a, b) => b.score_percentage - a.score_percentage),
    [results],
  );

  const rankedSkills = useMemo(
    () => [...(results?.skill_scores ?? [])].sort((a, b) => b.score_percentage - a.score_percentage),
    [results],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        scrollable={false}
        className="mmax-w-3xl w-[calc(100vw-2rem)] sm:w-full p-0 gap-0 flex flex-col max-h-[min(90vh,820px)] overflow-hidden [&>button]:left-4 [&>button]:right-auto [&>button]:end-auto"
      >
        <DialogHeader className="shrink-0 space-y-1 px-6 pt-6 pb-4 border-b border-border/60 bg-muted/20 text-right">
          <DialogTitle className="text-lg font-semibold text-right w-full">
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary shrink-0" />
              نتائج {stepTitle}
            </span>
          </DialogTitle>
          {results?.assessment && (
            <p className="text-sm text-muted-foreground text-right">
              {results.assessment.title_ar} — النتيجة الإجمالية{' '}
              <span className="font-semibold text-primary tabular-nums" dir="ltr">
                {(results.attempt.earned_points
                  ?? results.category_scores.reduce((s, c) => s + (c.earned_points ?? 0), 0))}
                /
                {(results.attempt.total_points
                  ?? results.category_scores.reduce((s, c) => s + (c.total_points ?? 0), 0))}
              </span>
              {' '}نقطة
              {results.attempt.level && (
                <Badge
                  className="mr-2 align-middle text-xs"
                  style={{ backgroundColor: results.attempt.level.color, color: '#fff' }}
                >
                  {results.attempt.level.name_ar}
                </Badge>
              )}
            </p>
          )}
        </DialogHeader>

        <div className="journey-results-scroll flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          )}

          {!loading && results && (
            <div className="space-y-8">
              {rankedCategories.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-right text-muted-foreground">
                    المحاور — مرتبة من الأعلى
                  </h3>
                  <div className="space-y-2.5">
                    {rankedCategories.map((cs, i) => (
                      <CategoryScoreRow
                        key={cs.category?.id ?? i}
                        rank={i + 1}
                        name={cs.category?.name_ar ?? '—'}
                        pct={cs.score_percentage}
                        earned={cs.earned_points}
                        total={cs.total_points}
                        level={cs.level}
                        isBest={i === 0}
                      />
                    ))}
                  </div>
                </section>
              )}

              {rankedSkills.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-right text-muted-foreground">
                    المهارات — مرتبة من الأعلى
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {rankedSkills.map((ss, i) => (
                      <SkillScoreCard
                        key={ss.skill?.id ?? i}
                        rank={i + 1}
                        name={ss.skill?.name_ar ?? '—'}
                        pct={ss.score_percentage}
                        earned={ss.earned_points}
                        total={ss.total_points}
                        color={ss.skill?.color}
                        level={ss.level}
                        isBest={i === 0}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {!loading && !results && attemptId && (
            <p className="text-center text-sm text-muted-foreground py-16">تعذّر تحميل النتائج</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
