import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Network } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';
import { CelebrationBurst } from '@/components/journey/CelebrationBurst';
import {
  KnowledgeMapContentView,
  APPLIED_CONTEXTS,
  type KnowledgeMapContent,
} from './KnowledgeMapContentView';

export interface SkillOption { id: number; name_ar: string }
export interface RelatedValueOption {
  id: number;
  name: string;
  type: string;
  category_id: number;
  category_name?: string | null;
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  skills?: SkillOption[];
  relatedValues?: RelatedValueOption[];
}

/** shadcn <SelectItem> cannot hold value="", so "no related value" needs a sentinel. */
const NO_VALUE = 'none';

interface FormState {
  expectations: string;
  skill_id: string;
  definition_and_goal: string;
  related_value_id: string;
  governing_principles: string;
  mature_behaviors: string;
  applied_contexts: string[];
  improvement_after_applying: string;
}

const emptyForm = (): FormState => ({
  expectations: '',
  skill_id: '',
  definition_and_goal: '',
  related_value_id: '',
  governing_principles: '',
  mature_behaviors: '',
  applied_contexts: [],
  improvement_after_applying: '',
});

function parseForm(submission: StepSubmissionSummary | null): FormState {
  const c = submission?.content_json as KnowledgeMapContent | undefined;
  if (!c) return emptyForm();

  return {
    expectations: c.expectations ?? '',
    skill_id: c.skill_id ? String(c.skill_id) : '',
    definition_and_goal: c.definition_and_goal ?? '',
    related_value_id: c.related_value_id ? String(c.related_value_id) : '',
    governing_principles: c.governing_principles ?? '',
    mature_behaviors: c.mature_behaviors ?? '',
    applied_contexts: c.applied_contexts ?? [],
    improvement_after_applying: c.improvement_after_applying ?? '',
  };
}

/** The mind-map's label chips, cycling the slides' brush-stroke palette. */
const STROKE_COLORS = ['#3E8E8E', '#E9D24E', '#E8965A'] as const;

function FieldLabel({ children, index }: { children: React.ReactNode; index: number }) {
  const color = STROKE_COLORS[index % STROKE_COLORS.length];
  const onChip = color === '#E9D24E' ? '#4A3E00' : '#FFFFFF';

  return (
    <Label className="inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold" style={{ background: color, color: onChip }}>
      {children}
    </Label>
  );
}

/**
 * The «خرائط المعرفة» worksheet: one skill mapped across its definition, related
 * value, governing principles, mature behaviours and application contexts —
 * submitted as one content_json and graded with the standard tier + note flow.
 */
export default function KnowledgeMapStep({
  step,
  submission,
  readOnly,
  onRefresh,
  skills = [],
  relatedValues = [],
}: Props) {
  const [form, setForm] = useState<FormState>(() => parseForm(submission));
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    setForm(parseForm(submission));
  }, [submission?.updated_at]);

  const status = submission?.status;
  const isSubmitted = status === 'submitted' || status === 'approved';
  const locked = readOnly || isSubmitted;

  // The related-value select is grouped by domain, mirroring /admin/career-paths.
  const groupedValues = useMemo(() => {
    const groups = new Map<string, RelatedValueOption[]>();
    for (const v of relatedValues) {
      const key = v.category_name ?? 'أخرى';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(v);
    }
    return [...groups.entries()];
  }, [relatedValues]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const toggleContext = (ctx: string) =>
    setForm((prev) => ({
      ...prev,
      applied_contexts: prev.applied_contexts.includes(ctx)
        ? prev.applied_contexts.filter((c) => c !== ctx)
        : [...prev.applied_contexts, ctx],
    }));

  const buildPayload = () => ({
    expectations: form.expectations,
    skill_id: form.skill_id ? Number(form.skill_id) : null,
    definition_and_goal: form.definition_and_goal,
    // null, not '' — the FK is nullable and the API validates `nullable|exists`.
    related_value_id: form.related_value_id ? Number(form.related_value_id) : null,
    governing_principles: form.governing_principles,
    mature_behaviors: form.mature_behaviors,
    applied_contexts: form.applied_contexts,
    improvement_after_applying: form.improvement_after_applying,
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
    if (!form.skill_id) {
      toast.error('اختر اسم المهارة أولاً');
      return;
    }
    if (form.applied_contexts.length === 0) {
      toast.error('اختر سياقاً تطبيقياً واحداً على الأقل');
      return;
    }
    const required: (keyof FormState)[] = [
      'expectations', 'definition_and_goal', 'governing_principles',
      'mature_behaviors', 'improvement_after_applying',
    ];
    if (required.some((k) => !(form[k] as string).trim())) {
      toast.error('يجب ملء جميع الحقول');
      return;
    }

    setSubmitting(true);
    try {
      await studentApi.steps.submit(step.id, buildPayload());
      setCelebrate(true);
      toast.success('تم إرسال خريطة المعرفة للمراجعة');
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
        <KnowledgeMapContentView content={submission?.content_json as KnowledgeMapContent} />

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

  if (skills.length === 0) {
    return (
      <div className="space-y-2 py-8 text-center text-muted-foreground">
        <Network className="mx-auto h-10 w-10 opacity-40" />
        <p>لا توجد مهارات متاحة حالياً.</p>
        <p className="text-xs">تواصل مع الميسر.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5" dir="rtl">
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed">
        اختر مهارة وارسم خريطتها: مفهومها، قيمها المرتبطة، مبادئها الحاكمة، سلوكياتها الناضجة،
        وسياقات تطبيقها. يمكنك الحفظ كمسودة والعودة لاحقاً.
      </div>

      {/* Slide 1 — «اكتب توقعاتك» */}
      <section className="rounded-2xl border-4 border-[#C9CE8F] bg-[#F6EFD6] p-4">
        <FieldLabel index={2}>اكتب توقعاتك</FieldLabel>
        <Textarea
          rows={4}
          dir="rtl"
          placeholder="ما الذي تتوقعه من خرائط المعرفة؟"
          value={form.expectations}
          onChange={(e) => set('expectations', e.target.value)}
          className="mt-2 resize-none border-[#7E7B3B]/30 bg-white/70 text-[#4A452B] placeholder:text-[#4A452B]/40 focus-visible:ring-[#7E7B3B]"
        />
      </section>

      {/* Slide 2 — the map itself, radiating from the central node. */}
      <section className="space-y-4 rounded-2xl border-4 border-[#C9CE8F] bg-[#F6EFD6] p-4">
        <div className="flex justify-center">
          <span className="rounded-full bg-[#7E7B3B] px-5 py-2.5 text-sm font-bold text-white shadow-md">
            خرائط المعرفة
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel index={0}>اسم المهارة</FieldLabel>
            <Select value={form.skill_id} onValueChange={(v) => set('skill_id', v)}>
              <SelectTrigger className="border-[#7E7B3B]/30 bg-white/70 text-[#4A452B]">
                <SelectValue placeholder="اختر المهارة" />
              </SelectTrigger>
              <SelectContent>
                {skills.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <FieldLabel index={2}>القيم المرتبطة بالمهارة</FieldLabel>
            <Select
              value={form.related_value_id || NO_VALUE}
              onValueChange={(v) => set('related_value_id', v === NO_VALUE ? '' : v)}
            >
              <SelectTrigger className="border-[#7E7B3B]/30 bg-white/70 text-[#4A452B]">
                <SelectValue placeholder="بدون" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_VALUE}>بدون</SelectItem>
                {groupedValues.map(([domain, items]) => (
                  <SelectGroup key={domain}>
                    <SelectLabel>{domain}</SelectLabel>
                    {items.map((v) => (
                      <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <FieldLabel index={1}>مفهومها والهدف منها</FieldLabel>
            <Textarea
              rows={3}
              dir="rtl"
              value={form.definition_and_goal}
              onChange={(e) => set('definition_and_goal', e.target.value)}
              className="resize-none border-[#7E7B3B]/30 bg-white/70 text-[#4A452B] focus-visible:ring-[#7E7B3B]"
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel index={0}>المبادئ الحاكمة للمهارة — كيف أستخدم المهارة؟</FieldLabel>
            <Textarea
              rows={3}
              dir="rtl"
              value={form.governing_principles}
              onChange={(e) => set('governing_principles', e.target.value)}
              className="resize-none border-[#7E7B3B]/30 bg-white/70 text-[#4A452B] focus-visible:ring-[#7E7B3B]"
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel index={1}>السلوكيات الناضجة — كيف تظهر المهارة في أفعالي؟</FieldLabel>
            <Textarea
              rows={3}
              dir="rtl"
              value={form.mature_behaviors}
              onChange={(e) => set('mature_behaviors', e.target.value)}
              className="resize-none border-[#7E7B3B]/30 bg-white/70 text-[#4A452B] focus-visible:ring-[#7E7B3B]"
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel index={2}>ما الذي سيتحسن بعد تطبيق المهارة؟</FieldLabel>
            <Textarea
              rows={3}
              dir="rtl"
              value={form.improvement_after_applying}
              onChange={(e) => set('improvement_after_applying', e.target.value)}
              className="resize-none border-[#7E7B3B]/30 bg-white/70 text-[#4A452B] focus-visible:ring-[#7E7B3B]"
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-dotted border-[#7E7B3B]/40 pt-3">
          <FieldLabel index={0}>السياقات التطبيقية للمهارة</FieldLabel>
          <p className="text-xs text-[#4A452B]/70">اختر من السياقات التالية:</p>
          <div className="flex flex-wrap gap-2">
            {APPLIED_CONTEXTS.map((ctx) => {
              const active = form.applied_contexts.includes(ctx);

              return (
                <button
                  key={ctx}
                  type="button"
                  onClick={() => toggleContext(ctx)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7E7B3B]',
                    active
                      ? 'border-[#7E7B3B] bg-[#7E7B3B] text-white'
                      : 'border-[#7E7B3B]/40 bg-white/70 text-[#4A452B] hover:border-[#7E7B3B]',
                  )}
                >
                  {ctx}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          onClick={saveDraft}
          disabled={savingDraft || submitting}
          className="flex-1"
        >
          {savingDraft ? 'جارٍ الحفظ…' : 'حفظ كمسودة'}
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

      {status === 'in_progress' && (
        <p className="text-center text-xs text-muted-foreground">المسودة محفوظة — لم تُرسل بعد للميسر</p>
      )}
    </div>
  );
}
