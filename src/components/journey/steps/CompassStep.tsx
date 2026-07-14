import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Compass, TrendingUp, Sparkles, Check } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import type { StepData } from '@/pages/student/StepViewPage';
import type { CompassData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface TopSkill {
  skill_id: number;
  skill_name_ar: string;
  skill_name_en?: string;
  score_percentage: number;
  current_level_label: string;
}

interface CompassSkillRow {
  skill_id: number;
  skill_name_ar: string;
  current_level_label: string;
  action_plan: string;
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  topSkills: unknown[];
  compass?: CompassData | null;
}

export default function CompassStep({ step, submission, readOnly, onRefresh, topSkills, compass }: Props) {
  const skills = topSkills as TopSkill[];

  const initialSkills: CompassSkillRow[] = submission?.content_json?.skills
    ? (submission.content_json.skills as CompassSkillRow[])
    : skills.map(s => ({
        skill_id: s.skill_id,
        skill_name_ar: s.skill_name_ar,
        current_level_label: s.current_level_label,
        action_plan: '',
      }));

  const [rows, setRows] = useState<CompassSkillRow[]>(initialSkills);
  const [saving, setSaving] = useState(false);
  const [chosenCategory, setChosenCategory] = useState<number | null>(
    () => {
      const cj = submission?.content_json;
      return (cj?.chosen_category_id as number | undefined)
        ?? (cj?.top_category_id as number | undefined)
        ?? compass?.top_category_id
        ?? null;
    }
  );

  useEffect(() => {
    if (chosenCategory == null && compass?.top_category_id) {
      setChosenCategory(compass.top_category_id);
    }
  }, [compass?.top_category_id, chosenCategory]);

  const updatePlan = (idx: number, plan: string) =>
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, action_plan: plan } : r));

  const submit = async () => {
    if (rows.some(r => r.action_plan.trim().length < 5)) {
      toast.error('يجب كتابة خطة تطوير لكل مهارة');
      return;
    }
    if (chosenCategory == null) {
      toast.error('يجب تأكيد اتجالك المهاري قبل الإرسال');
      return;
    }
    setSaving(true);
    try {
      await studentApi.steps.submit(step.id, {
        skills: rows,
        chosen_category_id: chosenCategory,
      });
      toast.success('تم إرسال البوصلة المهارية');
      onRefresh();
    } catch (err) {
      toast.error('فشل الإرسال');
    } finally {
      setSaving(false);
    }
  };

  if (!compass && skills.length === 0 && !submission?.content_json) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        يجب إكمال القياس القبلي أولاً لتظهر مهاراتك هنا.
      </div>
    );
  }

  const categories = compass?.categories ?? [];
  const topId = compass?.top_category_id ?? null;

  return (
    <div className="space-y-6">
      {/* Compass: four domains */}
      {categories.length > 0 && (
        <div className="rounded-xl border bg-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <Compass className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold">البوصلة المهارية</h3>
              <p className="text-xs text-muted-foreground mt-1">
                البوصلة أداة لتحديد اتجاهك المهاري بناءً على نتائج القياس.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {categories.map(cat => {
              const pct = Math.round(cat.score_percentage);
              const isTop = cat.category_id === topId;
              const isChosen = cat.category_id === chosenCategory;
              return (
                <button
                  type="button"
                  key={cat.category_id}
                  disabled={readOnly}
                  onClick={() => setChosenCategory(cat.category_id)}
                  className={cn(
                    'relative rounded-lg border p-3 text-right transition-all',
                    'hover:border-primary/50 hover:bg-accent/30',
                    isChosen && 'border-primary bg-primary/5 ring-2 ring-primary/30',
                    readOnly && 'cursor-not-allowed opacity-60',
                  )}
                >
                  {isTop && (
                    <Badge className="absolute -top-2 right-3 bg-amber-500 hover:bg-amber-500 text-xs">
                      <Sparkles className="h-3 w-3 ml-1" />
                      الأقوى
                    </Badge>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm">{cat.name_ar}</p>
                    {isChosen && <Check className="h-4 w-4 text-primary shrink-0" />}
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>النسبة</span>
                      <span className="font-semibold text-foreground">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isTop ? 'bg-amber-500' : 'bg-primary/60',
                        )}
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                  {cat.level && (
                    <p className="text-xs text-muted-foreground mt-2">
                      المستوى: {cat.level.name_ar}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {chosenCategory && (
            <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary shrink-0" />
              <p className="text-sm">
                اتجاهك المهاري:&nbsp;
                <strong>
                  {categories.find(c => c.category_id === chosenCategory)?.name_ar ?? '—'}
                </strong>
              </p>
            </div>
          )}
        </div>
      )}

      {/* Top skills with action plans */}
      {rows.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            فيما يلي مهاراتك الأعلى من القياس — حدد خطة تطوير لكل مهارة.
          </p>

          {rows.map((row, idx) => {
            const skillData = skills.find(s => s.skill_id === row.skill_id);
            return (
              <div key={row.skill_id} className="rounded-xl border bg-card p-4 space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{row.skill_name_ar}</span>
                  <Badge variant="outline" className="text-xs">{row.current_level_label}</Badge>
                  {skillData && (
                    <span className="text-xs text-muted-foreground mr-auto">
                      {skillData.score_percentage}%
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground font-medium">خطة التطوير</label>
                  <Textarea
                    rows={4}
                    placeholder="كيف ستطور هذه المهارة خلال الرحلة؟"
                    value={row.action_plan}
                    onChange={e => updatePlan(idx, e.target.value)}
                    disabled={readOnly}
                    className="resize-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!readOnly && (
        <Button onClick={submit} disabled={saving} className="w-full">
          {saving ? 'جارٍ الإرسال…' : 'تأكيد الاتجاه المهاري'}
        </Button>
      )}
    </div>
  );
}