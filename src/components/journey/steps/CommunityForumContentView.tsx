import { MessageSquareHeart } from 'lucide-react';

export interface CommunityForumCategoryRow {
  category_id: number;
  name_ar?: string | null;
  description?: string | null;
  uses_in_practical_and_daily_life?: string | null;
  impact_on_individual_society?: string | null;
}

export interface CommunityForumContent {
  community_expectations?: string | null;
  categories?: CommunityForumCategoryRow[];
}

/** The worksheet's three prompts, in the order the printed sheet asks them. */
export const COMMUNITY_FORUM_FIELDS = [
  { key: 'description', label: 'الوصف' },
  { key: 'uses_in_practical_and_daily_life', label: 'الاستخدامات في الحياة العلمية واليومية' },
  { key: 'impact_on_individual_society', label: 'تأثيرها على الفرد والمجتمع' },
] as const;

function Field({ label, value }: { label: string; value?: string | null }) {
  const filled = !!value?.trim();

  return (
    <div className="border-b border-dotted border-[#2E4E4E]/30 pb-2 last:border-b-0 last:pb-0">
      <p className="mb-0.5 text-[11px] font-semibold text-[#2E4E4E]/70">{label}</p>
      <p className={filled ? 'whitespace-pre-wrap text-sm leading-relaxed text-[#2E4E4E]' : 'text-sm text-[#2E4E4E]/40'}>
        {filled ? value : '—'}
      </p>
    </div>
  );
}

/**
 * Read-only render of a community_forum submission — shared by the student's
 * post-submit view and the facilitator's grading preview, so both read exactly
 * the same thing.
 */
export function CommunityForumContentView({ content }: { content: CommunityForumContent | null | undefined }) {
  const expectations = content?.community_expectations?.trim();
  const rows = content?.categories ?? [];

  if (!expectations && rows.length === 0) {
    return <p className="text-sm italic text-muted-foreground">لا يوجد محتوى مقدَّم بعد</p>;
  }

  return (
    <div dir="rtl" className="space-y-4 rounded-xl bg-[#4E9A98] p-3 sm:p-4">
      <section className="rounded-xl bg-[#EFECD6] p-4 shadow-sm">
        <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#2E4E4E]">
          <MessageSquareHeart className="h-4 w-4 shrink-0" />
          توقعاتك من المجتمع
        </h4>
        <p className={expectations ? 'whitespace-pre-wrap text-sm leading-relaxed text-[#2E4E4E]' : 'text-sm text-[#2E4E4E]/40'}>
          {expectations || '—'}
        </p>
      </section>

      {rows.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((row, i) => (
            <section key={row.category_id ?? i} className="overflow-hidden rounded-xl bg-[#EFECD6] shadow-sm">
              <h4 className="bg-[#86A15A] px-3 py-1.5 text-center text-sm font-bold text-white">
                {row.name_ar ?? `مجال ${i + 1}`}
              </h4>
              <div className="space-y-2 p-3">
                {COMMUNITY_FORUM_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label} value={row[f.key]} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
