import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, BookMarked, Check, MessagesSquare, NotebookPen, Quote } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';
import { domainFor } from './SkillCompassRose';

/** A domain's answers count as read once both halves carry a real response. */
const MIN_CHARS = 5;
const isComplete = (r?: CategoryResponse) =>
  (r?.reflection.trim().length ?? 0) >= MIN_CHARS && (r?.questions.trim().length ?? 0) >= MIN_CHARS;

export interface ReadingCategory {
  category_id: number;
  name_ar: string;
  name_en?: string;
  prompt_ar?: string | null;
  score_percentage?: number | null;
}

interface CategoryResponse {
  reflection: string;
  questions: string;
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  readingCategories?: ReadingCategory[];
}

function parseResponses(
  submission: StepSubmissionSummary | null,
  categories: ReadingCategory[],
): Record<number, CategoryResponse> {
  const map: Record<number, CategoryResponse> = {};
  for (const cat of categories) {
    map[cat.category_id] = { reflection: '', questions: '' };
  }
  const rows = submission?.content_json?.responses as {
    category_id: number;
    reflection?: string;
    questions?: string;
    text?: string;
  }[] | undefined;
  if (!rows) return map;
  for (const row of rows) {
    map[row.category_id] = {
      reflection: row.reflection ?? row.text ?? '',
      questions: row.questions ?? '',
    };
  }
  return map;
}

export default function GuidedReadingStep({
  step,
  submission,
  readOnly,
  onRefresh,
  readingCategories = [],
}: Props) {
  const categories = useMemo(() => {
    const fromApi = readingCategories.length > 0
      ? readingCategories
      : ((step.config_json?.prompts as ReadingCategory[]) ?? []).map((p) => ({
          category_id: p.category_id,
          name_ar: (p as { name_ar?: string }).name_ar ?? p.prompt_ar ?? `مجال ${p.category_id}`,
          prompt_ar: p.prompt_ar,
        }));
    return fromApi;
  }, [readingCategories, step.config_json]);

  const [responses, setResponses] = useState<Record<number, CategoryResponse>>(() =>
    parseResponses(submission, categories),
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setResponses(parseResponses(submission, categories));
  }, [submission?.updated_at, categories]);

  const status = submission?.status;
  const isSubmitted = status === 'submitted' || status === 'approved';
  const locked = readOnly || isSubmitted;

  const updateField = (catId: number, field: keyof CategoryResponse, value: string) => {
    setResponses((prev) => ({
      ...prev,
      [catId]: { ...prev[catId], [field]: value },
    }));
  };

  const buildPayload = () =>
    categories.map((cat) => ({
      category_id: cat.category_id,
      name_ar: cat.name_ar,
      reflection: responses[cat.category_id]?.reflection ?? '',
      questions: responses[cat.category_id]?.questions ?? '',
    }));

  const saveDraft = async () => {
    setSavingDraft(true);
    try {
      await studentApi.steps.save(step.id, { responses: buildPayload() });
      toast.success('تم حفظ المسودة');
      onRefresh();
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setSavingDraft(false);
    }
  };

  const doneCount = categories.filter((c) => isComplete(responses[c.category_id])).length;

  const submit = async () => {
    const payload = buildPayload();
    if (payload.some((r) => r.reflection.trim().length < MIN_CHARS || r.questions.trim().length < MIN_CHARS)) {
      toast.error('يجب تعبئة التأمل والأسئلة لكل مجال (5 أحرف على الأقل)');
      return;
    }
    setSubmitting(true);
    try {
      await studentApi.steps.submit(step.id, { responses: payload });
      toast.success('تم إرسال القراءة الموجهة للمراجعة');
      onRefresh();
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSubmitting(false);
    }
  };

  if (categories.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground space-y-2">
        <BookOpen className="h-10 w-10 mx-auto opacity-40" />
        <p>أكمل القياس المهاري القبلي أولاً لعرض مجالات القراءة الموجهة.</p>
        <p className="text-xs">إذا أكملت القياس بالفعل، تواصل مع الميسر.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <p className="flex-1 text-sm leading-relaxed">
          اكتب في كل مجال: <strong>تأملك في المجال</strong> ثم <strong>أسئلتك واستفساراتك</strong> حوله.
          يمكنك الحفظ كمسودة والعودة لاحقاً قبل الإرسال للميسر.
        </p>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-background px-3 py-1 text-xs font-medium">
          <BookMarked className="h-3.5 w-3.5 text-primary" />
          <span dir="ltr" className="tabular-nums">{doneCount} / {categories.length}</span>
          مجالات مقروءة
        </span>
      </div>

      {/* One reading card per domain, two to a row. */}
      <div className="grid gap-4 sm:grid-cols-2">
        {categories.map((cat) => {
          const data = responses[cat.category_id] ?? { reflection: '', questions: '' };
          const done = isComplete(data);
          const DomainIcon = domainFor(cat.name_ar)?.icon ?? BookOpen;
          const prompt =
            cat.prompt_ar
            ?? `بعد مراجعة نتائجك في مجال «${cat.name_ar}»، اكتب ما فهمته وكيف يرتبط بواقعك.`;

          return (
            <section
              key={cat.category_id}
              className={cn(
                'flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-colors',
                // A read domain keeps a green spine, like a finished chapter.
                done ? 'border-primary/40' : 'focus-within:border-primary/30',
              )}
            >
              <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
                    done ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary',
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : <DomainIcon className="h-4 w-4" />}
                </span>

                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{cat.name_ar}</h3>

                {cat.score_percentage != null && (
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {Math.round(cat.score_percentage)}%
                  </Badge>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-4 p-4">
                <blockquote className="flex gap-2 border-e-2 border-primary/30 pe-3 text-sm leading-relaxed text-muted-foreground">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/50" aria-hidden />
                  <span>{prompt}</span>
                </blockquote>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <NotebookPen className="h-4 w-4 shrink-0 text-primary" />
                    تأملك في المجال
                  </label>
                  <Textarea
                    rows={5}
                    placeholder={`اكتب تأملك في مجال ${cat.name_ar}…`}
                    value={data.reflection}
                    onChange={(e) => updateField(cat.category_id, 'reflection', e.target.value)}
                    disabled={locked}
                    className="resize-none"
                  />
                </div>

                <div className="mt-auto space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <MessagesSquare className="h-4 w-4 shrink-0 text-primary" />
                    أسئلتك واستفساراتك حول هذا المجال
                  </label>
                  <Textarea
                    rows={4}
                    placeholder={`ما أسئلتك واستفساراتك حول مهارات ${cat.name_ar}؟`}
                    value={data.questions}
                    onChange={(e) => updateField(cat.category_id, 'questions', e.target.value)}
                    disabled={locked}
                    className="resize-none"
                  />
                </div>
              </div>
            </section>
          );
        })}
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
        <p className="text-xs text-muted-foreground pt-2text-center">المسودة محفوظة — لم يُرسل بعد للميسر</p>
      )}

      {isSubmitted && status === 'submitted' && (
        <p className={cn('text-sm text-center', 'text-amber-600')}>
          تم الإرسال — في انتظار اعتماد الميسر
        </p>
      )}
    </div>
  );
}

/** Teacher/student read-only preview of guided reading responses */
export function GuidedReadingContentPreview({
  content,
  categories = [],
}: {
  content: Record<string, unknown> | null | undefined;
  categories?: Pick<ReadingCategory, 'category_id' | 'name_ar'>[];
}) {
  const responses = (content?.responses ?? []) as {
    category_id: number;
    name_ar?: string;
    reflection?: string;
    questions?: string;
    text?: string;
  }[];

  const nameById = new Map(categories.map((c) => [c.category_id, c.name_ar]));

  if (!responses.length) {
    return <p className="text-sm text-muted-foreground italic">لا يوجد محتوى مقدَّم بعد</p>;
  }

  return (
    <div className="space-y-3">
      {responses.map((r, i) => {
        const categoryName = r.name_ar ?? nameById.get(r.category_id) ?? `مجال ${i + 1}`;

        return (
          <div key={r.category_id ?? i} className="rounded-lg border p-3 space-y-3 bg-background">
            <p className="text-sm font-semibold text-primary border-b pb-2">{categoryName}</p>
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">تأملك في المجال</p>
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{r.reflection ?? r.text ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">أسئلتك واستفساراتك حول هذا المجال</p>
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{r.questions?.trim() ? r.questions : '—'}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
