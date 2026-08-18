import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Plus, Pencil, Trash2, GripVertical } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ActivityVisualLayoutEditor } from '@/components/admin/activity-visual/ActivityVisualLayoutEditor';

interface Assessment {
  id: number;
  title_ar: string;
  title_en?: string;
}

interface Category {
  id: number;
  name_ar: string;
  name_en?: string;
}

interface Skill {
  id: number;
  name_ar: string;
}

interface RelatedValueSkill {
  id: number;
  name?: string;
  title?: string;
  skill_id?: number | null;
}

interface CareerPath {
  id: number;
  name: string;
  type: string;
  category_id: number;
}

interface Step {
  id: number;
  title_ar: string;
  title_en: string;
  type: string;
  order: number;
  is_primary: boolean;
  duration_hours?: number | null;
  grade_upper?: number | null;
  grade_lower?: number | null;
  approval_indicator: string;
  criterion_upper_ar?: string | null;
  criterion_lower_ar?: string | null;
  config_json?: Record<string, unknown> | null;
  is_active: boolean;
  submissions_count?: number;
  station_id?: number | null;
}

interface StationGroup {
  id: number;
  title_ar: string;
  title_en: string;
  order: number;
  activities: Step[];
}

// The map itself now lives in @/types/journey so the student views can read it
// without pulling this admin page (and AdminLayout) into their bundle. Imported
// as well as re-exported: `export { x } from` alone would leave no local binding
// for the two uses below.
import { STEP_TYPE_LABELS } from '@/types/journey';
import { useEnglishFields } from '@/hooks/useEnglishFields';

export { STEP_TYPE_LABELS };

/** Hidden from the create/edit type dropdown — use attendance instead */
const HIDDEN_STEP_TYPES = new Set(['reflection_ambassador']);

const TYPE_BADGE_COLORS: Record<string, string> = {
  attendance:      'bg-blue-100 text-blue-800',
  attendance_workshop: 'bg-sky-100 text-sky-800',
  assessment:      'bg-purple-100 text-purple-800',
  passport:        'bg-amber-100 text-amber-800',
  badge:           'bg-green-100 text-green-800',
  progress_report: 'bg-gray-100 text-gray-800',
  final_report:    'bg-gray-100 text-gray-800',
};

const emptyForm = {
  title_ar: '',
  title_en: '',
  type: 'attendance',
  is_primary: false,
  duration_hours: '',
  grade_upper: '',
  grade_lower: '',
  approval_indicator: 'facilitator_dropdown',
  criterion_upper_ar: '',
  criterion_lower_ar: '',
  // type-specific
  subtype: 'ambassador',
  prompt_ar: '',
  prompt_en: '',
  assessment_id: '',
  assessment_type: 'pre',
  top_skills_count: '3',
  facilitator_options_ar: [] as string[],
};

type FormState = typeof emptyForm;

function buildConfigJson(form: FormState): Record<string, unknown> | null {
  const facilitatorExtra = form.approval_indicator === 'facilitator_dropdown' && form.facilitator_options_ar.length
    ? { facilitator_options_ar: form.facilitator_options_ar }
    : {};

  switch (form.type) {
    case 'reflection_ambassador':
    case 'reflection_space':
      return { prompt_ar: form.prompt_ar, prompt_en: form.prompt_en, ...facilitatorExtra };
    case 'guided_reading':
      return { prompts: [], ...facilitatorExtra };
    case 'skill_plan':
      return { prompt_ar: form.prompt_ar, prompt_en: form.prompt_en, ...facilitatorExtra };
    case 'community_forum':
      return { fields: ['description', 'uses_in_life', 'impact_on_society'], ...facilitatorExtra };
    case 'knowledge_map':
      return { fields: ['skill_name', 'concept_objective', 'associated_values', 'governing_principles', 'how_to_use', 'mature_behaviors', 'application_contexts'], ...facilitatorExtra };
    case 'compass':
      return { top_skills_count: Number(form.top_skills_count) || 3, ...facilitatorExtra };
    case 'assessment_pre':
      return { assessment_id: form.assessment_id ? Number(form.assessment_id) : null, assessment_type: 'pre', ...facilitatorExtra };
    case 'assessment_post':
      return { assessment_id: form.assessment_id ? Number(form.assessment_id) : null, assessment_type: 'post', ...facilitatorExtra };
    default:
      return Object.keys(facilitatorExtra).length ? facilitatorExtra : null;
  }
}

function FacilitatorTagsInput({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [input, setInput] = useState('');

  const add = () => {
    const val = input.trim();
    if (val && !tags.includes(val)) onChange([...tags, val]);
    setInput('');
  };

  const remove = (i: number) => onChange(tags.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-1">
      <Label>خيارات الميسر <span className="text-muted-foreground text-xs">(اختياري)</span></Label>
      <div className="flex flex-wrap gap-1.5 min-h-[36px] rounded-md border bg-background px-2 py-1.5" dir="rtl">
        {tags.map((tag, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-sm">
            {tag}
            <button type="button" onClick={() => remove(i)} className="text-muted-foreground hover:text-destructive leading-none">×</button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[100px] bg-transparent text-sm text-right outline-none placeholder:text-muted-foreground"
          placeholder="اكتب خياراً ثم Enter…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          onBlur={add}
          dir="rtl"
        />
      </div>
    </div>
  );
}

function TypeConfigFields({ form, setForm, assessments }: { form: FormState; setForm: (f: FormState) => void; assessments: Assessment[] }) {
  const { enabled: enFields, arLabel } = useEnglishFields();

  switch (form.type) {
    case 'reflection_ambassador':
    case 'reflection_space':
      return (
        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {form.type === 'reflection_ambassador' ? 'إعدادات مجالس السفراء' : 'إعدادات مساحات التأمل'}
          </p>
          <div className="space-y-1">
            <Label>{arLabel('التعليمات للطالب')}</Label>
            <Textarea dir="rtl" className="text-right" rows={2} value={form.prompt_ar} onChange={e => setForm({ ...form, prompt_ar: e.target.value })} />
          </div>
          {enFields && (
            <div className="space-y-1">
              <Label>التعليمات للطالب (إنجليزي)</Label>
              <Textarea dir="ltr" className="text-left" rows={2} value={form.prompt_en} onChange={e => setForm({ ...form, prompt_en: e.target.value })} />
            </div>
          )}
        </div>
      );
    case 'skill_plan':
      return (
        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">إعدادات الخطة المهارية</p>
          <div className="space-y-1">
            <Label>{arLabel('التعليمات للطالب')}</Label>
            <Textarea dir="rtl" className="text-right" rows={2} value={form.prompt_ar} onChange={e => setForm({ ...form, prompt_ar: e.target.value })} />
          </div>
          {enFields && (
            <div className="space-y-1">
              <Label>التعليمات للطالب (إنجليزي)</Label>
              <Textarea dir="ltr" className="text-left" rows={2} value={form.prompt_en} onChange={e => setForm({ ...form, prompt_en: e.target.value })} />
            </div>
          )}
        </div>
      );
    case 'compass':
      return (
        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">إعدادات البوصلة المهارية</p>
          <div className="space-y-1">
            <Label>عدد المهارات الأعلى تقييماً</Label>
            <Input
              dir="rtl"
              className="text-right"
              type="number"
              min={1}
              max={10}
              value={form.top_skills_count}
              onChange={e => setForm({ ...form, top_skills_count: e.target.value })}
            />
          </div>
        </div>
      );
    case 'guided_reading':
      return (
        <div className="border-t pt-3">
          <p className="text-xs text-muted-foreground pt-2">التعليمات للقراءة الموجهة تُحدَّد ديناميكياً من فئات القياس المرتبط.</p>
        </div>
      );
    case 'community_forum':
    case 'knowledge_map':
    case 'attendance':
    case 'attendance_workshop':
    case 'passport':
    case 'badge':
    case 'progress_report':
    case 'nominations_view':
    case 'final_report':
      return null;
    default:
      return null;
  }
}

export default function StepListPage() {
  const { enabled: enFields } = useEnglishFields();
  const { journeyId, stationId, phaseId } = useParams<{ journeyId: string; stationId: string; phaseId: string }>();
  const navigate = useNavigate();
  const sid = Number(stationId);
  const pid = Number(phaseId);
  const jid = Number(journeyId);

  // Two modes: station steps (default) or phase overview of all station activities.
  // Phase mode lists every activity under the phase's stations, grouped by station.
  const isPhaseMode = !!phaseId;
  const noun = 'النشاط';
  const nounIndef = 'نشاط';

  const [steps, setSteps] = useState<Step[]>([]);
  const [stationGroups, setStationGroups] = useState<StationGroup[]>([]);
  const [createStationId, setCreateStationId] = useState<number | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [guidedReadingCategories, setGuidedReadingCategories] = useState<Category[]>([]);
  const [fallbackCategories, setFallbackCategories] = useState<Category[]>([]);
  const [knowledgeMapSkills, setKnowledgeMapSkills] = useState<Skill[]>([]);
  const [knowledgeMapRelatedValues, setKnowledgeMapRelatedValues] = useState<RelatedValueSkill[]>([]);
  const [compassCareerPaths, setCompassCareerPaths] = useState<CareerPath[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState('details');
  const [editingStep, setEditingStep] = useState<Step | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Step | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  const resolveStationId = (step?: Step | null): number | null => {
    if (!isPhaseMode) return sid || null;
    return step?.station_id ?? createStationId;
  };

  // A plain "نشاط" has no approval indicator and no criteria.
  const isPlainStep = form.type === 'step';

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      if (isPhaseMode) {
        const stationsRes = await adminApi.journeyStations.list(pid);
        const stations = ((stationsRes.data as { data: StationGroup[] }).data
          ?? stationsRes.data as StationGroup[])
          .slice()
          .sort((a, b) => a.order - b.order);

        const groups = await Promise.all(
          stations.map(async (station) => {
            const stepsRes = await adminApi.journeySteps.list(station.id);
            const activities = ((stepsRes.data as { data: Step[] }).data ?? stepsRes.data as Step[])
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((step) => ({ ...step, station_id: station.id }));
            return {
              id: station.id,
              title_ar: station.title_ar,
              title_en: station.title_en,
              order: station.order,
              activities,
            };
          }),
        );

        setStationGroups(groups);
        setSteps(groups.flatMap((g) => g.activities));
        setCreateStationId((prev) => prev ?? groups[0]?.id ?? null);
      } else {
        const res = await adminApi.journeySteps.list(sid);
        const s = (res.data as { data: Step[] }).data ?? res.data as Step[];
        setStationGroups([]);
        setSteps(s.sort((a, b) => a.order - b.order));
      }
    } catch {
      toast.error('فشل تحميل الأنشطة');
    } finally {
      setLoading(false);
    }
  }, [isPhaseMode, sid, pid]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    adminApi.assessments.list({ per_page: 100 })
      .then(r => {
        const list = (r.data as { data: Assessment[] }).data ?? r.data as Assessment[];
        setAssessments(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    adminApi.categories.list({ per_page: 100 })
      .then(response => {
        const data = response.data as { data?: Category[] } | Category[];
        const categories = Array.isArray(data) ? data : data.data ?? [];
        setFallbackCategories(categories);
      })
      .catch(() => setFallbackCategories([]));
  }, []);

  useEffect(() => {
    adminApi.skills.list({ per_page: 200 })
      .then(response => {
        const data = response.data as { data?: Skill[] } | Skill[];
        setKnowledgeMapSkills(Array.isArray(data) ? data : data.data ?? []);
      })
      .catch(() => setKnowledgeMapSkills([]));

    adminApi.relatedValueSkills.list({ per_page: 500 })
      .then(response => {
        const data = response.data as { data?: RelatedValueSkill[] } | RelatedValueSkill[];
        setKnowledgeMapRelatedValues(Array.isArray(data) ? data : data.data ?? []);
      })
      .catch(() => setKnowledgeMapRelatedValues([]));

    adminApi.careerPaths.list({ per_page: 500 })
      .then(response => {
        const data = response.data as { data?: CareerPath[] } | CareerPath[];
        setCompassCareerPaths(Array.isArray(data) ? data : data.data ?? []);
      })
      .catch(() => setCompassCareerPaths([]));
  }, []);

  useEffect(() => {
    const preAssessmentStep = steps.find(step =>
      step.type === 'assessment_pre'
      || (step.type === 'assessment' && step.config_json?.assessment_type === 'pre'),
    );
    const assessmentId = Number(preAssessmentStep?.config_json?.assessment_id ?? 0);
    if (!assessmentId) {
      setGuidedReadingCategories([]);
      return;
    }

    let active = true;
    adminApi.assessmentCategories.list(assessmentId)
      .then(response => {
        if (!active) return;
        const data = response.data as { data?: Category[] } | Category[];
        const categories = Array.isArray(data) ? data : data.data ?? [];
        setGuidedReadingCategories(categories);
      })
      .catch(() => {
        if (active) setGuidedReadingCategories([]);
      });

    return () => { active = false; };
  }, [steps]);

  const resolveType = (s: Step): string => {
    if (s.type === 'assessment') {
      return s.config_json?.assessment_type === 'post' ? 'assessment_post' : 'assessment_pre';
    }
    return s.type;
  };

  const formFromStep = (s: Step): FormState => ({
    title_ar: s.title_ar,
    title_en: s.title_en,
    type: resolveType(s),
    is_primary: s.is_primary,
    duration_hours: String(s.duration_hours ?? ''),
    grade_upper: String(s.grade_upper ?? ''),
    grade_lower: String(s.grade_lower ?? ''),
    approval_indicator: s.approval_indicator,
    criterion_upper_ar: s.criterion_upper_ar ?? '',
    criterion_lower_ar: s.criterion_lower_ar ?? '',
    prompt_ar: (s.config_json?.prompt_ar as string) ?? '',
    prompt_en: (s.config_json?.prompt_en as string) ?? '',
    assessment_id: String(s.config_json?.assessment_id ?? ''),
    assessment_type: (s.config_json?.assessment_type as string) ?? 'pre',
    subtype: (s.config_json?.subtype as string) ?? 'ambassador',
    top_skills_count: String(s.config_json?.top_skills_count ?? '3'),
    facilitator_options_ar: (() => {
      const raw = s.config_json?.facilitator_options_ar;
      if (Array.isArray(raw)) return raw as string[];
      if (typeof raw === 'string' && raw) return raw.split('\n').map((x: string) => x.trim()).filter(Boolean);
      return [];
    })(),
  });

  const openCreate = (stationIdForCreate?: number) => {
    if (isPhaseMode) {
      const target = stationIdForCreate ?? createStationId ?? stationGroups[0]?.id ?? null;
      if (!target) {
        toast.error('أضف محطة أولاً قبل إنشاء نشاط');
        return;
      }
      setCreateStationId(target);
    }
    setEditingStep(null);
    setForm(emptyForm);
    setFieldErrors({});
    setSheetTab('details');
    setSheetOpen(true);
  };

  const openEdit = (s: Step) => {
    setEditingStep(s);
    if (s.station_id) setCreateStationId(s.station_id);
    setForm(formFromStep(s));
    setFieldErrors({});
    setSheetTab('details');
    setSheetOpen(true);
  };

  const save = async () => {
    const stationId = resolveStationId(editingStep);
    if (!stationId) {
      toast.error(isPhaseMode ? 'اختر المحطة أولاً' : 'تعذّر تحديد المحطة');
      return;
    }

    setSaving(true);
    const payload = {
      title_ar: form.title_ar,
      title_en: form.title_en,
      type: form.type,
      is_primary: form.is_primary,
      duration_hours: form.duration_hours !== '' ? Number(form.duration_hours) : null,
      grade_upper: form.grade_upper !== '' ? Number(form.grade_upper) : null,
      grade_lower: form.grade_lower !== '' ? Number(form.grade_lower) : null,
      approval_indicator: isPlainStep ? null : form.approval_indicator,
      criterion_upper_ar: isPlainStep ? null : (form.criterion_upper_ar || null),
      criterion_lower_ar: isPlainStep ? null : (form.criterion_lower_ar || null),
      config_json: buildConfigJson(form),
    };
    try {
      if (editingStep) {
        await adminApi.journeySteps.update(stationId, editingStep.id, payload);
        toast.success(`تم تحديث ${noun}`);
      } else {
        await adminApi.journeySteps.create(stationId, payload);
        toast.success(`تمت إضافة ${noun}`);
      }
      setSheetOpen(false);
      load();
    } catch (err) {
      handleFormError(err, setFieldErrors, `فشل حفظ ${noun}`);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const stationId = resolveStationId(deleteTarget);
    if (!stationId) {
      toast.error(`فشل حذف ${noun}`);
      return;
    }
    try {
      await adminApi.journeySteps.remove(stationId, deleteTarget.id);
      toast.success(`تم حذف ${noun}`);
      setDeleteTarget(null);
      load();
    } catch {
      toast.error(`فشل حذف ${noun}`);
    }
  };

  const visualEditorActivity = editingStep
    ? {
        ...editingStep,
        config_json: editingStep.type === 'guided_reading'
          ? {
              ...(editingStep.config_json ?? {}),
              prompts: (guidedReadingCategories.length ? guidedReadingCategories : fallbackCategories).map(category => ({
                category_id: category.id,
                name_ar: category.name_ar,
                name_en: category.name_en,
              })),
            }
          : editingStep.type === 'community_forum'
            ? {
                ...(editingStep.config_json ?? {}),
                categories: fallbackCategories.map(category => ({
                  id: category.id,
                  name_ar: category.name_ar,
                  name_en: category.name_en,
                })),
              }
            : editingStep.type === 'knowledge_map'
              ? {
                  ...(editingStep.config_json ?? {}),
                  skills: knowledgeMapSkills.map(skill => ({
                    id: skill.id,
                    name_ar: skill.name_ar,
                  })),
                  related_values: knowledgeMapRelatedValues.map(value => ({
                    id: value.id,
                    name: value.name ?? value.title ?? `قيمة ${value.id}`,
                    skill_id: value.skill_id ?? null,
                  })),
                }
              : editingStep.type === 'compass'
                ? {
                    ...(editingStep.config_json ?? {}),
                    compass: {
                      categories: fallbackCategories.map(category => ({
                        category_id: category.id,
                        name_ar: category.name_ar,
                        name_en: category.name_en,
                      })),
                    },
                    categories: fallbackCategories.map(category => ({
                      category_id: category.id,
                      name_ar: category.name_ar,
                      name_en: category.name_en,
                    })),
                    skills: knowledgeMapSkills.map(skill => ({
                      id: skill.id,
                      name_ar: skill.name_ar,
                    })),
                    career_paths: compassCareerPaths.map(path => ({
                      id: path.id,
                      name: path.name,
                      type: path.type,
                      category_id: path.category_id,
                    })),
                  }
            : editingStep.config_json,
      }
    : null;

  // Simple drag-and-drop reorder (station mode only — phase view is grouped by station)
  const handleDragStart = (id: number) => setDragging(id);
  const handleDragOver = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    if (isPhaseMode || dragging === null || dragging === targetId) return;
    setSteps(prev => {
      const from = prev.findIndex(s => s.id === dragging);
      const to = prev.findIndex(s => s.id === targetId);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };
  const handleDragEnd = async () => {
    if (isPhaseMode) {
      setDragging(null);
      return;
    }
    setDragging(null);
    try {
      await adminApi.journeySteps.reorder(sid, steps.map(s => s.id));
    } catch {
      toast.error('فشل حفظ الترتيب');
    }
  };

  const renderStepRow = (step: Step, opts?: { draggable?: boolean }) => (
    <div
      key={step.id}
      draggable={opts?.draggable}
      onDragStart={opts?.draggable ? () => handleDragStart(step.id) : undefined}
      onDragOver={opts?.draggable ? (e) => handleDragOver(e, step.id) : undefined}
      onDragEnd={opts?.draggable ? handleDragEnd : undefined}
      className={cn(
        'flex items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-opacity',
        opts?.draggable && 'cursor-grab active:cursor-grabbing',
        dragging === step.id && 'opacity-50',
      )}
    >
      {opts?.draggable && <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />}
      <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">
        {step.order}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium">{step.title_ar}</span>
          {step.is_primary && <Badge className="text-xs bg-amber-100 text-amber-800 hover:bg-amber-100">رئيسي</Badge>}
          <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', TYPE_BADGE_COLORS[step.type] ?? 'bg-slate-100 text-slate-700')}>
            {STEP_TYPE_LABELS[step.type] ?? step.type}
          </span>
        </div>
        <div className="text-xs text-muted-foreground pt-2 mt-0.5">
          {step.grade_upper != null && `الأعلى: ${step.grade_upper}`}
          {step.grade_lower != null && ` · الأقل: ${step.grade_lower}`}
          {step.grade_upper == null && step.grade_lower == null && 'بدون درجة'}
          {step.duration_hours != null && ` · ${step.duration_hours} ساعة`}
          {step.approval_indicator && ` · ${step.approval_indicator === 'automated' ? 'آلي' : 'ميسر'}`}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button size="sm" variant="ghost" onClick={() => openEdit(step)}>
          <Pencil className="h-3 w-3" />
        </Button>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(step)}>
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/journeys/${journeyId}`)}>
            <ArrowRight className="h-4 w-4 ml-1" />
            محرر الرحلة
          </Button>
          <span className="text-muted-foreground">/</span>
          <h1 className="text-xl font-bold">{isPhaseMode ? 'أنشطة المرحلة' : 'أنشطة المحطة'}</h1>
        </div>

        {isPhaseMode && (
          <p className="text-sm text-muted-foreground rounded-lg border border-dashed px-4 py-2 bg-muted/30">
            جميع أنشطة المحطات داخل هذه المرحلة — مجمّعة باسم المحطة مع إمكانية التعديل والحذف.
          </p>
        )}

        {!isPhaseMode && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">اسحب لإعادة الترتيب</p>
            <Button size="sm" onClick={() => openCreate()}>
              <Plus className="h-4 w-4 ml-1" />
              إضافة {nounIndef}
            </Button>
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>
        ) : isPhaseMode ? (
          stationGroups.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground rounded-lg border border-dashed">
              لا توجد محطات في هذه المرحلة — أضف محطة من محرر الرحلة أولاً
            </div>
          ) : (
            <div className="space-y-6">
              {stationGroups.map((group) => (
                <section key={group.id} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold">{group.title_ar}</h2>
                      {group.title_en && (
                        <p className="text-xs text-muted-foreground">{group.title_en}</p>
                      )}
                    </div>
                    <Button size="sm" variant="outline" onClick={() => openCreate(group.id)}>
                      <Plus className="h-3 w-3 ml-1" />
                      إضافة نشاط
                    </Button>
                  </div>
                  {group.activities.length === 0 ? (
                    <div className="text-center py-6 text-sm text-muted-foreground rounded-lg border border-dashed">
                      لا توجد أنشطة في هذه المحطة
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {group.activities.map((step) => renderStepRow(step))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )
        ) : steps.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground rounded-lg border border-dashed">
            {`لا توجد أنشطة — أضف ${nounIndef} للبدء`}
          </div>
        ) : (
          <div className="space-y-2">
            {steps.map((step) => renderStepRow(step, { draggable: true }))}
          </div>
        )}
      </div>

      {/* Step Form Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-full sm:max-w-6xl overflow-y-auto" dir="rtl">
          <SheetHeader>
            <SheetTitle>{editingStep ? `تعديل ${noun}` : `إضافة ${nounIndef}`}</SheetTitle>
          </SheetHeader>
          <Tabs value={sheetTab} onValueChange={setSheetTab} className="mt-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="details">بيانات النشاط</TabsTrigger>
              <TabsTrigger value="visual" disabled={!editingStep}>التصميم التفاعلي</TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="space-y-4">
            {isPhaseMode && !editingStep && (
              <div className="space-y-1">
                <Label>المحطة *</Label>
                <Select
                  value={createStationId ? String(createStationId) : ''}
                  onValueChange={(v) => setCreateStationId(Number(v))}
                  dir="rtl"
                >
                  <SelectTrigger>
                    <SelectValue placeholder="اختر المحطة" />
                  </SelectTrigger>
                  <SelectContent>
                    {stationGroups.map((g) => (
                      <SelectItem key={g.id} value={String(g.id)}>{g.title_ar}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {isPhaseMode && editingStep && (
              <p className="text-sm text-muted-foreground rounded-md border px-3 py-2 bg-muted/30">
                المحطة: {stationGroups.find((g) => g.id === editingStep.station_id)?.title_ar ?? '—'}
              </p>
            )}
            {/* Common fields */}
            <div className="space-y-1">
              <Label>العنوان بالعربية *</Label>
              <Input
                dir="rtl"
                className={cn('text-right', fieldErrors.title_ar && 'border-destructive')}
                value={form.title_ar}
                onChange={e => { clearFieldError('title_ar'); setForm({ ...form, title_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.title_ar} />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label>العنوان بالإنجليزية</Label>
                <Input
                  dir="ltr"
                  className={cn('text-left', fieldErrors.title_en && 'border-destructive')}
                  value={form.title_en}
                  onChange={e => { clearFieldError('title_en'); setForm({ ...form, title_en: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.title_en} />
              </div>
            )}
            <div className="space-y-1">
              <Label>نوع النشاط *</Label>
              <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
                <SelectTrigger dir="rtl" className={cn('text-right [&>span]:text-right', fieldErrors.type && 'border-destructive')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  {Object.entries(STEP_TYPE_LABELS)
                    .filter(([v]) => !HIDDEN_STEP_TYPES.has(v))
                    .map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError msg={fieldErrors.type} />
            </div>
            {(form.type === 'assessment_pre' || form.type === 'assessment_post') && (
              <div className="space-y-1">
                <Label>القياس المرتبط</Label>
                <Select value={form.assessment_id} onValueChange={v => setForm({ ...form, assessment_id: v })}>
                  <SelectTrigger dir="rtl" className="text-right [&>span]:text-right">
                    <SelectValue placeholder={assessments.length ? 'اختر القياس' : 'لا توجد قياسات'} />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    {assessments.map(a => (
                      <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label>المدة (بالساعات) <span className="text-muted-foreground text-xs">(اختياري)</span></Label>
              <Input
                dir="rtl"
                className="text-right"
                type="number"
                min={0}
                step="0.5"
                value={form.duration_hours}
                onChange={e => setForm({ ...form, duration_hours: e.target.value })}
              />
            </div>
            {!isPlainStep && (
              <div className="space-y-1">
                <Label>مؤشر الاعتماد *</Label>
                <Select value={form.approval_indicator} onValueChange={v => setForm({ ...form, approval_indicator: v })}>
                  <SelectTrigger dir="rtl" className="text-right [&>span]:text-right">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="facilitator_dropdown">ميسر (dropdown)</SelectItem>
                    <SelectItem value="automated">آلي</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {!isPlainStep && form.approval_indicator === 'facilitator_dropdown' && (
              <FacilitatorTagsInput
                tags={form.facilitator_options_ar}
                onChange={tags => setForm({ ...form, facilitator_options_ar: tags })}
              />
            )}
            <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5 bg-muted/30">
              <Switch
                id="is_primary"
                checked={form.is_primary}
                onCheckedChange={v => setForm({ ...form, is_primary: v, grade_lower: v ? '' : form.grade_lower })}
                className="data-[state=checked]:bg-green-500"
              />
              <Label htmlFor="is_primary" className={cn('cursor-pointer', form.is_primary && 'text-green-700 font-medium')}>
                نشاط رئيسي — يُمنح الطالب الدرجة الكاملة تلقائياً
              </Label>
            </div>
            <div className={cn('grid gap-3', form.is_primary ? 'grid-cols-1' : 'grid-cols-2')}>
              <div className="space-y-1">
                <Label>الدرجة الأعلى</Label>
                <Input
                  dir="rtl"
                  className="text-right"
                  type="number"
                  min={0}
                  value={form.grade_upper}
                  onChange={e => setForm({ ...form, grade_upper: e.target.value })}
                />
              </div>
              {!form.is_primary && (
                <div className="space-y-1">
                  <Label>الدرجة الأقل</Label>
                  <Input
                    dir="rtl"
                    className="text-right"
                    type="number"
                    min={0}
                    value={form.grade_lower}
                    onChange={e => setForm({ ...form, grade_lower: e.target.value })}
                  />
                </div>
              )}
            </div>
            {!isPlainStep && (
              <div className="space-y-1">
                <Label>معيار المؤثر (الأعلى)</Label>
                <Textarea
                  dir="rtl"
                  className="text-right"
                  rows={2}
                  placeholder="وصف معيار الحصول على الدرجة الأعلى"
                  value={form.criterion_upper_ar}
                  onChange={e => setForm({ ...form, criterion_upper_ar: e.target.value })}
                />
              </div>
            )}
            {!isPlainStep && (
              <div className="space-y-1">
                <Label>معيار العادي (الأقل)</Label>
                <Textarea
                  dir="rtl"
                  className="text-right"
                  rows={2}
                  placeholder="وصف معيار الحصول على الدرجة الأقل"
                  value={form.criterion_lower_ar}
                  onChange={e => setForm({ ...form, criterion_lower_ar: e.target.value })}
                />
              </div>
            )}

            {/* Type-specific config */}
            <TypeConfigFields form={form} setForm={setForm} assessments={assessments} />

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button variant="outline" onClick={() => setSheetOpen(false)}>إلغاء</Button>
              <Button onClick={save} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
            </div>
            </TabsContent>
            <TabsContent value="visual">
              {visualEditorActivity ? (
                <ActivityVisualLayoutEditor activity={visualEditorActivity} />
              ) : (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  احفظ النشاط أولا، ثم افتح تبويب التصميم التفاعلي لرفع الصورة وتحديد أماكن العناصر.
                </div>
              )}
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف {noun}</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{deleteTarget?.title_ar}"؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse">
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90">حذف</AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
