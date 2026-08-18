import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Check, ChevronLeft, ChevronRight, Loader2, Network } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { relatedValueStillValid, relatedValuesForSkill } from '@/lib/knowledge-map-related-values';
import { useAutosaveDraft, type AutosaveResult } from '@/hooks/useAutosaveDraft';
import type { ActivityComponentProps } from '@/components/journey/activityRegistry';
import {
  KnowledgeMapContentView,
  APPLIED_CONTEXTS,
  type KnowledgeMapContent,
} from './KnowledgeMapContentView';
import { StationPanel, StationRail, useStations, type Station } from './WorksheetStations';

/** The sheet's two slides, walked one at a time. */
const STATIONS: Station[] = [
  { key: 'expectations', label: 'اكتب توقعاتك' },
  { key: 'map',          label: 'خريطة المهارة' },
];

const INK = '#7E7B3B';

/** `category_id` is the skill's domain — it scopes which related values apply. */
export interface SkillOption { id: number; name_ar: string; category_id: number }
export interface RelatedValueOption {
  id: number;
  name: string;
  type: string;
  /** null ⇒ a general value that applies to any skill. */
  skill_id: number | null;
  category_id: number;
  category_name?: string | null;
}

/** The normalised config the server sends for a knowledge_map activity. */
interface KnowledgeMapConfig {
  intro_ar?: string;
  applied_contexts?: string[];
  require_related_value?: boolean;
  skills?: SkillOption[];
  related_values?: RelatedValueOption[];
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

const parseValue = (value: KnowledgeMapContent | null | undefined): FormState => ({
  expectations: value?.expectations ?? '',
  skill_id: value?.skill_id ? String(value.skill_id) : '',
  definition_and_goal: value?.definition_and_goal ?? '',
  related_value_id: value?.related_value_id ? String(value.related_value_id) : '',
  governing_principles: value?.governing_principles ?? '',
  mature_behaviors: value?.mature_behaviors ?? '',
  applied_contexts: value?.applied_contexts ?? [],
  improvement_after_applying: value?.improvement_after_applying ?? '',
});

const buildContent = (form: FormState): KnowledgeMapContent => ({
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

function AutosaveHint({ autosave }: { autosave: AutosaveResult }) {
  if (autosave.status === 'saving') {
    return <span className="flex items-center gap-1 text-xs text-muted-foreground pt-2"><Loader2 className="h-3 w-3 animate-spin" /> يُحفظ…</span>;
  }
  if (autosave.status === 'saved') {
    return <span className="flex items-center gap-1 text-xs text-muted-foreground pt-2"><Check className="h-3 w-3" /> تم الحفظ تلقائياً</span>;
  }
  if (autosave.status === 'error') {
    return (
      <span className="flex items-center gap-2 text-xs text-destructive">
        تعذّر الحفظ التلقائي
        <button
          type="button"
          onClick={() => void autosave.retry()}
          className="font-semibold underline underline-offset-4"
        >
          إعادة المحاولة
        </button>
      </span>
    );
  }
  if (autosave.status === 'dirty') {
    return <span className="text-xs text-amber-600">توجد تغييرات غير محفوظة</span>;
  }
  return <span className="text-xs text-muted-foreground pt-2">يُحفظ تلقائياً أثناء الكتابة</span>;
}

/**
 * The «خرائط المعرفة» worksheet: one skill mapped across its definition, related
 * value, governing principles, mature behaviours and application contexts.
 *
 * Reference implementation of the unified ActivityRenderer contract — it reads
 * only `config`/`value`, autosaves drafts as they change, and hands the finished
 * sheet to `onSave` for submission. Status chrome, locking and the API calls all
 * live in the renderer, not here.
 */
export default function KnowledgeMapStep({
  config,
  value,
  readOnly,
  onSave,
}: ActivityComponentProps<KnowledgeMapContent>) {
  const cfg = config as KnowledgeMapConfig;
  const skills = cfg.skills ?? [];
  const relatedValues = cfg.related_values ?? [];
  const appliedContexts = cfg.applied_contexts ?? [...APPLIED_CONTEXTS];
  const requireRelatedValue = cfg.require_related_value ?? false;
  const intro = cfg.intro_ar
    ?? 'اختر مهارة وارسم خريطتها: مفهومها، قيمها المرتبطة، مبادئها الحاكمة، سلوكياتها الناضجة، وسياقات تطبيقها. يمكنك الحفظ كمسودة والعودة لاحقاً.';

  const [form, setForm] = useState<FormState>(() => parseValue(value));
  const [submitting, setSubmitting] = useState(false);
  const { index: station, heading, goTo, isLast } = useStations(STATIONS.length);
  const autosaveToastFailureCount = useRef(0);

  // Re-seed when the server value changes (e.g. after a submit + refresh).
  const valueKey = JSON.stringify(value);
  useEffect(() => {
    setForm(parseValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey]);

  const content = useMemo(() => buildContent(form), [form]);

  const canSubmit = useMemo(() => {
    const textOk = [
      form.expectations,
      form.definition_and_goal,
      form.governing_principles,
      form.mature_behaviors,
      form.improvement_after_applying,
    ].every((text) => text.trim().length > 0);
    return textOk
      && Boolean(form.skill_id)
      && form.applied_contexts.length > 0
      && (!requireRelatedValue || Boolean(form.related_value_id));
  }, [form, requireRelatedValue]);

  const autosave = useAutosaveDraft(
    content,
    (v) => onSave(v, { mode: 'draft' }),
    { enabled: !readOnly && !submitting },
  );

  useEffect(() => {
    if (autosave.consecutiveFailures < 2) {
      autosaveToastFailureCount.current = autosave.consecutiveFailures;
      return;
    }

    if (autosave.consecutiveFailures > autosaveToastFailureCount.current) {
      toast.error('تعذّر الحفظ التلقائي. يمكنك المحاولة مرة أخرى.');
      autosaveToastFailureCount.current = autosave.consecutiveFailures;
    }
  }, [autosave.consecutiveFailures]);

  const selectedSkillId = form.skill_id ? Number(form.skill_id) : null;

  // القيم المرتبطة: the values tied to the chosen skill, plus the domain-wide
  // ones (skill_id === null) filed under that skill's own domain — split into
  // two labelled groups so the student can tell them apart. Values from another
  // skill or another domain are hidden, and nothing shows until a skill is
  // chosen, because without one there is no domain to scope by.
  const { specificValues, generalValues } = useMemo(() => {
    const offered = relatedValuesForSkill(relatedValues, skills, selectedSkillId);
    return {
      specificValues: offered.filter((v) => v.skill_id != null),
      generalValues: offered.filter((v) => v.skill_id == null),
    };
  }, [relatedValues, skills, selectedSkillId]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Changing the skill drops a previously-chosen value that the new skill no
  // longer offers — including a domain-wide value whose domain no longer
  // matches, which would otherwise stay selected but invisible in the list.
  const onSkillChange = (v: string) =>
    setForm((prev) => {
      const keep = relatedValueStillValid(relatedValues, skills, prev.related_value_id, v ? Number(v) : null);
      return { ...prev, skill_id: v, related_value_id: keep ? prev.related_value_id : '' };
    });

  const toggleContext = (ctx: string) =>
    setForm((prev) => ({
      ...prev,
      applied_contexts: prev.applied_contexts.includes(ctx)
        ? prev.applied_contexts.filter((c) => c !== ctx)
        : [...prev.applied_contexts, ctx],
    }));

  const submit = async () => {
    // Send the student to the slide that owns the gap, so the toast always
    // names something they can see.
    if (!form.expectations.trim()) {
      goTo(0);
      toast.error('اكتب توقعاتك أولاً');
      return;
    }
    if (!form.skill_id) {
      goTo(1);
      toast.error('اختر اسم المهارة أولاً');
      return;
    }
    if (requireRelatedValue && !form.related_value_id) {
      goTo(1);
      toast.error('اختر القيمة المرتبطة بالمهارة');
      return;
    }
    if (form.applied_contexts.length === 0) {
      goTo(1);
      toast.error('اختر سياقاً تطبيقياً واحداً على الأقل');
      return;
    }
    const required: (keyof FormState)[] = [
      'definition_and_goal', 'governing_principles',
      'mature_behaviors', 'improvement_after_applying',
    ];
    if (required.some((k) => !(form[k] as string).trim())) {
      goTo(1);
      toast.error('يجب ملء جميع الحقول');
      return;
    }

    autosave.cancel();
    setSubmitting(true);
    try {
      await onSave(buildContent(form), { mode: 'submit' });
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSubmitting(false);
    }
  };

  // Submitted/approved: the renderer shows status + grade; here we show the answer.
  if (readOnly) {
    return <KnowledgeMapContentView content={value} />;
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
    <div className="space-y-4" dir="rtl">
      <StationRail stations={STATIONS} current={station} onGo={goTo} accent={INK} />

      <StationPanel index={station} heading={heading}>
        {station === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed">
              {intro}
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
          </div>
        )}

        {station === 1 && (
        /* Slide 2 — the map itself, radiating from the central node. */
        <section className="space-y-4 rounded-2xl border-4 border-[#C9CE8F] bg-[#F6EFD6] p-4">
          <div className="flex justify-center">
            <span className="rounded-full bg-[#7E7B3B] px-5 py-2.5 text-sm font-bold text-white shadow-md">
              خرائط المعرفة
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel index={0}>اسم المهارة</FieldLabel>
              <Select value={form.skill_id} onValueChange={onSkillChange}>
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
                  {specificValues.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>قيم خاصة بالمهارة</SelectLabel>
                      {specificValues.map((v) => (
                        <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {generalValues.length > 0 && (
                    <SelectGroup>
                      {/* Domain-wide, not universal — the label says which. */}
                      <SelectLabel>قيم عامة للمجال</SelectLabel>
                      {generalValues.map((v) => (
                        <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {specificValues.length === 0 && generalValues.length === 0 && (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground pt-2">
                      {selectedSkillId == null ? 'اختر المهارة أولاً' : 'لا توجد قيم مرتبطة'}
                    </div>
                  )}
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
              {appliedContexts.map((ctx) => {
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
        )}
      </StationPanel>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => goTo(station - 1)}
          disabled={station === 0 || submitting}
        >
          <ChevronRight className="ml-1 h-4 w-4" />
          السابق
        </Button>

        <div className="flex-1" />
        <AutosaveHint autosave={autosave} />

        {isLast ? (
          <Button type="button" onClick={submit} disabled={submitting || !canSubmit}>
            {submitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        ) : (
          <Button type="button" onClick={() => goTo(station + 1)} disabled={submitting}>
            التالي
            <ChevronLeft className="mr-1 h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
