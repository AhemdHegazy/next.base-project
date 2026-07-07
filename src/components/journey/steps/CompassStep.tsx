import { useState } from 'react';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import type { StepData } from '@/pages/student/StepViewPage';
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
}

export default function CompassStep({ step, submission, readOnly, onRefresh, topSkills }: Props) {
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

  const updatePlan = (idx: number, plan: string) =>
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, action_plan: plan } : r));

  const submit = async () => {
    if (rows.some(r => r.action_plan.trim().length < 5)) {
      toast.error('يجب كتابة خطة تطوير لكل مهارة');
      return;
    }
    setSaving(true);
    try {
      await studentApi.steps.submit(step.id, { skills: rows });
      toast.success('تم إرسال البوصلة المهارية');
      onRefresh();
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSaving(false);
    }
  };

  if (skills.length === 0 && !submission?.content_json) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        يجب إكمال القياس القبلي أولاً لتظهر مهاراتك هنا.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        فيما يلي مهاراتك الأعلى من القياس القبلي — حدد خطة تطوير لكل مهارة.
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

      {!readOnly && (
        <Button onClick={submit} disabled={saving} className="w-full">
          {saving ? 'جارٍ الإرسال…' : 'إرسال البوصلة المهارية'}
        </Button>
      )}
    </div>
  );
}
