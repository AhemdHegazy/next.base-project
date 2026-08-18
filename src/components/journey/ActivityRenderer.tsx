import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Lock, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import { CelebrationBurst } from '@/components/journey/CelebrationBurst';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ReflectionResultsBarChart } from '@/components/journey/ReflectionResultsChart';
import type { StepSubmissionSummary } from '@/types/journey';
import { resolveActivity, type ActivityResource } from './activityRegistry';
import { shouldRenderVisualActivity } from '@/lib/activity-visual-layout';
import { relatedValueStillValid, relatedValuesForSkill } from '@/lib/knowledge-map-related-values';
import { ActivityVisualCanvas, type AssessmentVisualAction } from './ActivityVisualCanvas';
import { JourneyWorkshopMaterials } from './steps/JourneyWorkshopMaterials';
import Unsupported from './steps/Unsupported';
import { REFLECTION_MIN_LENGTH } from './steps/reflectionTypes';
import { COMMUNITY_FORUM_FIELDS } from './steps/CommunityForumContentView';
import { APPLIED_CONTEXTS } from './steps/KnowledgeMapContentView';
import { ScoreProgressBar, clampPct } from './ScoreProgressBar';

export interface ActivityRendererProps {
  activity: ActivityResource;
  submission: StepSubmissionSummary | null;
  onRefresh: () => void;
  assessmentAction?: AssessmentVisualAction;
}

interface ReflectionCategoryScore {
  category?: { id: number; name_ar: string } | null;
  score_percentage: number;
  earned_points?: number;
  total_points?: number;
  level?: { name_ar: string; color?: string | null } | null;
}

interface ReflectionSkillScore {
  skill_id: number;
  skill_name_ar: string;
  score_percentage: number;
  earned_points?: number;
  total_points?: number;
  category?: { id: number; name_ar: string } | null;
}

interface GuidedReadingPrompt {
  category_id: number;
  name_ar: string;
  name_en?: string;
  prompt_ar?: string | null;
  score_percentage?: number | null;
}

interface GuidedReadingResponse {
  category_id: number;
  name_ar: string;
  reflection: string;
  questions: string;
}

interface CommunityForumCategory {
  id: number;
  name_ar: string;
  name_en?: string;
}

type CommunityForumField = (typeof COMMUNITY_FORUM_FIELDS)[number]['key'];

type CommunityForumAnswers = Record<CommunityForumField, string>;

interface CommunityForumResponse extends CommunityForumAnswers {
  category_id: number;
  name_ar: string;
}

interface KnowledgeMapSkill {
  id: number;
  name_ar: string;
  /** The skill's domain — scopes which related values it may offer. */
  category_id: number;
}

interface KnowledgeMapRelatedValue {
  id: number;
  name: string;
  /** null ⇒ a domain-wide value, offered for every skill in `category_id`. */
  skill_id: number | null;
  category_id: number;
}

interface KnowledgeMapVisualValue {
  expectations: string;
  skill_id: string;
  definition_and_goal: string;
  related_value_id: string;
  governing_principles: string;
  mature_behaviors: string;
  applied_context: string;
  improvement_after_applying: string;
}

interface CompassCategory {
  category_id: number;
  name_ar: string;
  score_percentage?: number | null;
  earned_points?: number | null;
  total_points?: number | null;
  level?: { name_ar: string; color?: string | null } | null;
}

function compassCategoryLabel(category: CompassCategory): string {
  const parts = [category.name_ar];
  if (category.earned_points != null) {
    parts.push(String(category.earned_points));
  }
  if (category.level?.name_ar) {
    parts.push(category.level.name_ar);
  }
  return parts.join(' · ');
}

interface CompassSkill {
  id: number;
  name_ar: string;
}

interface CompassCareerPath {
  id: number;
  name: string;
  type: 'path' | 'role' | string;
  category_id: number;
}

interface CompassVisualValue {
  top_performing_categories: string[];
  skills_drawn_to: string[];
  skills_actually_applied: string[];
  skills_with_impact: string[];
  chosen_category_id: string;
  chosen_path_id: string;
  chosen_role_id: string;
}

function safeScores<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function safeGuidedReadingPrompts(value: unknown): GuidedReadingPrompt[] {
  return Array.isArray(value)
    ? (value as GuidedReadingPrompt[]).filter(prompt => Number(prompt.category_id) > 0)
    : [];
}

function initialGuidedReadingResponses(value: Record<string, unknown>, prompts: GuidedReadingPrompt[]): Record<number, GuidedReadingResponse> {
  const responses: Record<number, GuidedReadingResponse> = {};
  prompts.forEach(prompt => {
    responses[prompt.category_id] = {
      category_id: prompt.category_id,
      name_ar: prompt.name_ar,
      reflection: '',
      questions: '',
    };
  });

  const rows = Array.isArray(value.responses) ? value.responses as Partial<GuidedReadingResponse>[] : [];
  rows.forEach(row => {
    const categoryId = Number(row.category_id);
    if (!categoryId) return;
    responses[categoryId] = {
      category_id: categoryId,
      name_ar: String(row.name_ar ?? responses[categoryId]?.name_ar ?? prompts.find(prompt => prompt.category_id === categoryId)?.name_ar ?? `مجال ${categoryId}`),
      reflection: typeof row.reflection === 'string' ? row.reflection : '',
      questions: typeof row.questions === 'string' ? row.questions : '',
    };
  });

  return responses;
}

function safeCommunityForumCategories(value: unknown): CommunityForumCategory[] {
  return Array.isArray(value)
    ? (value as CommunityForumCategory[]).filter(category => Number(category.id) > 0)
    : [];
}

function emptyCommunityForumAnswers(): CommunityForumAnswers {
  return {
    description: '',
    uses_in_practical_and_daily_life: '',
    impact_on_individual_society: '',
  };
}

function initialCommunityForumResponses(value: Record<string, unknown>, categories: CommunityForumCategory[]): Record<number, CommunityForumAnswers> {
  const responses: Record<number, CommunityForumAnswers> = {};
  categories.forEach(category => {
    responses[category.id] = emptyCommunityForumAnswers();
  });

  const rows = Array.isArray(value.categories) ? value.categories as Partial<CommunityForumResponse>[] : [];
  rows.forEach(row => {
    const categoryId = Number(row.category_id);
    if (!categoryId || !responses[categoryId]) return;
    responses[categoryId] = {
      description: typeof row.description === 'string' ? row.description : '',
      uses_in_practical_and_daily_life: typeof row.uses_in_practical_and_daily_life === 'string' ? row.uses_in_practical_and_daily_life : '',
      impact_on_individual_society: typeof row.impact_on_individual_society === 'string' ? row.impact_on_individual_society : '',
    };
  });

  return responses;
}

// `category_id` is coerced rather than trusted: the related-value filter is a
// strict equality on it, so a string id from the wire would silently match
// nothing and empty the dropdown.
function safeKnowledgeMapSkills(value: unknown): KnowledgeMapSkill[] {
  return Array.isArray(value)
    ? (value as KnowledgeMapSkill[])
      .filter(skill => Number(skill.id) > 0)
      .map(skill => ({ ...skill, id: Number(skill.id), category_id: Number(skill.category_id) }))
    : [];
}

function safeKnowledgeMapRelatedValues(value: unknown): KnowledgeMapRelatedValue[] {
  return Array.isArray(value)
    ? (value as KnowledgeMapRelatedValue[])
      .filter(item => Number(item.id) > 0)
      .map(item => ({
        ...item,
        id: Number(item.id),
        category_id: Number(item.category_id),
        skill_id: item.skill_id == null ? null : Number(item.skill_id),
      }))
    : [];
}

function initialKnowledgeMapValue(value: Record<string, unknown>): KnowledgeMapVisualValue {
  const contexts = Array.isArray(value.applied_contexts) ? value.applied_contexts : [];
  return {
    expectations: typeof value.expectations === 'string' ? value.expectations : '',
    skill_id: value.skill_id ? String(value.skill_id) : '',
    definition_and_goal: typeof value.definition_and_goal === 'string' ? value.definition_and_goal : '',
    related_value_id: value.related_value_id ? String(value.related_value_id) : '',
    governing_principles: typeof value.governing_principles === 'string' ? value.governing_principles : '',
    mature_behaviors: typeof value.mature_behaviors === 'string' ? value.mature_behaviors : '',
    applied_context: typeof contexts[0] === 'string' ? contexts[0] : '',
    improvement_after_applying: typeof value.improvement_after_applying === 'string' ? value.improvement_after_applying : '',
  };
}

function safeCompassCategories(value: unknown): CompassCategory[] {
  const rows = Array.isArray(value)
    ? value as CompassCategory[]
    : (value && typeof value === 'object' && Array.isArray((value as { categories?: unknown }).categories))
      ? (value as { categories: CompassCategory[] }).categories
      : [];

  return rows.filter(category => Number(category.category_id) > 0);
}

function safeCompassSkills(value: unknown): CompassSkill[] {
  return Array.isArray(value)
    ? (value as CompassSkill[]).filter(skill => Number(skill.id) > 0)
    : [];
}

function safeCompassCareerPaths(value: unknown): CompassCareerPath[] {
  return Array.isArray(value)
    ? (value as CompassCareerPath[]).filter(item => Number(item.id) > 0)
    : [];
}

function contentIds(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map(item => {
        if (typeof item === 'number' || typeof item === 'string') return String(item);
        if (item && typeof item === 'object' && 'id' in item) return String((item as { id?: unknown }).id ?? '');
        return '';
      }).filter(Boolean)
    : [];
}

function initialCompassValue(value: Record<string, unknown>, categories: CompassCategory[]): CompassVisualValue {
  return {
    top_performing_categories: contentIds(value.top_performing_categories).length
      ? contentIds(value.top_performing_categories)
      : categories.length === 1 ? [String(categories[0].category_id)] : [],
    skills_drawn_to: contentIds(value.skills_drawn_to),
    skills_actually_applied: contentIds(value.skills_actually_applied),
    skills_with_impact: contentIds(value.skills_with_impact),
    chosen_category_id: value.chosen_category_id ? String(value.chosen_category_id) : '',
    chosen_path_id: value.chosen_path && typeof value.chosen_path === 'object' && 'id' in value.chosen_path ? String((value.chosen_path as { id?: unknown }).id ?? '') : '',
    chosen_role_id: value.chosen_role && typeof value.chosen_role === 'object' && 'id' in value.chosen_role ? String((value.chosen_role as { id?: unknown }).id ?? '') : '',
  };
}

function chartColor(index: number, color?: string | null): string {
  if (color && /^#[0-9a-fA-F]{3,8}$/.test(color)) return color;
  return ['#2f8f89', '#4f7cac', '#d18b31', '#7f9f5c', '#8b5fbf', '#c75d5d'][index % 6];
}

function ReflectionAssessmentResultsDialog({
  open,
  onOpenChange,
  categories,
  skills,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: ReflectionCategoryScore[];
  skills: ReflectionSkillScore[];
}) {
  const rankedCategories = useMemo(
    () => [...categories].sort((a, b) => b.score_percentage - a.score_percentage),
    [categories],
  );
  const rankedSkills = useMemo(
    () => [...skills].sort((a, b) => b.score_percentage - a.score_percentage),
    [skills],
  );
  const categoryChart = rankedCategories.map((item, index) => ({
    name: item.category?.name_ar ?? `مجال ${index + 1}`,
    value: clampPct(item.score_percentage),
    color: chartColor(index, item.level?.color),
  }));
  const skillChart = rankedSkills.slice(0, 10).map((item, index) => ({
    name: item.skill_name_ar,
    value: clampPct(item.score_percentage),
    color: chartColor(index),
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        scrollable={false}
        className="max-w-5xl w-[calc(100vw-2rem)] sm:w-full p-0 gap-0 flex flex-col max-h-[min(90vh,820px)] overflow-hidden [&>button]:left-4 [&>button]:right-auto [&>button]:end-auto"
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-border/60 bg-muted/20 text-right">
          <DialogTitle className="text-lg font-semibold text-right w-full pe-8">
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary shrink-0" />
              نتائج القياس المهاري
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="journey-results-scroll flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-8">
          {rankedCategories.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground text-right">المجالات</h3>
              <div className="rounded-xl border bg-card p-4">
                <ReflectionResultsBarChart data={categoryChart} labelWidth={176} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rankedCategories.map((item, index) => (
                  <div key={item.category?.id ?? index} className="rounded-xl border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold">{item.category?.name_ar ?? 'مجال'}</span>
                      <span className="text-sm font-bold text-primary tabular-nums">{Math.round(clampPct(item.score_percentage))}%</span>
                    </div>
                    <ScoreProgressBar pct={item.score_percentage} color={item.level?.color ?? undefined} />
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                      <span>{item.level?.name_ar ?? ''}</span>
                      {item.earned_points != null && item.total_points != null && (
                        <span dir="ltr">{item.earned_points} / {item.total_points}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {rankedSkills.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground text-right">المهارات</h3>
              <div className="rounded-xl border bg-card p-4">
                <ReflectionResultsBarChart data={skillChart} labelWidth={200} minHeight={220} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rankedSkills.map((item, index) => (
                  <div key={item.skill_id} className="rounded-xl border bg-card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-semibold leading-snug">{item.skill_name_ar}</span>
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-primary tabular-nums">
                        {index === 0 && <Trophy className="h-3.5 w-3.5" />}
                        {Math.round(clampPct(item.score_percentage))}%
                      </span>
                    </div>
                    <ScoreProgressBar pct={item.score_percentage} color={chartColor(index)} />
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                      <span>{item.category?.name_ar ?? ''}</span>
                      {item.earned_points != null && item.total_points != null && (
                        <span dir="ltr">{item.earned_points} / {item.total_points}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The one component that turns a normalised `activity` + `submission` into a
 * rendered step. It resolves the type from the registry, derives the unified
 * `{ config, value, status, readOnly, onSave }` contract, and owns everything the
 * individual step components shouldn't: the draft/submit save calls, the lock
 * gate, the celebration, and the submitted/approved status chrome. Components
 * stay pure — they render `config` and edit `value`, nothing else.
 */
export function ActivityRenderer({ activity, submission, onRefresh, assessmentAction }: ActivityRendererProps) {
  const [celebrate, setCelebrate] = useState(false);
  const [visualReflectionText, setVisualReflectionText] = useState('');
  const [visualReflectionSaving, setVisualReflectionSaving] = useState(false);
  const [visualReflectionSubmitting, setVisualReflectionSubmitting] = useState(false);
  const [reflectionResultsOpen, setReflectionResultsOpen] = useState(false);
  const [guidedReadingResponses, setGuidedReadingResponses] = useState<Record<number, GuidedReadingResponse>>({});
  const [guidedReadingSaving, setGuidedReadingSaving] = useState(false);
  const [guidedReadingSubmitting, setGuidedReadingSubmitting] = useState(false);
  const [communityExpectations, setCommunityExpectations] = useState('');
  const [communityForumResponses, setCommunityForumResponses] = useState<Record<number, CommunityForumAnswers>>({});
  const [communityForumSaving, setCommunityForumSaving] = useState(false);
  const [communityForumSubmitting, setCommunityForumSubmitting] = useState(false);
  const [knowledgeMapValue, setKnowledgeMapValue] = useState<KnowledgeMapVisualValue>(() => initialKnowledgeMapValue({}));
  const [knowledgeMapSaving, setKnowledgeMapSaving] = useState(false);
  const [knowledgeMapSubmitting, setKnowledgeMapSubmitting] = useState(false);
  const [compassValue, setCompassValue] = useState<CompassVisualValue>(() => initialCompassValue({}, []));
  const [compassSaving, setCompassSaving] = useState(false);
  const [compassSubmitting, setCompassSubmitting] = useState(false);
  /** False until the canvas reports the student is on the last worksheet slide. */
  const [visualOnLastPage, setVisualOnLastPage] = useState(false);

  const handleVisualStationChange = useCallback((info: { isLast: boolean }) => {
    setVisualOnLastPage(info.isLast);
  }, []);

  const onSave = useCallback(
    async (value: Record<string, unknown>, { mode }: { mode: 'draft' | 'submit' }) => {
      if (mode === 'draft') {
        // Silent autosave: no toast, no reload — the student keeps typing undisturbed.
        await studentApi.steps.save(activity.id, value);
        return;
      }

      await studentApi.steps.submit(activity.id, value);
      setCelebrate(true);
      toast.success('تم الإرسال للمراجعة');
      onRefresh();
    },
    [activity.id, onRefresh],
  );

  const status = submission?.status ?? 'not_started';
  const readOnly = status === 'submitted' || status === 'approved';
  const renderVisual = shouldRenderVisualActivity(activity.type, activity.visual_layout);
  const def = resolveActivity(activity.type);

  const value = useMemo(
    () => (submission?.content_json ?? def?.emptyValue(activity.config) ?? {}) as Record<string, unknown>,
    [activity.config, def, submission?.content_json],
  );
  const Component = def?.component;
  const isVisualReflection = renderVisual && ['reflection', 'reflection_ambassador', 'reflection_space'].includes(activity.type);
  const isVisualGuidedReading = renderVisual && activity.type === 'guided_reading';
  const isVisualCommunityForum = renderVisual && activity.type === 'community_forum';
  const isVisualKnowledgeMap = renderVisual && activity.type === 'knowledge_map';
  const isVisualCompass = renderVisual && activity.type === 'compass';
  const guidedReadingPrompts = useMemo(
    () => safeGuidedReadingPrompts(activity.config.prompts),
    [activity.config.prompts],
  );
  const communityForumCategories = useMemo(
    () => safeCommunityForumCategories(activity.config.categories),
    [activity.config.categories],
  );
  const knowledgeMapSkills = useMemo(
    () => safeKnowledgeMapSkills(activity.config.skills),
    [activity.config.skills],
  );
  const knowledgeMapRelatedValues = useMemo(
    () => safeKnowledgeMapRelatedValues(activity.config.related_values),
    [activity.config.related_values],
  );
  const selectedKnowledgeSkillId = knowledgeMapValue.skill_id ? Number(knowledgeMapValue.skill_id) : null;
  // The chosen skill's own values plus the domain-wide ones from that skill's
  // domain — nothing from another skill or another domain, and nothing at all
  // until a skill is chosen.
  const availableKnowledgeRelatedValues = useMemo(
    () => relatedValuesForSkill(knowledgeMapRelatedValues, knowledgeMapSkills, selectedKnowledgeSkillId),
    [knowledgeMapRelatedValues, knowledgeMapSkills, selectedKnowledgeSkillId],
  );
  const compassCategories = useMemo(
    () => safeCompassCategories(activity.config.compass ?? activity.config.categories),
    [activity.config.compass, activity.config.categories],
  );
  const compassSkills = useMemo(
    () => safeCompassSkills(activity.config.skills),
    [activity.config.skills],
  );
  const compassCareerPaths = useMemo(
    () => safeCompassCareerPaths(activity.config.career_paths),
    [activity.config.career_paths],
  );
  const selectedCompassCategoryId = compassValue.chosen_category_id ? Number(compassValue.chosen_category_id) : null;
  const compassPathOptions = useMemo(
    () => compassCareerPaths.filter(item => item.category_id === selectedCompassCategoryId && item.type === 'path'),
    [compassCareerPaths, selectedCompassCategoryId],
  );
  const compassRoleOptions = useMemo(
    () => compassCareerPaths.filter(item => item.category_id === selectedCompassCategoryId && item.type === 'role'),
    [compassCareerPaths, selectedCompassCategoryId],
  );
  const reflectionCategories = useMemo(
    () => safeScores<ReflectionCategoryScore>(activity.config.pre_category_scores),
    [activity.config.pre_category_scores],
  );
  const reflectionSkills = useMemo(
    () => safeScores<ReflectionSkillScore>(activity.config.pre_skill_scores),
    [activity.config.pre_skill_scores],
  );
  const hasReflectionResults = isVisualReflection && (reflectionCategories.length > 0 || reflectionSkills.length > 0);

  const communityForumComplete = useMemo(() => {
    if (!communityExpectations.trim()) return false;
    if (communityForumCategories.length === 0) return false;
    return communityForumCategories.every((category) => {
      const row = communityForumResponses[category.id] ?? emptyCommunityForumAnswers();
      return COMMUNITY_FORUM_FIELDS.every((field) => row[field.key]?.trim());
    });
  }, [communityExpectations, communityForumCategories, communityForumResponses]);

  const knowledgeMapComplete = useMemo(() => {
    const textOk = [
      knowledgeMapValue.expectations,
      knowledgeMapValue.definition_and_goal,
      knowledgeMapValue.governing_principles,
      knowledgeMapValue.mature_behaviors,
      knowledgeMapValue.improvement_after_applying,
    ].every((text) => text.trim().length >= 3);
    return textOk
      && Boolean(knowledgeMapValue.skill_id)
      && Boolean(knowledgeMapValue.applied_context);
  }, [knowledgeMapValue]);

  // Reset last-page gate when switching activities / leaving visual mode.
  useEffect(() => {
    if (!isVisualCommunityForum && !isVisualKnowledgeMap) {
      setVisualOnLastPage(true);
      return;
    }
    setVisualOnLastPage(false);
  }, [activity.id, isVisualCommunityForum, isVisualKnowledgeMap]);

  useEffect(() => {
    if (!isVisualReflection) return;
    setVisualReflectionText(typeof value.text === 'string' ? value.text : '');
  }, [isVisualReflection, value.text]);

  const valueKey = JSON.stringify(value);

  useEffect(() => {
    if (!isVisualGuidedReading) return;
    setGuidedReadingResponses(initialGuidedReadingResponses(value, guidedReadingPrompts));
    // valueKey: only re-seed when server content actually changes (polling / refresh).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisualGuidedReading, valueKey, guidedReadingPrompts]);

  useEffect(() => {
    if (!isVisualCommunityForum) return;
    setCommunityExpectations(typeof value.community_expectations === 'string' ? value.community_expectations : '');
    setCommunityForumResponses(initialCommunityForumResponses(value, communityForumCategories));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisualCommunityForum, valueKey, communityForumCategories]);

  useEffect(() => {
    if (!isVisualKnowledgeMap) return;
    setKnowledgeMapValue(initialKnowledgeMapValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisualKnowledgeMap, valueKey]);

  useEffect(() => {
    if (!isVisualCompass) return;
    setCompassValue(initialCompassValue(value, compassCategories));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisualCompass, valueKey, compassCategories]);

  const saveVisualReflection = async () => {
    setVisualReflectionSaving(true);
    try {
      await onSave({ ...value, text: visualReflectionText }, { mode: 'draft' });
      toast.success('تم حفظ المسودة');
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setVisualReflectionSaving(false);
    }
  };

  const submitVisualReflection = async () => {
    if (visualReflectionText.trim().length < REFLECTION_MIN_LENGTH) {
      toast.error('يجب كتابة ما لا يقل عن 10 أحرف قبل الإرسال');
      return;
    }

    setVisualReflectionSubmitting(true);
    try {
      await onSave({ ...value, text: visualReflectionText }, { mode: 'submit' });
    } catch {
      toast.error('فشل إرسال التأمل');
    } finally {
      setVisualReflectionSubmitting(false);
    }
  };

  const updateGuidedReadingResponse = (categoryId: number, field: 'reflection' | 'questions', text: string) => {
    setGuidedReadingResponses(prev => {
      const prompt = guidedReadingPrompts.find(item => item.category_id === categoryId);
      const current = prev[categoryId] ?? {
        category_id: categoryId,
        name_ar: prompt?.name_ar ?? `مجال ${categoryId}`,
        reflection: '',
        questions: '',
      };
      return {
        ...prev,
        [categoryId]: { ...current, [field]: text },
      };
    });
  };

  const buildGuidedReadingPayload = () => guidedReadingPrompts.map(prompt => {
    const response = guidedReadingResponses[prompt.category_id];
    return {
      category_id: prompt.category_id,
      name_ar: prompt.name_ar,
      reflection: response?.reflection ?? '',
      questions: response?.questions ?? '',
    };
  });

  const saveVisualGuidedReading = async () => {
    setGuidedReadingSaving(true);
    try {
      await onSave({ responses: buildGuidedReadingPayload() }, { mode: 'draft' });
      toast.success('تم حفظ المسودة');
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setGuidedReadingSaving(false);
    }
  };

  const submitVisualGuidedReading = async () => {
    const payload = buildGuidedReadingPayload();
    if (payload.length === 0 || payload.some(row => row.reflection.trim().length < 5 || row.questions.trim().length < 5)) {
      toast.error('يجب تعبئة التأمل والأسئلة لكل مجال (5 أحرف على الأقل)');
      return;
    }

    setGuidedReadingSubmitting(true);
    try {
      await onSave({ responses: payload }, { mode: 'submit' });
    } catch {
      toast.error('فشل إرسال القراءة الموجهة');
    } finally {
      setGuidedReadingSubmitting(false);
    }
  };

  const updateCommunityForumResponse = (categoryId: number, field: CommunityForumField, text: string) => {
    setCommunityForumResponses(prev => ({
      ...prev,
      [categoryId]: {
        ...(prev[categoryId] ?? emptyCommunityForumAnswers()),
        [field]: text,
      },
    }));
  };

  const buildCommunityForumPayload = () => ({
    community_expectations: communityExpectations,
    categories: communityForumCategories.map(category => ({
      category_id: category.id,
      name_ar: category.name_ar,
      ...(communityForumResponses[category.id] ?? emptyCommunityForumAnswers()),
    })),
  });

  const saveVisualCommunityForum = async () => {
    setCommunityForumSaving(true);
    try {
      await onSave(buildCommunityForumPayload(), { mode: 'draft' });
      toast.success('تم حفظ المسودة');
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setCommunityForumSaving(false);
    }
  };

  const submitVisualCommunityForum = async () => {
    const payload = buildCommunityForumPayload();
    if (!payload.community_expectations.trim()) {
      toast.error('اكتب توقعاتك من المجتمع أولا');
      return;
    }
    // Name each missing field: with the visual layout the student can't tell which
    // box maps to which field, and a mis-bound layout leaves a field they can't
    // even see — a generic message would be a dead end in both cases.
    const missingFields = payload.categories.flatMap(row =>
      COMMUNITY_FORUM_FIELDS.filter(field => !row[field.key]?.trim())
        .map(field => `${row.name_ar} — ${field.label}`),
    );
    if (payload.categories.length === 0 || missingFields.length > 0) {
      toast.error(
        missingFields.length > 0
          ? `أكمل الحقول التالية قبل الإرسال: ${missingFields.join('، ')}`
          : 'يجب تعبئة جميع حقول المجالات قبل الإرسال',
      );
      return;
    }

    setCommunityForumSubmitting(true);
    try {
      await onSave(payload, { mode: 'submit' });
    } catch {
      toast.error('فشل إرسال مجتمع التطبيق');
    } finally {
      setCommunityForumSubmitting(false);
    }
  };

  const updateKnowledgeMapField = (field: keyof KnowledgeMapVisualValue, text: string) => {
    setKnowledgeMapValue(prev => {
      if (field !== 'skill_id') return { ...prev, [field]: text };
      // Drop a chosen value the new skill no longer offers — a domain-wide value
      // from the old domain included, or it stays selected but unlisted.
      const keepRelatedValue = relatedValueStillValid(
        knowledgeMapRelatedValues,
        knowledgeMapSkills,
        prev.related_value_id,
        text ? Number(text) : null,
      );
      return { ...prev, skill_id: text, related_value_id: keepRelatedValue ? prev.related_value_id : '' };
    });
  };

  const buildKnowledgeMapPayload = () => ({
    expectations: knowledgeMapValue.expectations,
    skill_id: knowledgeMapValue.skill_id ? Number(knowledgeMapValue.skill_id) : null,
    definition_and_goal: knowledgeMapValue.definition_and_goal,
    related_value_id: knowledgeMapValue.related_value_id ? Number(knowledgeMapValue.related_value_id) : null,
    governing_principles: knowledgeMapValue.governing_principles,
    mature_behaviors: knowledgeMapValue.mature_behaviors,
    applied_contexts: knowledgeMapValue.applied_context ? [knowledgeMapValue.applied_context] : [],
    improvement_after_applying: knowledgeMapValue.improvement_after_applying,
  });

  const saveVisualKnowledgeMap = async () => {
    setKnowledgeMapSaving(true);
    try {
      await onSave(buildKnowledgeMapPayload(), { mode: 'draft' });
      toast.success('تم حفظ المسودة');
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setKnowledgeMapSaving(false);
    }
  };

  const submitVisualKnowledgeMap = async () => {
    const payload = buildKnowledgeMapPayload();
    const textFields = [
      payload.expectations,
      payload.definition_and_goal,
      payload.governing_principles,
      payload.mature_behaviors,
      payload.improvement_after_applying,
    ];
    if (!payload.skill_id) {
      toast.error('اختر اسم المهارة أولا');
      return;
    }
    if (payload.applied_contexts.length === 0) {
      toast.error('اختر السياق التطبيقي للمهارة');
      return;
    }
    if (textFields.some(text => text.trim().length < 3)) {
      toast.error('يجب تعبئة جميع حقول خريطة المعرفة قبل الإرسال');
      return;
    }

    setKnowledgeMapSubmitting(true);
    try {
      await onSave(payload, { mode: 'submit' });
    } catch {
      toast.error('فشل إرسال خريطة المعرفة');
    } finally {
      setKnowledgeMapSubmitting(false);
    }
  };

  const updateCompassField = (field: keyof CompassVisualValue, next: string | string[]) => {
    setCompassValue(prev => {
      if (field !== 'chosen_category_id') return { ...prev, [field]: next };
      const categoryId = Array.isArray(next) ? (next[0] ?? '') : next;
      return {
        ...prev,
        chosen_category_id: categoryId,
        chosen_path_id: prev.chosen_category_id === categoryId ? prev.chosen_path_id : '',
        chosen_role_id: prev.chosen_category_id === categoryId ? prev.chosen_role_id : '',
      };
    });
  };

  const compassIds = (items: string[]) => items.map(item => Number(item)).filter(Boolean);

  const buildCompassPayload = () => ({
    top_performing_categories: compassIds(compassValue.top_performing_categories),
    skills_drawn_to: compassIds(compassValue.skills_drawn_to),
    skills_actually_applied: compassIds(compassValue.skills_actually_applied),
    skills_with_impact: compassIds(compassValue.skills_with_impact),
    chosen_category_id: compassValue.chosen_category_id ? Number(compassValue.chosen_category_id) : null,
    chosen_path_id: compassValue.chosen_path_id ? Number(compassValue.chosen_path_id) : null,
    chosen_role_id: compassValue.chosen_role_id ? Number(compassValue.chosen_role_id) : null,
  });

  const saveVisualCompass = async () => {
    setCompassSaving(true);
    try {
      await onSave(buildCompassPayload(), { mode: 'draft' });
      toast.success('تم حفظ المسودة');
    } catch {
      toast.error('فشل حفظ المسودة');
    } finally {
      setCompassSaving(false);
    }
  };

  const submitVisualCompass = async () => {
    const payload = buildCompassPayload();
    if (!payload.top_performing_categories.length) { toast.error('اختر أعلى المجالات أداءً'); return; }
    if (!payload.skills_drawn_to.length) { toast.error('اختر المهارات التي تميل لها'); return; }
    if (!payload.skills_actually_applied.length) { toast.error('اختر المهارات التي تطبقها فعليًا'); return; }
    if (!payload.skills_with_impact.length) { toast.error('اختر المهارات التي يظهر فيها تأثير'); return; }
    if (!payload.chosen_category_id) { toast.error('اختر مجال المسار المستقبلي'); return; }

    setCompassSubmitting(true);
    try {
      await onSave(payload, { mode: 'submit' });
    } catch {
      toast.error('فشل إرسال البوصلة المهارية');
    } finally {
      setCompassSubmitting(false);
    }
  };

  if (activity.locked) {
    return (
      <div
        dir="rtl"
        className="flex items-center gap-2 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground"
      >
        <Lock className="h-4 w-4 shrink-0" />
        هذا النشاط مقفل — أكمل الأنشطة السابقة لفتحه.
      </div>
    );
  }

  if (!def && !renderVisual) return <Unsupported type={activity.type} />;

  return (
    <div className="space-y-4">
      <CelebrationBurst show={celebrate} onDone={() => setCelebrate(false)} />

      {hasReflectionResults && (
        <div className="flex justify-start" dir="ltr">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2"
            dir="rtl"
            onClick={() => setReflectionResultsOpen(true)}
            aria-label="عرض نتائج القياس المهاري"
          >
            <BarChart3 className="h-4 w-4" />
            نتائج القياس
          </Button>
        </div>
      )}

      {renderVisual ? (
        <>
        <ActivityVisualCanvas
          layout={activity.visual_layout}
          activityType={activity.type}
          status={status}
          assessmentAction={assessmentAction}
          onStationChange={
            isVisualCommunityForum || isVisualKnowledgeMap
              ? handleVisualStationChange
              : undefined
          }
          reflectionField={isVisualReflection ? {
            value: visualReflectionText,
            onChange: setVisualReflectionText,
            readOnly,
          } : undefined}
          guidedReadingFields={isVisualGuidedReading
            ? guidedReadingPrompts.flatMap(prompt => ([
                {
                  categoryId: prompt.category_id,
                  field: 'reflection' as const,
                  value: guidedReadingResponses[prompt.category_id]?.reflection ?? '',
                  onChange: (text: string) => updateGuidedReadingResponse(prompt.category_id, 'reflection', text),
                  readOnly,
                },
                {
                  categoryId: prompt.category_id,
                  field: 'questions' as const,
                  value: guidedReadingResponses[prompt.category_id]?.questions ?? '',
                  onChange: (text: string) => updateGuidedReadingResponse(prompt.category_id, 'questions', text),
                  readOnly,
                },
              ]))
            : undefined}
          communityForumFields={isVisualCommunityForum
            ? [
                {
                  field: 'community_expectations' as const,
                  value: communityExpectations,
                  onChange: setCommunityExpectations,
                  readOnly,
                },
                ...communityForumCategories.flatMap(category =>
                  COMMUNITY_FORUM_FIELDS.map(field => ({
                    categoryId: category.id,
                    field: field.key,
                    value: communityForumResponses[category.id]?.[field.key] ?? '',
                    onChange: (text: string) => updateCommunityForumResponse(category.id, field.key, text),
                    readOnly,
                  })),
                ),
              ]
            : undefined}
          knowledgeMapFields={isVisualKnowledgeMap
            ? [
                {
                  field: 'expectations' as const,
                  value: knowledgeMapValue.expectations,
                  onChange: (text: string) => updateKnowledgeMapField('expectations', text),
                  readOnly,
                },
                {
                  field: 'skill_id' as const,
                  value: knowledgeMapValue.skill_id,
                  onChange: (text: string) => updateKnowledgeMapField('skill_id', text),
                  readOnly,
                  options: knowledgeMapSkills.map(skill => ({ value: String(skill.id), label: skill.name_ar })),
                },
                {
                  field: 'related_value_id' as const,
                  value: knowledgeMapValue.related_value_id,
                  onChange: (text: string) => updateKnowledgeMapField('related_value_id', text),
                  readOnly,
                  options: availableKnowledgeRelatedValues.map(item => ({ value: String(item.id), label: item.name })),
                },
                {
                  field: 'definition_and_goal' as const,
                  value: knowledgeMapValue.definition_and_goal,
                  onChange: (text: string) => updateKnowledgeMapField('definition_and_goal', text),
                  readOnly,
                },
                {
                  field: 'governing_principles' as const,
                  value: knowledgeMapValue.governing_principles,
                  onChange: (text: string) => updateKnowledgeMapField('governing_principles', text),
                  readOnly,
                },
                {
                  field: 'mature_behaviors' as const,
                  value: knowledgeMapValue.mature_behaviors,
                  onChange: (text: string) => updateKnowledgeMapField('mature_behaviors', text),
                  readOnly,
                },
                {
                  field: 'applied_context' as const,
                  value: knowledgeMapValue.applied_context,
                  onChange: (text: string) => updateKnowledgeMapField('applied_context', text),
                  readOnly,
                  options: [...APPLIED_CONTEXTS].map(context => ({ value: context, label: context })),
                },
                {
                  field: 'improvement_after_applying' as const,
                  value: knowledgeMapValue.improvement_after_applying,
                  onChange: (text: string) => updateKnowledgeMapField('improvement_after_applying', text),
                  readOnly,
                },
              ]
            : undefined}
          compassFields={isVisualCompass
            ? [
                {
                  field: 'top_performing_categories' as const,
                  value: compassValue.top_performing_categories,
                  onChange: (next) => updateCompassField('top_performing_categories', next),
                  readOnly,
                  options: compassCategories.map(category => ({
                    value: String(category.category_id),
                    label: compassCategoryLabel(category),
                  })),
                },
                {
                  field: 'skills_drawn_to' as const,
                  value: compassValue.skills_drawn_to,
                  onChange: (next) => updateCompassField('skills_drawn_to', next),
                  readOnly,
                  options: compassSkills.map(skill => ({ value: String(skill.id), label: skill.name_ar })),
                },
                {
                  field: 'skills_actually_applied' as const,
                  value: compassValue.skills_actually_applied,
                  onChange: (next) => updateCompassField('skills_actually_applied', next),
                  readOnly,
                  options: compassSkills.map(skill => ({ value: String(skill.id), label: skill.name_ar })),
                },
                {
                  field: 'skills_with_impact' as const,
                  value: compassValue.skills_with_impact,
                  onChange: (next) => updateCompassField('skills_with_impact', next),
                  readOnly,
                  options: compassSkills.map(skill => ({ value: String(skill.id), label: skill.name_ar })),
                },
                {
                  field: 'chosen_category_id' as const,
                  value: compassValue.chosen_category_id,
                  onChange: (next) => updateCompassField('chosen_category_id', next),
                  readOnly,
                  options: compassCategories.map(category => ({ value: String(category.category_id), label: category.name_ar })),
                },
                {
                  field: 'chosen_path_id' as const,
                  value: compassValue.chosen_path_id,
                  onChange: (next) => updateCompassField('chosen_path_id', next),
                  readOnly,
                  options: compassPathOptions.map(path => ({ value: String(path.id), label: path.name })),
                },
                {
                  field: 'chosen_role_id' as const,
                  value: compassValue.chosen_role_id,
                  onChange: (next) => updateCompassField('chosen_role_id', next),
                  readOnly,
                  options: compassRoleOptions.map(role => ({ value: String(role.id), label: role.name })),
                },
              ]
            : undefined}
        />
        {/* Visual canvas replaces AttendanceStep — keep workshop materials below it. */}
        {activity.type === 'attendance_workshop' && (
          <div className="mt-4">
            <JourneyWorkshopMaterials />
          </div>
        )}
        </>
      ) : Component ? (
        <Component
          config={activity.config}
          value={value}
          status={status}
          readOnly={readOnly}
          onSave={onSave}
        />
      ) : (
        <Unsupported type={activity.type} />
      )}

      {hasReflectionResults && (
        <ReflectionAssessmentResultsDialog
          open={reflectionResultsOpen}
          onOpenChange={setReflectionResultsOpen}
          categories={reflectionCategories}
          skills={reflectionSkills}
        />
      )}

      {status === 'submitted' && (
        <p className="text-center text-sm text-amber-600">تم الإرسال — في انتظار اعتماد الميسر</p>
      )}

      {isVisualReflection && !readOnly && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveVisualReflection}
            disabled={visualReflectionSaving || visualReflectionSubmitting}
            className="flex-1"
          >
            {visualReflectionSaving ? 'جارٍ الحفظ…' : 'حفظ مسودة'}
          </Button>
          <Button
            type="button"
            onClick={submitVisualReflection}
            disabled={visualReflectionSaving || visualReflectionSubmitting}
            className="flex-1"
          >
            {visualReflectionSubmitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {isVisualGuidedReading && !readOnly && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveVisualGuidedReading}
            disabled={guidedReadingSaving || guidedReadingSubmitting}
            className="flex-1"
          >
            {guidedReadingSaving ? 'جارٍ الحفظ…' : 'حفظ مسودة'}
          </Button>
          <Button
            type="button"
            onClick={submitVisualGuidedReading}
            disabled={guidedReadingSaving || guidedReadingSubmitting}
            className="flex-1"
          >
            {guidedReadingSubmitting ? 'جارٍ الإرسال…' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {isVisualCommunityForum && !readOnly && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveVisualCommunityForum}
            disabled={communityForumSaving || communityForumSubmitting}
            className="flex-1"
          >
            {communityForumSaving ? 'جارٍ الحفظ...' : 'حفظ كمسودة'}
          </Button>
          <Button
            type="button"
            onClick={submitVisualCommunityForum}
            disabled={
              communityForumSaving
              || communityForumSubmitting
              || !visualOnLastPage
              || !communityForumComplete
            }
            className="flex-1"
          >
            {communityForumSubmitting ? 'جارٍ الإرسال...' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {isVisualKnowledgeMap && !readOnly && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveVisualKnowledgeMap}
            disabled={knowledgeMapSaving || knowledgeMapSubmitting}
            className="flex-1"
          >
            {knowledgeMapSaving ? 'جارٍ الحفظ...' : 'حفظ كمسودة'}
          </Button>
          <Button
            type="button"
            onClick={submitVisualKnowledgeMap}
            disabled={
              knowledgeMapSaving
              || knowledgeMapSubmitting
              || !visualOnLastPage
              || !knowledgeMapComplete
            }
            className="flex-1"
          >
            {knowledgeMapSubmitting ? 'جارٍ الإرسال...' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {isVisualCompass && !readOnly && (
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={saveVisualCompass}
            disabled={compassSaving || compassSubmitting}
            className="flex-1"
          >
            {compassSaving ? 'جارٍ الحفظ...' : 'حفظ كمسودة'}
          </Button>
          <Button
            type="button"
            onClick={submitVisualCompass}
            disabled={compassSaving || compassSubmitting}
            className="flex-1"
          >
            {compassSubmitting ? 'جارٍ الإرسال...' : 'إرسال للمراجعة'}
          </Button>
        </div>
      )}

      {status === 'approved' && (
        <div className="space-y-1 rounded-xl border border-green-200 bg-green-50/60 p-4 dark:bg-green-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-semibold text-green-700 dark:text-green-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                تم اعتماد النشاط
              </p>
              {submission?.grade_awarded != null && (
                <p className="text-sm">
                  درجتك:{' '}
                  <span className="font-bold inline-block" dir="ltr">
                    {activity.grade.upper != null
                      ? `${submission.grade_awarded} / ${activity.grade.upper}`
                      : submission.grade_awarded}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ActivityRenderer;
