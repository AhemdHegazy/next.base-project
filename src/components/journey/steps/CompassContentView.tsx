import { Compass, Info, Route, UserCheck } from 'lucide-react';
import { domainFor } from './SkillCompassRose';

export interface CompassItem { id: number; name?: string | null }

export interface CompassContent {
  top_performing_categories?: CompassItem[];
  skills_drawn_to?: CompassItem[];
  skills_actually_applied?: CompassItem[];
  skills_with_impact?: CompassItem[];
  chosen_category_id?: number | null;
  chosen_category_name?: string | null;
  chosen_path?: CompassItem | null;
  chosen_role?: CompassItem | null;
  /** Stamped by LegacyCompassAdapter when the row predates the current schema. */
  _legacy?: boolean;
  _legacy_schema?: string;
}

/**
 * Shown where an older submission simply has no answer, so an empty field reads
 * as "the form never asked this" rather than "the student left it blank".
 */
const LEGACY_MISSING = 'غير مسجّل في النموذج السابق';

/** Part A's four prompts, in the order the printed sheet asks them. */
export const COMPASS_PART_A = [
  { key: 'top_performing_categories', label: 'أعلى المجالات أداءً وفق نتائج القياس المهاري' },
  { key: 'skills_drawn_to', label: 'المهارات التي تميل لها' },
  { key: 'skills_actually_applied', label: 'المهارات التي تطبقها فعليًا' },
  { key: 'skills_with_impact', label: 'المهارات التي يظهر فيها تأثير' },
] as const;

/** Placeholder for an unanswered field — legacy-aware. */
function Empty({ legacy }: { legacy?: boolean }) {
  if (!legacy) return <p className="text-sm text-[#3E3A2F]/40">—</p>;
  return <p className="text-xs italic text-[#3E3A2F]/50">{LEGACY_MISSING}</p>;
}

function Chips({ items, legacy }: { items?: CompassItem[]; legacy?: boolean }) {
  if (!items?.length) return <Empty legacy={legacy} />;

  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <span key={i.id} className="rounded-full border border-[#8A7A4A]/40 bg-white px-2.5 py-0.5 text-xs font-medium text-[#3E3A2F]">
          {i.name ?? `#${i.id}`}
        </span>
      ))}
    </div>
  );
}

/**
 * Read-only render of a compass submission — shared by the student's post-submit
 * view and the facilitator's grading preview.
 */
export function CompassContentView({ content }: { content: CompassContent | null | undefined }) {
  if (!content) {
    return <p className="text-sm italic text-muted-foreground">لا يوجد محتوى مقدَّم بعد</p>;
  }

  const chosen = content.chosen_category_name;
  const DomainIcon = domainFor(chosen)?.icon ?? Compass;
  const legacy = content._legacy === true;

  return (
    <div dir="rtl" className="space-y-4 rounded-xl bg-[#EAD1BD] p-4">
      {legacy && (
        <p
          role="note"
          className="flex items-start gap-2 rounded-lg border border-[#8A7A4A]/30 bg-[#EDEBD8] px-3 py-2 text-xs text-[#3E3A2F]/80"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A7A4A]" aria-hidden="true" />
          <span>
            تم تسجيل هذا النشاط باستخدام نموذج سابق، لذلك بعض الحقول الحالية غير متوفرة.
            الدرجة والملاحظات المعتمدة تظهر كالمعتاد.
          </span>
        </p>
      )}

      <section className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <h4 className="inline-block rounded-md bg-[#8A7A4A] px-2.5 py-0.5 text-[11px] font-bold text-white">
          التوجه المهاري للطالب
        </h4>
        {COMPASS_PART_A.map((f) => (
          <div key={f.key} className="space-y-1 border-b border-dotted border-[#3E3A2F]/20 pb-2 last:border-b-0 last:pb-0">
            <p className="text-[11px] font-semibold text-[#3E3A2F]/70">{f.label}</p>
            <Chips items={content[f.key]} legacy={legacy} />
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-xl bg-[#EDEBD8] p-4 shadow-sm">
        <h4 className="inline-block rounded-md bg-[#86A15A] px-2.5 py-0.5 text-[11px] font-bold text-white">
          المسار المستقبلي
        </h4>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg bg-white/70 p-2.5">
            <p className="mb-1 text-[10px] font-semibold text-[#3E3A2F]/60">المجال الأقوى</p>
            {chosen ? (
              <p className="flex items-center gap-1.5 text-sm font-bold text-[#3E3A2F]">
                <DomainIcon className="h-4 w-4 shrink-0 text-[#86A15A]" />
                {chosen}
              </p>
            ) : (
              <Empty legacy={legacy} />
            )}
          </div>
          <div className="rounded-lg bg-white/70 p-2.5">
            <p className="mb-1 text-[10px] font-semibold text-[#3E3A2F]/60">المسار</p>
            {content.chosen_path?.name ? (
              <p className="flex items-center gap-1.5 text-sm font-bold text-[#3E3A2F]">
                <Route className="h-4 w-4 shrink-0 text-[#8A7A4A]" />
                {content.chosen_path.name}
              </p>
            ) : (
              <Empty legacy={legacy} />
            )}
          </div>
          <div className="rounded-lg bg-white/70 p-2.5">
            <p className="mb-1 text-[10px] font-semibold text-[#3E3A2F]/60">الدور</p>
            {content.chosen_role?.name ? (
              <p className="flex items-center gap-1.5 text-sm font-bold text-[#3E3A2F]">
                <UserCheck className="h-4 w-4 shrink-0 text-[#8A7A4A]" />
                {content.chosen_role.name}
              </p>
            ) : (
              <Empty legacy={legacy} />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
