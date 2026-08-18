import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { ActivityComponentProps, DisplayOnlyValue } from '@/components/journey/activityRegistry';

interface NominatedPost {
  id: number;
  author?: { id: number; name: string } | null;
  category?: { id: number; name_ar: string } | null;
  content_json: Record<string, string>;
  is_mine: boolean;
}

const MAP_FIELD_LABELS: Record<string, string> = {
  skill_name: 'اسم المهارة', concept_objective: 'المفهوم والهدف',
  associated_values: 'القيم المرتبطة', governing_principles: 'المبادئ الحاكمة',
  how_to_use: 'طريقة الاستخدام', mature_behaviors: 'السلوكيات الناضجة',
  application_contexts: 'سياقات التطبيق',
  description: 'الوصف', uses_in_life: 'الاستخدام في الحياة', impact_on_society: 'التأثير على المجتمع',
};

/**
 * الاحتفاءات الداخلية — read-only.
 *
 * Owns its data: `GET /student/journey/nominations` returns the facilitator's
 * nominated GroupPosts for the student's cohort. Display only — no reactions and
 * no navigation exist here today, and none were added. `onSave` is never called.
 */
export default function NominationsStep(_: ActivityComponentProps<DisplayOnlyValue>) {
  const [posts, setPosts] = useState<NominatedPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.passport.nominations()
      .then(r => {
        const d = r.data as NominatedPost[] | { data: NominatedPost[] };
        setPosts(Array.isArray(d) ? d : (d as { data: NominatedPost[] }).data ?? []);
      })
      .catch(() => toast.error('فشل تحميل الاحتفاءات'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Star className="h-5 w-5 text-amber-500" />
        <h3 className="font-semibold">الاحتفاءات الداخلية</h3>
        <span className="text-xs text-muted-foreground pt-2">({posts.length} خريطة مرشحة)</span>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center space-y-3">
          <Star className="h-12 w-12 mx-auto text-muted-foreground/30" />
          <p className="text-muted-foreground text-sm">لا توجد خرائط مرشحة للتميز بعد</p>
          <p className="text-xs text-muted-foreground pt-2">سيقوم الميسر بترشيح خرائط المعرفة المميزة</p>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map(post => (
            <div
              key={post.id}
              className={cn(
                'rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-50/50 to-background dark:from-amber-950/20 p-4 space-y-3',
                post.is_mine && 'border-purple-300 from-purple-50/50 dark:from-purple-950/20'
              )}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-amber-500 shrink-0" />
                  <span className="font-medium text-sm">{post.author?.name ?? '—'}</span>
                  {post.is_mine && (
                    <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">أنت</span>
                  )}
                </div>
                {post.category && (
                  <span className="text-xs bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                    {post.category.name_ar}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 text-sm">
                {Object.entries(post.content_json).map(([key, val]) => val && (
                  <div key={key}>
                    <span className="text-xs font-medium text-muted-foreground block">
                      {MAP_FIELD_LABELS[key] ?? key}
                    </span>
                    <span>{val}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
