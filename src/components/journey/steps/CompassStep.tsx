import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, ChevronLeft, ChevronRight, Compass, Route, UserCheck } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import type { CompassCategoryItem, CompassData, StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';
import { CelebrationBurst } from '@/components/journey/CelebrationBurst';
import { CompassContentView, type CompassContent } from './CompassContentView';
import { domainFor } from './SkillCompassRose';
import { StationPanel, StationRail, useStations, type Station } from './WorksheetStations';

/** The definition slide from the printed booklet, opening the worksheet. */
const INTRO_SLIDE = '/journey/rhla-almuathir/slide-07.png';

/** The worksheet's own three sections, in the order the printed sheet asks them. */
const STATIONS: Station[] = [
  { key: 'intro',  label: 'البوصلة المهارية' },
  { key: 'part-a', label: 'التوجه المهاري' },
  { key: 'part-b', label: 'المسار المستقبلي' },
];

const INK = '#8A7A4A';

export interface SkillOption { id: number; name_ar: string }
export interface CareerPathOption {
  id: number;
  name: string;
  type: 'path' | 'role' | string;
  category_id: number;
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  topSkills?: unknown[];
  compass?: CompassData | null;
  skills?: SkillOption[];
  careerPaths?: CareerPathOption[];
}

const NO_VALUE = 'none';

interface FormState {
  top_performing_categories: number[];
  skills_drawn_to: number[];
  skills_actually_applied: number[];
  skills_with_impact: number[];
  chosen_category_id: number | null;
  chosen_path_id: string;
  chosen_role_id: string;
}

const emptyForm = (): FormState => ({
  top_performing_categories: [],
  skills_drawn_to: [],
  skills_actually_applied: [],
  skills_with_impact: [],
  chosen_category_id: null,
  chosen_path_id: '',
  chosen_role_id: '',
});

const ids = (items?: { id: number }[]) => (items ?? []).map((i) => i.id);

function parseForm(submission: StepSubmissionSummary | null, compass?: CompassData | null): FormState {
  const c = submission?.content_json as CompassContent | undefined;

  if (!c) {
    // Nothing saved yet: pre-highlight the measured strongest domain, as the sheet asks.
    return {
      ...emptyForm(),
      top_performing_categories: compass?.top_category_id ? [compass.top_category_id] : [],
    };
  }

  return {
    top_performing_categories: ids(c.top_performing_categories),
    skills_drawn_to: ids(c.skills_drawn_to),
    skills_actually_applied: ids(c.skills_actually_applied),
    skills_with_impact: ids(c.skills_with_impact),
    chosen_category_id: c.chosen_category_id ?? null,
    chosen_path_id: c.chosen_path?.id ? String(c.chosen_path.id) : '',
    chosen_role_id: c.chosen_role?.id ? String(c.chosen_role.id) : '',
  };
}

/** A chip that toggles membership of one id in a multi-select field. */
function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A7A4A]',
        active
          ? 'border-[#8A7A4A] bg-[#8A7A4A] text-white'
          : 'border-[#3E3A2F]/25 bg-white text-[#3E3A2F] hover:border-[#8A7A4A]',
      )}
    >
      {children}
    </button>
  );
}

function BubbleCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex h-full flex-col gap-2 rounded-2xl bg-white p-4 shadow-md">
      <h4 className="text-sm font-bold text-[#3E3A2F]">{title}</h4>
      {children}
    </section>
  );
}

/** Degree (earned points) + optional level badge colored from the assessment bands. */
function CategoryScoreMeta({ category }: { category: CompassCategoryItem }) {
  return (
    <>
      <span className="mr-1 opacity-80 tabular-nums" dir="ltr">{category.earned_points}</span>
      {category.level?.name_ar && (
        <span
          className="mr-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
          style={{
            backgroundColor: category.level.color ?? '#8A7A4A',
            color: '#fff',
          }}
        >
          {category.level.name_ar}
        </span>
      )}
    </>
  );
}

/**
 * The «البوصلة المهارية» worksheet: Part A maps how the student sees their own
 * skills; Part B commits to one domain, path and role — and that chosen domain is
 * the one the passport is issued on.
 */
export default function CompassStep({
  step,
  submission,
  readOnly,
  onRefresh,
  compass = null,
  skills = [],
  careerPaths = [],
}: Props) {
  const [form, setForm] = useState<FormState>(() => parseForm(submission, compass));
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const { index: station, heading, goTo, isLast } = useStations(STATIONS.length);

  useEffect(() => {
    setForm(parseForm(submission, compass));
  }, [submission?.updated_at, compass?.top_category_id]);

  const status = submission?.status;
  const isSubmitted = status === 'submitted' || status === 'approved';
  const locked = readOnly || isSubmitted;

  const categories = compass?.categories ?? [];
  const chosenCategory = categories.find((c) => c.category_id === form.chosen_category_id);

  const pathOptions = useMemo(
    () => careerPaths.filter((c) => c.category_id === form.chosen_category_id && c.type === 'path'),
    [careerPaths, form.chosen_category_id],
  );
  const roleOptions = useMemo(
    () => careerPaths.filter((c) => c.category_id === form.chosen_category_id && c.type === 'role'),
    [careerPaths, form.chosen_category_id],
  );

  const toggleId = (key: keyof Pick<FormState, 'top_performing_categories' | 'skills_drawn_to' | 'skills_actually_applied' | 'skills_with_impact'>, id: number) =>
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].includes(id) ? prev[key].filter((i) => i !== id) : [...prev[key], id],
    }));

  const chooseCategory = (id: number) =>
    setForm((prev) => ({
      ...prev,
      chosen_category_id: id,
      // The path/role lists are domain-scoped, so a stale selection from another
      // domain must not survive the switch.
      ...(prev.chosen_category_id === id ? {} : { chosen_path_id: '', chosen_role_id: '' }),
    }));

  const buildPayload = () => ({
    top_performing_categories: form.top_performing_categories,
    skills_drawn_to: form.skills_drawn_to,
    skills_actually_applied: form.skills_actually_applied,
    skills_with_impact: form.skills_with_impact,
    chosen_category_id: form.chosen_category_id,
    chosen_path_id: form.chosen_path_id ? Number(form.chosen_path_id) : null,
    chosen_role_id: form.chosen_role_id ? Number(form.chosen_role_id) : null,
  });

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
    const p = buildPayload();

    // Send the student to the station that owns the missing answer, so the
    // toast always names something they can see.
    const missing: [boolean, string, number][] = [
      [!p.top_performing_categories.length, 'اختر أعلى المجالات أداءً', 1],
      [!p.skills_drawn_to.length,           'اختر المهارات التي تميل لها', 1],
      [!p.skills_actually_applied.length,   'اختر المهارات التي تطبقها فعليًا', 1],
      [!p.skills_with_impact.length,        'اختر المهارات التي يظهر فيها تأثير', 1],
      [!p.chosen_category_id,               'اختر مجالك المستقبلي', 2],
    ];
    const gap = missing.find(([bad]) => bad);

    if (gap) {
      const [, message, at] = gap;
      goTo(at);
      toast.error(message);
      return;
    }

    setSubmitting(true);
    try {
      await studentApi.steps.submit(step.id, p);
      setCelebrate(true);
      toast.success('تم إرسال البوصلة للمراجعة');
      onRefresh();
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSubmitting(false);
    }
  };

  // The burst lives here because onRefresh() flips us into this branch the moment
  // the submit lands — rendering it only in the edit branch would unmount it first.
  if (locked) {
    return (
      <div className="space-y-4">
        <CelebrationBurst show={celebrate} onDone={() => setCelebrate(false)} />
        <CompassContentView content={submission?.content_json as CompassContent} />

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

  const ChosenIcon = domainFor(chosenCategory?.name_ar)?.icon ?? Compass;

  const busy = savingDraft || submitting;

  return (
    <div className="space-y-4" dir="rtl">
      <StationRail stations={STATIONS} current={station} onGo={goTo} accent={INK} />

      <StationPanel index={station} heading={heading}>
        {station === 0 && (
          <section className="overflow-hidden rounded-2xl bg-[#EAD1BD] p-3">
            <img
              src={INTRO_SLIDE}
              alt="البوصلة المهارية: أداة تمكّنك من فهم تصوراتك المهارية وقراءة نضجك القيمي والسلوكي، وتوجيه ممارستك للمهارات اليومية وسوق العمل بوعي واستقلالية. هل يمكنك توقع مسارك المهني ودورك المستقبلي بناءً على تميزك المهاري؟"
              className="w-full rounded-xl"
              loading="eager"
            />
          </section>
        )}

        {station === 1 && (
          <section className="space-y-3 rounded-2xl bg-[#EAD1BD] p-4">
            <div className="flex justify-end">
              <span className="rounded-md bg-[#A8A45E] px-2.5 py-0.5 text-[11px] font-bold text-white">
                التوجه المهاري للطالب
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <BubbleCard title="أعلى المجالات أداءً وفق نتائج القياس المهاري">
                <div className="flex flex-wrap gap-2">
                  {categories.length === 0 && (
                    <p className="text-xs text-muted-foreground pt-2">أكمل القياس المهاري القبلي لعرض نتائج المجالات.</p>
                  )}
                  {categories.map((c) => {
                    const active = form.top_performing_categories.includes(c.category_id);
                    const isMeasuredTop = c.category_id === compass?.top_category_id;

                    return (
                      <Chip key={c.category_id} active={active} onClick={() => toggleId('top_performing_categories', c.category_id)}>
                        {c.name_ar}
                        <CategoryScoreMeta category={c} />
                        {isMeasuredTop && <span className="mr-1" title="الأعلى وفق القياس">★</span>}
                      </Chip>
                    );
                  })}
                </div>
              </BubbleCard>

              {([
                ['skills_drawn_to', 'المهارات التي تميل لها'],
                ['skills_actually_applied', 'المهارات التي تطبقها فعليًا'],
                ['skills_with_impact', 'المهارات التي يظهر فيها تأثير'],
              ] as const).map(([key, label]) => (
                <BubbleCard key={key} title={label}>
                  <div className="flex flex-wrap gap-2">
                    {skills.length === 0 && <p className="text-xs text-muted-foreground pt-2">لا توجد مهارات متاحة.</p>}
                    {skills.map((s) => (
                      <Chip key={s.id} active={form[key].includes(s.id)} onClick={() => toggleId(key, s.id)}>
                        {s.name_ar}
                      </Chip>
                    ))}
                  </div>
                </BubbleCard>
              ))}
            </div>
          </section>
        )}

        {station === 2 && (
        <section className="space-y-3 rounded-2xl bg-[#EAD1BD] p-4">
          <div className="flex justify-end">
            <span className="rounded-md bg-[#A8A45E] px-2.5 py-0.5 text-[11px] font-bold text-white">
              المسار المستقبلي
            </span>
          </div>

          <p className="text-xs text-[#3E3A2F]/80">
            اختر مجالاً واحداً — هذا هو المجال الذي ستحصل فيه على جواز المعرفة المهاري.
          </p>

          {form.chosen_category_id == null ? (
            // Nothing chosen yet: the four domains stand side by side as equals.
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {categories.map((c) => {
                const Icon = domainFor(c.name_ar)?.icon ?? Compass;

                return (
                  <button
                    key={c.category_id}
                    type="button"
                    onClick={() => chooseCategory(c.category_id)}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-xl bg-[#EDEBD8] p-4 text-center shadow-sm transition-all',
                      'hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#86A15A]',
                    )}
                  >
                    <Icon className="h-10 w-10 shrink-0 text-[#86A15A]" />
                    <h4 className="text-sm font-bold text-[#3E3A2F]">{c.name_ar}</h4>
                    {c.description_ar && (
                      <p className="line-clamp-4 text-[11px] leading-relaxed text-[#3E3A2F]/55">
                        {c.description_ar}
                      </p>
                    )}
                    <span className="mt-auto flex flex-wrap items-center justify-center gap-1 text-xs font-medium text-[#3E3A2F]/70">
                      <CategoryScoreMeta category={c} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            // One chosen: it maximizes, the rest minimize into a side rail.
            <div className="flex gap-2">
              <div className="flex w-24 shrink-0 flex-col gap-1.5">
                {categories.filter((c) => c.category_id !== form.chosen_category_id).map((c) => (
                  <button
                    key={c.category_id}
                    type="button"
                    onClick={() => chooseCategory(c.category_id)}
                    className="rounded-lg bg-[#EDEBD8]/70 px-2 py-1.5 text-[10px] font-medium text-[#3E3A2F]/70 transition-colors hover:bg-[#EDEBD8] hover:text-[#3E3A2F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#86A15A]"
                  >
                    {c.name_ar}
                  </button>
                ))}
              </div>

              <div className="flex-1 space-y-3 rounded-xl bg-[#EDEBD8] p-4 shadow-md">
                <h4 className="flex items-center gap-2 rounded-md bg-[#86A15A] px-2.5 py-1 text-sm font-bold text-white">
                  <ChosenIcon className="h-4 w-4 shrink-0" />
                  {chosenCategory?.name_ar}
                </h4>

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 text-xs font-bold text-[#3E3A2F]">
                    <Route className="h-3.5 w-3.5 shrink-0" /> المسار
                  </Label>
                  <Select
                    value={form.chosen_path_id || NO_VALUE}
                    onValueChange={(v) => setForm((p) => ({ ...p, chosen_path_id: v === NO_VALUE ? '' : v }))}
                  >
                    <SelectTrigger className="border-[#3E3A2F]/20 bg-white text-[#3E3A2F]">
                      <SelectValue placeholder="اختر المسار" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_VALUE}>بدون</SelectItem>
                      {pathOptions.map((o) => (
                        <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {pathOptions.length === 0 && (
                    <p className="text-[10px] text-[#3E3A2F]/50">لا توجد مسارات مضافة لهذا المجال بعد.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 text-xs font-bold text-[#3E3A2F]">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" /> الدور
                  </Label>
                  <Select
                    value={form.chosen_role_id || NO_VALUE}
                    onValueChange={(v) => setForm((p) => ({ ...p, chosen_role_id: v === NO_VALUE ? '' : v }))}
                  >
                    <SelectTrigger className="border-[#3E3A2F]/20 bg-white text-[#3E3A2F]">
                      <SelectValue placeholder="اختر الدور" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_VALUE}>بدون</SelectItem>
                      {roleOptions.map((o) => (
                        <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {roleOptions.length === 0 && (
                    <p className="text-[10px] text-[#3E3A2F]/50">لا توجد أدوار مضافة لهذا المجال بعد.</p>
                  )}
                </div>
              </div>
            </div>
          )}
          </section>
        )}
      </StationPanel>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => goTo(station - 1)}
          disabled={station === 0 || busy}
          className="text-[#3E3A2F]"
        >
          <ChevronRight className="ml-1 h-4 w-4" />
          السابق
        </Button>

        <div className="flex-1" />

        {station > 0 && (
          <Button type="button" variant="outline" onClick={saveDraft} disabled={busy}>
            {savingDraft ? 'جارٍ الحفظ…' : 'حفظ كمسودة'}
          </Button>
        )}

        {isLast ? (
          <Button type="button" onClick={submit} disabled={busy}>
            {submitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        ) : (
          <Button type="button" onClick={() => goTo(station + 1)} disabled={busy}>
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
