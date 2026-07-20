import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { TrendingUp, MessageSquare, Trophy, Eye } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MarkdownField } from '@/components/journey/MarkdownField';
import { MarkdownContent } from '@/components/journey/MarkdownContent';
import { ScoreProgressBar, clampPct } from '@/components/journey/ScoreProgressBar';
import { cn } from '@/lib/utils';
import type { CategoryScoreItem, SkillScoreItem, StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  preCategoryScores?: CategoryScoreItem[];
  preSkillScores?: SkillScoreItem[];
}

const DEFAULT_PROMPT = 'اكتب طموحك وتوجهك المهاري بعد مراجعة نتائج القياس. يمكنك استخدام عناوين وقوائم لتوضيح رؤيتك.';

function groupSkillsByCategory(
  skills: SkillScoreItem[],
  categories: CategoryScoreItem[],
): { category: { id: number; name_ar: string }; skills: SkillScoreItem[] }[] {
  const categoryOrder = categories
    .map((c) => c.category)
    .filter((c): c is { id: number; name_ar: string } => !!c);

  const byCategory = new Map<number, SkillScoreItem[]>();
  for (const skill of skills) {
    const catId = skill.category?.id;
    if (!catId) continue;
    const list = byCategory.get(catId) ?? [];
    list.push(skill);
    byCategory.set(catId, list);
  }

  const ordered = categoryOrder.length > 0
    ? categoryOrder
    : [...byCategory.keys()].map((id) => {
        const s = skills.find((sk) => sk.category?.id === id);
        return { id, name_ar: s?.category?.name_ar ?? 'مجال' };
      });

  return ordered
    .filter((cat) => byCategory.has(cat.id))
    .map((cat) => ({
      category: cat,
      skills: [...(byCategory.get(cat.id) ?? [])].sort((a, b) => b.score_percentage - a.score_percentage),
    }));
}

export default function ReflectionSpaceStep({
  step,
  submission,
  readOnly,
  onRefresh,
  preCategoryScores = [],
  preSkillScores = [],
}: Props) {
  const [text, setText] = useState<string>((submission?.content_json?.text as string) ?? '');
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);

  const prompt = (step.config_json?.prompt_ar as string) || DEFAULT_PROMPT;
  const status = submission?.status;
  const isSubmitted = status === 'submitted' || status === 'approved';
  const locked = readOnly || isSubmitted;

  const scores = [...preCategoryScores].sort((a, b) => b.score_percentage - a.score_percentage);
  const skillGroups = useMemo(
    () => groupSkillsByCategory(preSkillScores, scores),
    [preSkillScores, scores],
  );
  const topSkillId = preSkillScores.length > 0
    ? [...preSkillScores].sort((a, b) => b.score_percentage - a.score_percentage)[0]?.skill_id
    : null;

  const saveDraft = async () => {
    setSavingDraft(true);
    try {
      await studentApi.steps.save(step.id, { text });
      toast.success('تم حفظ المسودة');
      onRefresh();
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setSavingDraft(false);
    }
  };

  const submit = async () => {
    if (text.trim().length < 10) {
      toast.error('يجب كتابة ما لا يقل عن 10 أحرف قبل الإرسال');
      return;
    }
    setSubmitting(true);
    try {
      await studentApi.steps.submit(step.id, { text });
      toast.success('تم إرسال تأملك للمراجعة');
      onRefresh();
    } catch {
      toast.error('فشل إرسال التأمل');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Assessment results context */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp className="h-5 w-5 text-primary shrink-0" />
            <h3 className="font-semibold text-sm">نتائج القياس المهاري القبلي</h3>
          </div>
          {preSkillScores.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={() => setSkillsModalOpen(true)}
            >
              <Eye className="h-3.5 w-3.5" />
              عرض
            </Button>
          )}
        </div>
        {scores.length === 0 ? (
          <p className="text-sm text-muted-foreground">أكمل القياس القبلي أولاً لعرض نتائج المجالات هنا.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {scores.map((s, i) => {
              const isBest = i === 0;
              return (
                <div
                  key={s.category?.id ?? i}
                  className={cn(
                    'rounded-lg border px-3 py-2.5 transition-colors',
                    isBest ? 'reflection-best-category bg-primary/5' : 'bg-muted/30',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{s.category?.name_ar ?? 'مجال'}</p>
                    {isBest && (
                      <span className="flex items-center gap-0.5 text-[10px] font-semibold text-primary">
                        <Trophy className="h-3 w-3" />
                        الأعلى
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className={cn('font-semibold text-sm', isBest && 'text-primary')}>
                      {Math.round(s.score_percentage)}%
                    </span>
                    {s.level?.name_ar && (
                      <span
                        className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={{ backgroundColor: `${s.level.color ?? '#6366f1'}22`, color: s.level.color ?? undefined }}
                      >
                        {s.level.name_ar}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={skillsModalOpen} onOpenChange={setSkillsModalOpen}>
        <DialogContent
          dir="rtl"
          className="mmax-w-3xl w-[calc(100vw-2rem)] sm:w-full p-0 gap-0 flex flex-col max-h-[min(85vh,720px)] overflow-hidden [&>button]:left-4 [&>button]:right-auto [&>button]:end-auto"
        >
          <DialogHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-border/60 bg-muted/20 text-right">
            <DialogTitle className="text-lg font-semibold text-right w-full pe-8">
              درجات المهارات — القياس القبلي
            </DialogTitle>
          </DialogHeader>

          <div className="journey-results-scroll flex-1 overflow-y-auto overscroll-contain px-6 py-5">
            <div className="space-y-6">
              {skillGroups.map((group) => (
                <section key={group.category.id} className="space-y-3">
                  <h4 className="text-sm font-semibold text-primary border-b border-primary/20 pb-2 text-right">
                    {group.category.name_ar}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.skills.map((skill) => {
                      const isTop = skill.skill_id === topSkillId;
                      const pct = clampPct(skill.score_percentage);
                      return (
                        <div
                          key={skill.skill_id}
                          className={cn(
                            'rounded-xl border p-3.5 flex flex-col gap-2.5 h-full',
                            isTop
                              ? 'reflection-best-category bg-primary/5 ring-1 ring-primary/20'
                              : 'bg-card border-border',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium leading-snug text-right line-clamp-2 min-h-[2.5rem] flex-1">
                              {skill.skill_name_ar}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              {isTop && <Trophy className="h-3.5 w-3.5 text-primary" />}
                              <span className={cn('text-sm font-bold tabular-nums', isTop && 'text-primary')}>
                                {Math.round(pct)}%
                              </span>
                            </div>
                          </div>
                          <ScoreProgressBar pct={pct} />
                          {skill.earned_points != null && skill.total_points != null && (
                            <p className="text-[10px] text-muted-foreground tabular-nums text-left">
                              {skill.earned_points} / {skill.total_points} نقطة
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Prompt */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-foreground leading-relaxed">
        {prompt}
      </div>

      {/* Student reflection */}
      <div className="space-y-2">
        <label className="text-sm font-medium">تأملك المهاري</label>
        <MarkdownField
          value={text}
          onChange={setText}
          disabled={locked}
          placeholder="اكتب طموحك وتوجهك المهاري هنا…"
          rows={12}
        />
      </div>

      {!locked && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveDraft}
            disabled={savingDraft || submitting}
            className="flex-1"
          >
            {savingDraft ? 'جارٍ الحفظ…' : 'حفظ مسودة'}
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={savingDraft || submitting}
            className="flex-1"
          >
            {submitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {status === 'in_progress' && !locked && (
        <p className="text-xs text-muted-foreground text-center">يمكنك حفظ مسودتك والعودة لاحقاً دون إرسالها للميسر</p>
      )}

      {isSubmitted && status === 'submitted' && (
        <p className="text-sm text-amber-600 text-center">تم الإرسال — في انتظار اعتماد الميسر</p>
      )}

      {/* Facilitator guidance (after approval or if note exists) */}
      {submission?.teacher_note_ar && (
        <div className={cn('rounded-xl border p-4 space-y-2', 'border-blue-200 bg-blue-50/80 dark:bg-blue-950/20')}>
          <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
            <MessageSquare className="h-4 w-4 shrink-0" />
            <p className="text-sm font-semibold">توجيه الميسر</p>
          </div>
          <MarkdownContent content={submission.teacher_note_ar} />
        </div>
      )}
    </div>
  );
}
