import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  Award,
  BookOpenCheck,
  ClipboardList,
  Edit3,
  Footprints,
  ListChecks,
  Plus,
  Quote,
  Send,
  Star,
  Target,
  Trash2,
  TrendingUp,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import {
  PLAN_ITEM_TYPE_LABELS,
  PLAN_ITEM_TYPES_WITH_CATEGORY,
  SECTION_ADD_BUTTON_LABELS,
  SECTION_GROUPS,
  SECTION_MODAL_TITLES,
  type AssessmentCategoryScore,
  type AssessmentSummary,
  type Plan,
  type PlanItemType,
  type PlanOptions,
  type PlanSection,
  type PlanWork,
} from '@/types/plan';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

/** One glyph per section kind, so two kinds sharing a card stay tellable apart. */
const ITEM_TYPE_ICONS: Record<PlanItemType, LucideIcon> = {
  strengths_point: Star,
  fields_of_development: TrendingUp,
  goals_selection: Target,
  followup_activities: ListChecks,
  followup_challenges: TriangleAlert,
  followup_future_steps: Footprints,
  guidelines: BookOpenCheck,
};

/**
 * The section kind each work-row field draws on, listed first in that field's
 * picker — a goal comes from the goals the student already chose, an activity
 * from the follow-up activities they already wrote, and so on.
 */
const FIELD_SOURCE: Record<'goal' | 'activity' | 'period' | 'support' | 'indicator', PlanItemType | null> = {
  goal: 'goals_selection',
  activity: 'followup_activities',
  period: null,
  support: null, // guidelines section retired
  indicator: 'followup_future_steps',
};

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
  plan: Plan | null;
  assessmentSummary: AssessmentSummary | null;
  planOptions: PlanOptions | null;
}

type SectionDraft = { item_type: PlanItemType; category_id: number | null; description: string };
type WorkDraft = {
  category_id: number | null;
  skill_id: number | null;
  goal: string;
  activity: string;
  period: string;
  support: string;
  indicator: string;
};

const emptySectionDraft: SectionDraft = { item_type: 'strengths_point', category_id: null, description: '' };

const needsSectionCategory = (type: PlanItemType) => PLAN_ITEM_TYPES_WITH_CATEGORY.includes(type);
const emptyWorkDraft: WorkDraft = {
  category_id: null,
  skill_id: null,
  goal: '',
  activity: '',
  period: '',
  support: '',
  indicator: '',
};

/**
 * Pulls text the student already wrote elsewhere in the plan into a work-row
 * field, so a row restates their own reflection instead of asking them to retype
 * it. The field's own source kind is listed first; the rest follow.
 */
function SectionPicker({
  sections,
  prefer,
  onPick,
}: {
  sections: PlanSection[];
  prefer: PlanItemType | null;
  onPick: (text: string) => void;
}) {
  const usable = sections.filter(s => s.description?.trim());
  if (usable.length === 0) return null;

  const ordered = [...usable].sort((a, b) => {
    if (a.item_type === b.item_type) return a.order - b.order;
    if (a.item_type === prefer) return -1;
    if (b.item_type === prefer) return 1;
    return 0;
  });

  return (
    <Select
      value=""
      onValueChange={id => {
        const picked = usable.find(s => String(s.id) === id);
        if (picked?.description) onPick(picked.description);
      }}
    >
      <SelectTrigger className="h-7 w-auto gap-1 border-dashed px-2 text-[11px] text-muted-foreground">
        <Quote className="h-3 w-3 shrink-0" />
        <SelectValue placeholder="اقتبس من أقسامك" />
      </SelectTrigger>
      <SelectContent className="max-w-sm">
        {ordered.map(s => {
          const Icon = ITEM_TYPE_ICONS[s.item_type];

          return (
            <SelectItem key={s.id} value={String(s.id)}>
              <span className="flex items-start gap-2">
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-[10px] text-muted-foreground">
                    {PLAN_ITEM_TYPE_LABELS[s.item_type]}
                  </span>
                  <span className="line-clamp-2 text-xs">{s.description}</span>
                </span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export default function SkillPlanStep({
  step,
  submission,
  readOnly,
  onRefresh,
  plan,
  assessmentSummary,
  planOptions,
}: Props) {
  const status = submission?.status ?? 'not_started';
  const isLockedByReview = status === 'submitted';
  const isApproved = status === 'approved';
  const editable = !readOnly && !isLockedByReview;

  const sections = useMemo(() => plan?.sections ?? [], [plan?.sections]);
  const works = useMemo(() => plan?.works ?? [], [plan?.works]);

  const [sectionDialog, setSectionDialog] = useState<{
    open: boolean;
    draft: SectionDraft;
    editing: PlanSection | null;
  }>({ open: false, draft: emptySectionDraft, editing: null });
  const [workDialog, setWorkDialog] = useState<{
    open: boolean;
    draft: WorkDraft;
    editing: PlanWork | null;
  }>({ open: false, draft: emptyWorkDraft, editing: null });

  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [workErrors, setWorkErrors] = useState<Record<string, string>>({});
  // Kept separate from sectionErrors: those belong to the add/edit dialog, which is
  // closed at submit time — routing submit 422s there left them invisible on the page.
  const [submitErrors, setSubmitErrors] = useState<Record<string, string>>({});
  const [savingSection, setSavingSection] = useState(false);
  const [savingWork, setSavingWork] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'section'; item: PlanSection }
    | { kind: 'work'; item: PlanWork }
    | null
  >(null);

  const clearSectionFieldError = (f: string) =>
    setSectionErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const clearWorkFieldError = (f: string) =>
    setWorkErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const openCreateSection = (itemType?: PlanItemType) => {
    setSectionErrors({});
    setSectionDialog({
      open: true,
      draft: {
        ...emptySectionDraft,
        item_type: itemType ?? 'strengths_point',
        category_id: null,
      },
      editing: null,
    });
  };
  const openEditSection = (s: PlanSection) => {
    setSectionErrors({});
    setSectionDialog({
      open: true,
      draft: {
        item_type: s.item_type,
        category_id: s.category_id ?? null,
        description: s.description ?? '',
      },
      editing: s,
    });
  };
  const closeSectionDialog = () => setSectionDialog(d => ({ ...d, open: false }));

  const openCreateWork = () => {
    setWorkErrors({});
    setWorkDialog({ open: true, draft: emptyWorkDraft, editing: null });
  };
  const openEditWork = (w: PlanWork) => {
    setWorkErrors({});
    setWorkDialog({
      open: true,
      draft: {
        category_id: w.category_id,
        skill_id: w.skill_id,
        goal: w.goal ?? '',
        activity: w.activity ?? '',
        period: w.period ?? '',
        support: w.support ?? '',
        indicator: w.indicator ?? '',
      },
      editing: w,
    });
  };
  const closeWorkDialog = () => setWorkDialog(d => ({ ...d, open: false }));

  const saveSection = async () => {
    const type = sectionDialog.draft.item_type;
    if (needsSectionCategory(type) && !sectionDialog.draft.category_id) {
      setSectionErrors({ category_id: 'يجب اختيار المجال' });
      toast.error('يوجد أخطاء في البيانات');
      return;
    }

    setSavingSection(true);
    try {
      const payload = {
        item_type: type,
        category_id: needsSectionCategory(type) ? sectionDialog.draft.category_id : null,
        description: sectionDialog.draft.description,
      };
      if (sectionDialog.editing) {
        await studentApi.skillPlan.sections.update(step.id, sectionDialog.editing.id, payload);
        toast.success('تم التحديث بنجاح');
      } else {
        await studentApi.skillPlan.sections.create(step.id, payload);
        toast.success('تمت الإضافة بنجاح');
      }
      // The submit complaint about this item_type is now satisfied — drop it rather
      // than leaving a stale red message above a section the student just filled.
      setSubmitErrors(p => { const n = { ...p }; delete n[payload.item_type]; delete n.plan; return n; });
      closeSectionDialog();
      onRefresh();
    } catch (err) {
      console.error(err);
      handleFormError(err, setSectionErrors, 'فشل حفظ القسم');
    } finally {
      setSavingSection(false);
    }
  };

  const saveWork = async () => {
    setSavingWork(true);
    try {
      const payload: Record<string, unknown> = {
        category_id: workDialog.draft.category_id,
        skill_id: workDialog.draft.skill_id,
        goal: workDialog.draft.goal,
        activity: workDialog.draft.activity || null,
        period: workDialog.draft.period || null,
        support: workDialog.draft.support || null,
        indicator: workDialog.draft.indicator || null,
      };
      if (workDialog.editing) {
        await studentApi.skillPlan.works.update(step.id, workDialog.editing.id, payload);
        toast.success('تم تحديث خطة العمل');
      } else {
        await studentApi.skillPlan.works.create(step.id, payload);
        toast.success('تمت إضافة خطة العمل');
      }
      setSubmitErrors(p => { const n = { ...p }; delete n.works; delete n.plan; return n; });
      closeWorkDialog();
      onRefresh();
    } catch (err) {
      console.error(err);
      handleFormError(err, setWorkErrors, 'فشل حفظ خطة العمل');
    } finally {
      setSavingWork(false);
    }
  };

  const askDeleteSection = (s: PlanSection) => setDeleteTarget({ kind: 'section', item: s });
  const askDeleteWork = (w: PlanWork) => setDeleteTarget({ kind: 'work', item: w });

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'section') {
        await studentApi.skillPlan.sections.remove(step.id, deleteTarget.item.id);
        toast.success('تم الحذف بنجاح');
      } else {
        await studentApi.skillPlan.works.remove(step.id, deleteTarget.item.id);
        toast.success('تم الحذف بنجاح');
      }
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    } finally {
      setDeleting(false);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitErrors({});
    try {
      await studentApi.steps.submit(step.id, {});
      toast.success('تم إرسال الخطة للمراجعة');
      onRefresh();
    } catch (err) {
      console.error(err);
      // The API rejects per item_type (strengths_point / fields_of_development /
      // works / plan); these render against the section they name.
      handleFormError(err, setSubmitErrors, 'فشل إرسال الخطة');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {submission?.teacher_note_ar && !isApproved && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm">
          <p className="text-xs font-medium text-amber-700 mb-1">طلب الميسر مراجعة الخطة</p>
          <p className="whitespace-pre-wrap">{submission.teacher_note_ar}</p>
        </div>
      )}

      <AssessmentSummaryCard summary={assessmentSummary} />

      {submitErrors.plan && (
        <div className="rounded-lg border border-destructive bg-destructive/5 p-3">
          <FieldError msg={submitErrors.plan} />
        </div>
      )}

      {SECTION_GROUPS.slice(0, 2).map(group => (
        <SectionGroup
          key={group.title}
          title={group.title}
          itemTypes={group.items}
          sections={sections}
          categories={planOptions?.categories ?? []}
          editable={editable}
          onAdd={openCreateSection}
          onEdit={openEditSection}
          onDelete={askDeleteSection}
          errors={submitErrors}
        />
      ))}

      <WorksTable
        works={works}
        categories={planOptions?.categories ?? []}
        skills={planOptions?.skills ?? []}
        editable={editable}
        onAdd={openCreateWork}
        onEdit={openEditWork}
        onDelete={askDeleteWork}
        error={submitErrors.works}
      />

      {SECTION_GROUPS.slice(2).map(group => (
        <SectionGroup
          key={group.title}
          title={group.title}
          itemTypes={group.items}
          sections={sections}
          categories={planOptions?.categories ?? []}
          editable={editable}
          onAdd={openCreateSection}
          onEdit={openEditSection}
          onDelete={askDeleteSection}
          errors={submitErrors}
        />
      ))}

      {editable && (
        <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-background/95 backdrop-blur border-t">
          <Button
            onClick={submit}
            disabled={submitting}
            className="w-full"
            size="lg"
          >
            <Send className="ml-2 h-4 w-4" />
            {submitting ? 'جارٍ الإرسال…' : 'إرسال الخطة للمراجعة'}
          </Button>
        </div>
      )}

      <Dialog open={sectionDialog.open} onOpenChange={o => !o && closeSectionDialog()}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>
              {(() => {
                const titles = SECTION_MODAL_TITLES[sectionDialog.draft.item_type];
                return sectionDialog.editing ? titles.edit : titles.create;
              })()}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pb-6">
            {needsSectionCategory(sectionDialog.draft.item_type) && (
              <div>
                <Label className="mb-1 block">المجال <span className="text-destructive">*</span></Label>
                <Select
                  value={sectionDialog.draft.category_id != null ? String(sectionDialog.draft.category_id) : ''}
                  onValueChange={v => {
                    clearSectionFieldError('category_id');
                    setSectionDialog(d => ({
                      ...d,
                      draft: { ...d.draft, category_id: v ? Number(v) : null },
                    }));
                  }}
                >
                  <SelectTrigger className={cn(sectionErrors.category_id && 'border-destructive')}>
                    <SelectValue placeholder="اختر المجال" />
                  </SelectTrigger>
                  <SelectContent>
                    {(planOptions?.categories ?? []).map(c => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError msg={sectionErrors.category_id} />
              </div>
            )}
            <div className="pb-2">
              <Label className="mb-1 block">الوصف</Label>
              <Textarea
                rows={5}
                value={sectionDialog.draft.description}
                onChange={e => {
                  clearSectionFieldError('description');
                  setSectionDialog(d => ({ ...d, draft: { ...d.draft, description: e.target.value } }));
                }}
                className={cn(sectionErrors.description && 'border-destructive')}
                placeholder="اكتب الوصف…"
              />
              <FieldError msg={sectionErrors.description} />
            </div>
          </div>
          <DialogFooter className="gap-2 !pt-4 !pb-4">
            <Button variant="outline" onClick={closeSectionDialog}>إلغاء</Button>
            <Button onClick={saveSection} disabled={savingSection}>
              {savingSection ? 'جارٍ الحفظ…' : sectionDialog.editing ? 'تحديث' : 'إضافة'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={workDialog.open} onOpenChange={o => !o && closeWorkDialog()}>
        <DialogContent className="max-w-2xl" dir="rtl">
          <DialogHeader>
            <DialogTitle>{workDialog.editing ? 'تعديل خطة عمل' : 'إضافة خطة عمل'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 block">المجال</Label>
              <Select
                value={workDialog.draft.category_id != null ? String(workDialog.draft.category_id) : ''}
                onValueChange={v => {
                  clearWorkFieldError('category_id');
                  clearWorkFieldError('skill_id');
                  const nextCategoryId = v ? Number(v) : null;
                  setWorkDialog(d => ({
                    ...d,
                    draft: {
                      ...d.draft,
                      category_id: nextCategoryId,
                      // Changing المجال invalidates a skill from another domain.
                      skill_id: null,
                    },
                  }));
                }}
              >
                <SelectTrigger className={cn(workErrors.category_id && 'border-destructive')}>
                  <SelectValue placeholder="اختر المجال" />
                </SelectTrigger>
                <SelectContent>
                  {(planOptions?.categories ?? []).map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError msg={workErrors.category_id} />
            </div>
            <div>
              <Label className="mb-1 block">المهارة</Label>
              <Select
                value={workDialog.draft.skill_id != null ? String(workDialog.draft.skill_id) : ''}
                onValueChange={v => {
                  clearWorkFieldError('skill_id');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, skill_id: v ? Number(v) : null } }));
                }}
                disabled={workDialog.draft.category_id == null}
              >
                <SelectTrigger className={cn(workErrors.skill_id && 'border-destructive')}>
                  <SelectValue placeholder={workDialog.draft.category_id == null ? 'اختر المجال أولاً' : 'اختر المهارة'} />
                </SelectTrigger>
                <SelectContent>
                  {(planOptions?.skills ?? [])
                    .filter(s => s.category_id === workDialog.draft.category_id)
                    .map(s => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <FieldError msg={workErrors.skill_id} />
            </div>
            <div className="md:col-span-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label>الهدف <span className="text-destructive">*</span></Label>
                <SectionPicker
                  sections={sections}
                  prefer={FIELD_SOURCE.goal}
                  onPick={text => {
                    clearWorkFieldError('goal');
                    setWorkDialog(d => ({ ...d, draft: { ...d.draft, goal: text } }));
                  }}
                />
              </div>
              <Textarea
                rows={2}
                value={workDialog.draft.goal}
                onChange={e => {
                  clearWorkFieldError('goal');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, goal: e.target.value } }));
                }}
                className={cn(workErrors.goal && 'border-destructive')}
              />
              <FieldError msg={workErrors.goal} />
            </div>
            <div className="md:col-span-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label>النشاط</Label>
                <SectionPicker
                  sections={sections}
                  prefer={FIELD_SOURCE.activity}
                  onPick={text => {
                    clearWorkFieldError('activity');
                    setWorkDialog(d => ({ ...d, draft: { ...d.draft, activity: text } }));
                  }}
                />
              </div>
              <Textarea
                rows={2}
                value={workDialog.draft.activity}
                onChange={e => {
                  clearWorkFieldError('activity');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, activity: e.target.value } }));
                }}
                className={cn(workErrors.activity && 'border-destructive')}
              />
              <FieldError msg={workErrors.activity} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label>الفترة</Label>
                <SectionPicker
                  sections={sections}
                  prefer={FIELD_SOURCE.period}
                  onPick={text => {
                    clearWorkFieldError('period');
                    setWorkDialog(d => ({ ...d, draft: { ...d.draft, period: text } }));
                  }}
                />
              </div>
              <Input
                value={workDialog.draft.period}
                onChange={e => {
                  clearWorkFieldError('period');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, period: e.target.value } }));
                }}
                className={cn(workErrors.period && 'border-destructive')}
                placeholder="مثال: أسبوعين"
              />
              <FieldError msg={workErrors.period} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label>الدعم</Label>
                <SectionPicker
                  sections={sections}
                  prefer={FIELD_SOURCE.support}
                  onPick={text => {
                    clearWorkFieldError('support');
                    setWorkDialog(d => ({ ...d, draft: { ...d.draft, support: text } }));
                  }}
                />
              </div>
              <Input
                value={workDialog.draft.support}
                onChange={e => {
                  clearWorkFieldError('support');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, support: e.target.value } }));
                }}
                className={cn(workErrors.support && 'border-destructive')}
                placeholder="مثال: الميسر"
              />
              <FieldError msg={workErrors.support} />
            </div>
            <div className="md:col-span-2 mb-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label>المؤشر</Label>
                <SectionPicker
                  sections={sections}
                  prefer={FIELD_SOURCE.indicator}
                  onPick={text => {
                    clearWorkFieldError('indicator');
                    setWorkDialog(d => ({ ...d, draft: { ...d.draft, indicator: text } }));
                  }}
                />
              </div>
              <Input
                value={workDialog.draft.indicator}
                onChange={e => {
                  clearWorkFieldError('indicator');
                  setWorkDialog(d => ({ ...d, draft: { ...d.draft, indicator: e.target.value } }));
                }}
                className={cn(workErrors.indicator && 'border-destructive')}
                placeholder="مثال: تسليم تقرير"
              />
              <FieldError msg={workErrors.indicator} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeWorkDialog}>إلغاء</Button>
            <Button onClick={saveWork} disabled={savingWork}>
              {savingWork ? 'جارٍ الحفظ…' : workDialog.editing ? 'تحديث' : 'إضافة'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && !deleting && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد الحذف</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.kind === 'work'
                ? 'هل تريد حذف خطة العمل هذه؟ لا يمكن التراجع عن هذا الإجراء.'
                : 'هل تريد حذف هذا العنصر؟ لا يمكن التراجع عن هذا الإجراء.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => { e.preventDefault(); void confirmDelete(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'جارٍ الحذف…' : 'حذف'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AssessmentSummaryCard({ summary }: { summary: AssessmentSummary | null }) {
  if (!summary) {
    return (
      <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
        لم يكتمل تقييم مرتبط بهذه الخطة بعد. ستظهر النتائج تلقائياً بعد إكمال التقييم السابق.
      </div>
    );
  }

  const attempt = summary.attempt;
  const levelColor = attempt?.level?.color ?? '#888';
  const totalPercent = attempt?.total_score_percentage ?? 0;

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2 text-base font-semibold">
        <Award className="h-5 w-5" />
        ملخص نتائج التقييم
      </div>

      {attempt && (
        <div className="flex items-center justify-between rounded-lg bg-muted/40 px-4 py-3">
          <div>
            <p className="text-xs text-muted-foreground pt-2">النتيجة الإجمالية</p>
            <p className="text-2xl font-bold" style={{ color: levelColor }}>
              {Math.round(totalPercent)}%
            </p>
          </div>
          {attempt.level && (
            <Badge style={{ backgroundColor: levelColor, color: '#fff' }}>
              {attempt.level.name_ar}
            </Badge>
          )}
        </div>
      )}

      {summary.category_scores.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">نتائج المجالات</p>
          <div className="grid gap-2 md:grid-cols-2">
            {summary.category_scores.map(cs => (
              <CategoryScoreRow key={cs.category_id} cs={cs} />
            ))}
          </div>
        </div>
      )}

      {summary.skill_scores.length > 0 && (
        <details className="rounded-lg border bg-muted/20 p-3">
          <summary className="cursor-pointer text-sm font-medium">نتائج المهارات ({summary.skill_scores.length})</summary>
          <div className="mt-3 grid gap-1">
            {summary.skill_scores.map(ss => (
              <div key={ss.skill_id} className="flex items-center justify-between text-xs">
                <span>{ss.name_ar}</span>
                <span style={{ color: ss.color ?? undefined }}>{Math.round(ss.score_percentage)}%</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function CategoryScoreRow({ cs }: { cs: AssessmentCategoryScore }) {
  const color = cs.level?.color ?? '#888';
  return (
    <div className="rounded-lg border p-3 text-sm space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-medium">{cs.name_ar ?? `مجال ${cs.category_id}`}</span>
        <span className="font-bold" style={{ color }}>{Math.round(cs.score_percentage)}%</span>
      </div>
      <div className="h-2 w-full rounded bg-muted">
        <div className="h-2 rounded" style={{ width: `${Math.min(100, cs.score_percentage)}%`, backgroundColor: color }} />
      </div>
      {cs.level?.name_ar && (
        <p className="text-xs text-muted-foreground pt-2">{cs.level.name_ar}</p>
      )}
      {cs.recommendations.length > 0 && (
        <div className="space-y-1 pt-1 border-t">
          {cs.recommendations.map(r => (
            <div key={r.id} className="text-xs leading-relaxed">
              {r.title_ar && <p className="font-medium">{r.title_ar}</p>}
              {r.body_ar && <p className="text-muted-foreground">{r.body_ar}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SectionGroup({
  title,
  itemTypes,
  sections,
  categories,
  editable,
  onAdd,
  onEdit,
  onDelete,
  errors,
}: {
  title: string;
  itemTypes: PlanItemType[];
  sections: PlanSection[];
  categories: { id: number; name_ar: string }[];
  editable: boolean;
  onAdd: (type: PlanItemType) => void;
  onEdit: (s: PlanSection) => void;
  onDelete: (s: PlanSection) => void;
  /** Submit-time 422s, keyed by item_type. Omitted by the read-only teacher preview. */
  errors?: Record<string, string>;
}) {
  const groupSections = sections.filter(s => itemTypes.includes(s.item_type));
  // The API rejects the plan per item_type, so surface each message against the
  // type it names rather than lumping them under the group heading.
  const groupErrors = itemTypes.filter(t => errors?.[t]);
  const categoryName = (id: number | null | undefined) =>
    id != null ? categories.find(c => c.id === id)?.name_ar ?? null : null;

  return (
    <div className={cn(
      'rounded-xl border bg-card p-5 space-y-3',
      groupErrors.length > 0 && 'border-destructive',
    )}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{title}</h3>
        {editable && (
          // Each button opens the dialog locked to that kind — no type picker inside.
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {itemTypes.map(t => {
              const Icon = ITEM_TYPE_ICONS[t];

              return (
                <Button key={t} size="sm" variant="outline" onClick={() => onAdd(t)}>
                  <Plus className="ml-1 h-3.5 w-3.5" />
                  <Icon className="ml-1 h-3.5 w-3.5" />
                  {SECTION_ADD_BUTTON_LABELS[t] ?? PLAN_ITEM_TYPE_LABELS[t]}
                </Button>
              );
            })}
          </div>
        )}
      </div>

      {groupErrors.map(t => (
        <FieldError key={t} msg={errors?.[t]} />
      ))}

      {groupSections.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا توجد عناصر بعد.</p>
      ) : (
        <ul className="space-y-2">
          {groupSections.map(s => {
            const Icon = ITEM_TYPE_ICONS[s.item_type];
            const cat = categoryName(s.category_id);

            return (
            <li key={s.id} className="rounded-lg border bg-background p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {PLAN_ITEM_TYPE_LABELS[s.item_type]}
                      </p>
                      {cat && (
                        <Badge variant="secondary" className="text-[10px] font-medium">
                          المجال: {cat}
                        </Badge>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap text-sm">{s.description}</div>
                  </div>
                </div>
                {editable && (
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" onClick={() => onEdit(s)} aria-label="تعديل">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => onDelete(s)} aria-label="حذف" className="text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function WorksTable({
  works,
  categories,
  skills,
  editable,
  onAdd,
  onEdit,
  onDelete,
  error,
}: {
  works: PlanWork[];
  categories: { id: number; name_ar: string }[];
  skills: { id: number; name_ar: string }[];
  editable: boolean;
  onAdd: () => void;
  onEdit: (w: PlanWork) => void;
  onDelete: (w: PlanWork) => void;
  /** Submit-time 422 for `works`. Omitted by the read-only teacher preview. */
  error?: string;
}) {
  const findName = (arr: { id: number; name_ar: string }[], id: number | null) =>
    id != null ? arr.find(x => x.id === id)?.name_ar ?? '—' : '—';

  return (
    <div className={cn('rounded-xl border bg-card p-5 space-y-3', error && 'border-destructive')}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold flex items-center gap-2">
          <ClipboardList className="h-5 w-5" />
          القسم الثالث: خطة العمل
        </h3>
        {editable && (
          <Button size="sm" onClick={onAdd}>
            <Plus className="ml-1 h-4 w-4" /> إضافة خطة عمل
          </Button>
        )}
      </div>

      <FieldError msg={error} />

      {works.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا توجد صفوف عمل بعد.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {works.map((w, idx) => {
            const categoryName = findName(categories, w.category_id);
            const skillName = findName(skills, w.skill_id);
            return (
              <div
                key={w.id}
                className="rounded-lg border bg-background p-4 space-y-3 hover:shadow-sm transition-shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                      {idx + 1}
                    </span>
                    {categoryName !== '—' && (
                      <Badge variant="secondary" className="text-xs">{categoryName}</Badge>
                    )}
                    {skillName !== '—' && (
                      <Badge variant="outline" className="text-xs">{skillName}</Badge>
                    )}
                  </div>
                  {editable && (
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => onEdit(w)} aria-label="تعديل" className="h-7 w-7">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => onDelete(w)} aria-label="حذف" className="h-7 w-7 text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">الهدف</p>
                  <p className="text-sm whitespace-pre-wrap">{w.goal ?? '—'}</p>
                </div>

                {w.activity && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">النشاط</p>
                    <p className="text-sm whitespace-pre-wrap">{w.activity}</p>
                  </div>
                )}

                {(w.period || w.support || w.indicator) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t">
                    {w.period && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">الفترة</p>
                        <p className="text-xs">{w.period}</p>
                      </div>
                    )}
                    {w.support && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">الدعم</p>
                        <p className="text-xs whitespace-pre-wrap">{w.support}</p>
                      </div>
                    )}
                    {w.indicator && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">المؤشر</p>
                        <p className="text-xs whitespace-pre-wrap">{w.indicator}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SkillPlanAssessmentSummary({ summary }: { summary: AssessmentSummary | null }) {
  return <AssessmentSummaryCard summary={summary} />;
}

export function SkillPlanSectionGroups({
  plan,
  categories = [],
  editable,
  onAdd,
  onEdit,
  onDelete,
  worksSlot,
}: {
  plan: Plan | null;
  categories?: { id: number; name_ar: string }[];
  editable: boolean;
  onAdd: (type: PlanItemType) => void;
  onEdit: (s: PlanSection) => void;
  onDelete: (s: PlanSection) => void;
  /** Rendered as القسم الثالث between goals and follow-up. */
  worksSlot?: ReactNode;
}) {
  const sections = plan?.sections ?? [];
  return (
    <>
      {SECTION_GROUPS.slice(0, 2).map(group => (
        <SectionGroup
          key={group.title}
          title={group.title}
          itemTypes={group.items}
          sections={sections}
          categories={categories}
          editable={editable}
          onAdd={onAdd}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
      {worksSlot}
      {SECTION_GROUPS.slice(2).map(group => (
        <SectionGroup
          key={group.title}
          title={group.title}
          itemTypes={group.items}
          sections={sections}
          categories={categories}
          editable={editable}
          onAdd={onAdd}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </>
  );
}

export function SkillPlanWorksTable({
  plan,
  categories,
  skills,
  editable,
  onAdd,
  onEdit,
  onDelete,
}: {
  plan: Plan | null;
  categories: { id: number; name_ar: string }[];
  skills: { id: number; name_ar: string }[];
  editable: boolean;
  onAdd: () => void;
  onEdit: (w: PlanWork) => void;
  onDelete: (w: PlanWork) => void;
}) {
  return (
    <WorksTable
      works={plan?.works ?? []}
      categories={categories}
      skills={skills}
      editable={editable}
      onAdd={onAdd}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}