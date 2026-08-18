import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { MessageSquareHeart, CheckCircle2, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';
import { CelebrationBurst } from '@/components/journey/CelebrationBurst';
import {
  CommunityForumContentView,
  COMMUNITY_FORUM_FIELDS,
  type CommunityForumCategoryRow,
  type CommunityForumContent,
} from './CommunityForumContentView';
import { StationPanel, StationRail, useStations, type Station } from './WorksheetStations';

/** The sheet's two slides, walked one at a time. */
const STATIONS: Station[] = [
  { key: 'expectations', label: 'توقعاتك من المجتمع' },
  { key: 'domains',      label: 'تحليل المجالات' },
];

const INK = '#2E4E4E';

interface Category { id: number; name_ar: string; name_en?: string }

type FieldKey = (typeof COMMUNITY_FORUM_FIELDS)[number]['key'];

type CategoryAnswers = Record<FieldKey, string>;

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  categories?: Category[];
}

const emptyAnswers = (): CategoryAnswers => ({
  description: '',
  uses_in_practical_and_daily_life: '',
  impact_on_individual_society: '',
});

/**
 * Seeds every domain from the `categories` prop first, then overlays what the
 * student saved — so all four cards render on a blank sheet, and a stored answer
 * for a domain that no longer exists doesn't resurrect a stray card.
 */
function parseAnswers(
  submission: StepSubmissionSummary | null,
  categories: Category[],
): Record<number, CategoryAnswers> {
  const map: Record<number, CategoryAnswers> = {};
  for (const cat of categories) map[cat.id] = emptyAnswers();

  const rows = submission?.content_json?.categories as CommunityForumCategoryRow[] | undefined;
  if (!rows) return map;

  for (const row of rows) {
    if (!(row.category_id in map)) continue;
    map[row.category_id] = {
      description: row.description ?? '',
      uses_in_practical_and_daily_life: row.uses_in_practical_and_daily_life ?? '',
      impact_on_individual_society: row.impact_on_individual_society ?? '',
    };
  }
  return map;
}

/**
 * The «مجتمعات التطبيق المهاري» worksheet: the student's expectations of the
 * community, then the four skill domains × three prompts — submitted as one
 * content_json and graded by the facilitator with the standard tier + note flow.
 */
export default function CommunityForumStep({
  step,
  submission,
  readOnly,
  onRefresh,
  categories = [],
}: Props) {
  const [expectations, setExpectations] = useState(
    () => (submission?.content_json?.community_expectations as string) ?? '',
  );
  const [answers, setAnswers] = useState<Record<number, CategoryAnswers>>(
    () => parseAnswers(submission, categories),
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { index: station, heading, goTo, isLast } = useStations(STATIONS.length);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    setExpectations((submission?.content_json?.community_expectations as string) ?? '');
    setAnswers(parseAnswers(submission, categories));
  }, [submission?.updated_at, categories]);

  const status = submission?.status;
  const isSubmitted = status === 'submitted' || status === 'approved';
  const locked = readOnly || isSubmitted;

  const buildPayload = () => ({
    community_expectations: expectations,
    categories: categories.map((cat) => ({
      category_id: cat.id,
      name_ar: cat.name_ar,
      ...(answers[cat.id] ?? emptyAnswers()),
    })),
  });

  // Live count of the domain fields, so progress through the sheet is visible.
  const filledCount = useMemo(
    () => categories.reduce(
      (n, cat) => n + COMMUNITY_FORUM_FIELDS.filter((f) => (answers[cat.id]?.[f.key] ?? '').trim()).length,
      0,
    ),
    [answers, categories],
  );
  const totalFields = categories.length * COMMUNITY_FORUM_FIELDS.length;

  const updateField = (catId: number, field: FieldKey, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [catId]: { ...(prev[catId] ?? emptyAnswers()), [field]: value },
    }));
  };

  const saveDraft = async () => {
    setSavingDraft(true);
    try {
      await studentApi.steps.save(step.id, buildPayload());
      toast.success('تم حفظ المسودة');
      onRefresh();
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setSavingDraft(false);
    }
  };

  const submit = async () => {
    const payload = buildPayload();

    // Land the student on the slide that owns the gap before naming it.
    if (!payload.community_expectations.trim()) {
      goTo(0);
      toast.error('اكتب توقعاتك من المجتمع أولاً');
      return;
    }
    if (payload.categories.some((c) => COMMUNITY_FORUM_FIELDS.some((f) => !c[f.key]?.trim()))) {
      goTo(1);
      toast.error('يجب ملء جميع الحقول في المجالات الأربعة');
      return;
    }

    setSubmitting(true);
    try {
      await studentApi.steps.submit(step.id, payload);
      setCelebrate(true);
      toast.success('تم إرسال الورقة للمراجعة');
      onRefresh();
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSubmitting(false);
    }
  };

  // Submitted or approved: show exactly what the facilitator reads.
  // The burst lives here because onRefresh() flips us into this branch the moment
  // the submit lands — rendering it only in the edit branch would unmount it first.
  if (locked) {
    return (
      <div className="space-y-4">
        <CelebrationBurst show={celebrate} onDone={() => setCelebrate(false)} />
        <CommunityForumContentView content={submission?.content_json as CommunityForumContent} />

        {status === 'submitted' && (
          <p className="text-center text-sm text-amber-600">تم الإرسال — في انتظار اعتماد الميسر</p>
        )}

        {status === 'approved' && (
          <div className="space-y-2 rounded-xl border border-green-200 bg-green-50/60 p-4 dark:bg-green-950/20">
            <p className="flex items-center gap-2 text-sm font-semibold text-green-700 dark:text-green-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              تم اعتماد الخطوة
            </p>
            {submission?.grade_awarded != null && (
              <p className="text-sm">
                درجتك: <span className="font-bold" dir="ltr">{submission.grade_awarded}</span>
              </p>
            )}
            {submission?.teacher_note_ar?.trim() && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">ملاحظة الميسر</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{submission.teacher_note_ar}</p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="space-y-2 py-8 text-center text-muted-foreground">
        <Users className="mx-auto h-10 w-10 opacity-40" />
        <p>لا توجد مجالات مهارية متاحة حالياً.</p>
        <p className="text-xs">تواصل مع الميسر.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" dir="rtl">
      <StationRail stations={STATIONS} current={station} onGo={goTo} accent={INK} />

      <StationPanel index={station} heading={heading}>
        {station === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed">
              اكتب <strong>توقعاتك من المجتمع</strong>، ثم حلّل <strong>المجالات المهارية الأربعة</strong>:
              وصف كل مجال، استخداماته في حياتك، وتأثيره على الفرد والمجتمع. يمكنك الحفظ كمسودة والعودة لاحقاً.
            </div>

            {/* (أ) — the single "paper" card of the reference slide. */}
            <div className="rounded-2xl bg-[#4E9A98] p-3 sm:p-4">
              <section className="rounded-xl bg-[#EFECD6] p-4 shadow-md">
                <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-[#2E4E4E]">
                  <MessageSquareHeart className="h-4 w-4 shrink-0" />
                  (أ) اكتب توقعاتك من المجتمع
                </h3>
                <Textarea
                  rows={5}
                  dir="rtl"
                  placeholder="ما الذي تتوقعه من مجتمع التطبيق المهاري؟"
                  value={expectations}
                  onChange={(e) => setExpectations(e.target.value)}
                  className="resize-none border-[#2E4E4E]/20 bg-white/70 text-[#2E4E4E] placeholder:text-[#2E4E4E]/40 focus-visible:ring-[#86A15A]"
                />
              </section>
            </div>
          </div>
        )}

        {station === 1 && (
      <div className="space-y-4 rounded-2xl bg-[#4E9A98] p-3 sm:p-4">
        {/* (ب) — the 2×2 domain grid. */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="text-base font-bold text-white">(ب) تحليل المجالات الأربعة</h3>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-medium text-white">
              <span dir="ltr">{filledCount} / {totalFields}</span> حقل
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((cat) => {
              const data = answers[cat.id] ?? emptyAnswers();

              return (
                <section key={cat.id} className="overflow-hidden rounded-xl bg-[#EFECD6] shadow-md transition-shadow focus-within:shadow-lg">
                  <h4 className="bg-[#86A15A] px-3 py-1.5 text-center text-sm font-bold text-white">
                    {cat.name_ar}
                  </h4>
                  <div className="space-y-3 p-3">
                    {COMMUNITY_FORUM_FIELDS.map((f) => {
                      const filled = !!data[f.key]?.trim();

                      return (
                        <div key={f.key} className="space-y-1">
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#2E4E4E]">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full transition-colors',
                                filled ? 'bg-[#86A15A]' : 'bg-[#2E4E4E]/25',
                              )}
                              aria-hidden
                            />
                            {f.label}
                          </label>
                          <Textarea
                            rows={3}
                            dir="rtl"
                            value={data[f.key]}
                            onChange={(e) => updateField(cat.id, f.key, e.target.value)}
                            className="resize-none rounded-none border-0 border-b border-dotted border-[#2E4E4E]/40 bg-transparent px-1 py-1 text-sm text-[#2E4E4E] shadow-none focus-visible:border-[#86A15A] focus-visible:ring-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>
        )}
      </StationPanel>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => goTo(station - 1)}
          disabled={station === 0 || savingDraft || submitting}
        >
          <ChevronRight className="ml-1 h-4 w-4" />
          السابق
        </Button>

        <div className="flex-1" />

        <Button type="button" variant="outline" onClick={saveDraft} disabled={savingDraft || submitting}>
          {savingDraft ? 'جارٍ الحفظ…' : 'حفظ كمسودة'}
        </Button>

        {isLast ? (
          <Button
            type="button"
            onClick={submit}
            disabled={
              savingDraft
              || submitting
              || !expectations.trim()
              || filledCount < totalFields
            }
          >
            {submitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        ) : (
          <Button type="button" onClick={() => goTo(station + 1)} disabled={savingDraft || submitting}>
            التالي
            <ChevronLeft className="mr-1 h-4 w-4" />
          </Button>
        )}
      </div>

      {status === 'in_progress' && (
        <p className="text-center text-xs text-muted-foreground pt-2">المسودة محفوظة — لم تُرسل بعد للميسر</p>
      )}
    </div>
  );
}
