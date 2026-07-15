export interface KnowledgeMapContent {
  expectations?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  definition_and_goal?: string | null;
  related_value_id?: number | null;
  related_value?: string | null;
  governing_principles?: string | null;
  mature_behaviors?: string | null;
  applied_contexts?: string[];
  improvement_after_applying?: string | null;
}

/** The four fixed application contexts — must match the backend's allow-list. */
export const APPLIED_CONTEXTS = ['اجتماعية', 'تعليمية', 'مهنية', 'ذاتية'] as const;

/** Label chips cycle the slides' brush-stroke palette: teal, mustard, orange. */
const STROKE_COLORS = ['#3E8E8E', '#E9D24E', '#E8965A'] as const;

function Block({ label, value, index }: { label: string; value?: string | null; index: number }) {
  const filled = !!value?.trim();
  const color = STROKE_COLORS[index % STROKE_COLORS.length];
  // The mustard chip needs dark text to stay readable.
  const onChip = color === '#E9D24E' ? '#4A3E00' : '#FFFFFF';

  return (
    <div className="space-y-1.5">
      <span
        className="inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold"
        style={{ background: color, color: onChip }}
      >
        {label}
      </span>
      <p className={filled ? 'whitespace-pre-wrap text-sm leading-relaxed text-[#4A452B]' : 'text-sm text-[#4A452B]/40'}>
        {filled ? value : '—'}
      </p>
    </div>
  );
}

/**
 * Read-only render of a knowledge_map submission — shared by the student's
 * post-submit view and the facilitator's grading preview.
 */
export function KnowledgeMapContentView({ content }: { content: KnowledgeMapContent | null | undefined }) {
  if (!content) {
    return <p className="text-sm italic text-muted-foreground">لا يوجد محتوى مقدَّم بعد</p>;
  }

  const contexts = content.applied_contexts ?? [];

  return (
    <div dir="rtl" className="space-y-4 rounded-xl border-4 border-[#C9CE8F] bg-[#F6EFD6] p-4">
      <div className="flex justify-center">
        <span className="rounded-full bg-[#7E7B3B] px-4 py-2 text-sm font-bold text-white shadow">
          خرائط المعرفة
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Block label="اسم المهارة" value={content.skill_name} index={0} />
        <Block label="مفهومها والهدف منها" value={content.definition_and_goal} index={1} />
        <Block label="القيم المرتبطة بالمهارة" value={content.related_value} index={2} />
        <Block label="المبادئ الحاكمة للمهارة" value={content.governing_principles} index={0} />
        <Block label="السلوكيات الناضجة للمهارة" value={content.mature_behaviors} index={1} />
        <Block label="ما الذي سيتحسن بعد تطبيق المهارة؟" value={content.improvement_after_applying} index={2} />
      </div>

      <div className="space-y-1.5">
        <span className="inline-block rounded-md bg-[#3E8E8E] px-2.5 py-0.5 text-[11px] font-bold text-white">
          السياقات التطبيقية للمهارة
        </span>
        {contexts.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {contexts.map((c) => (
              <span key={c} className="rounded-full border border-[#7E7B3B]/40 bg-white/70 px-2.5 py-0.5 text-xs font-medium text-[#4A452B]">
                {c}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#4A452B]/40">—</p>
        )}
      </div>

      <div className="space-y-1.5 border-t border-dotted border-[#7E7B3B]/40 pt-3">
        <span className="inline-block rounded-md bg-[#E8965A] px-2.5 py-0.5 text-[11px] font-bold text-white">
          توقعات الطالب
        </span>
        <p className={content.expectations?.trim() ? 'whitespace-pre-wrap text-sm leading-relaxed text-[#4A452B]' : 'text-sm text-[#4A452B]/40'}>
          {content.expectations?.trim() || '—'}
        </p>
      </div>
    </div>
  );
}
