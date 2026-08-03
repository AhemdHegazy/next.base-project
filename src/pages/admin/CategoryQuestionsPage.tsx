import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Plus, MoreVertical, Pencil, Trash2, Copy, ChevronRight, X, Info,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import {
  DEFAULT_BLANK_OPTIONS, inheritedToFormOptions, initialOwnOptions,
  type FormOption, type InheritedOption,
} from '@/lib/question-options';

interface Skill { id: number; name_ar: string }

interface InheritedOptions { source: 'assessment' | 'category' | null; items: InheritedOption[] }

interface Question {
  id: number;
  category_id: number;
  skill_id?: number | null;
  level_id?: number | null;
  text_ar: string; text_en: string;
  points: number; order: number; is_active: boolean;
  skill?: { id: number; name_ar: string } | null;
  level?: { id: number; name_ar: string } | null;
  options?: FormOption[];
}
interface Category { id: number; name_ar: string; assessment_id?: number }
interface Assessment { id: number; title_ar: string }

interface FormState {
  text_ar: string; text_en: string;
  points: string;
  skill_id: string;
  explanation_ar: string; explanation_en: string;
  is_active: boolean;
  options: FormOption[];
  /** Override the inherited scale with rows of this question's own. */
  ownOptions: boolean;
}
const emptyForm: FormState = {
  text_ar: '', text_en: '', points: '1',
  skill_id: '', explanation_ar: '', explanation_en: '', is_active: true,
  options: [],
  ownOptions: false,
};

export default function CategoryQuestionsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  // Both are load-bearing: a domain is shared across assessments, so questions
  // must be scoped by assessment AND domain or they mix.
  const { assessmentId, categoryId } = useParams<{ assessmentId: string; categoryId: string }>();
  const asmId = Number(assessmentId);
  const catId = Number(categoryId);

  const [category, setCategory] = useState<Category | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [items, setItems] = useState<Question[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [skills, setSkills] = useState<Skill[]>([]);
  const [inheritedOptions, setInheritedOptions] = useState<InheritedOptions>({ source: null, items: [] });
  // The dialog decides the options toggle from the inherited scale, so opening
  // it before loadMeta lands would wrongly conclude there is nothing to inherit.
  const [metaLoading, setMetaLoading] = useState(true);

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const loadMeta = useCallback(async () => {
    try {
      // The assessment comes from the route now — a shared domain no longer names one.
      // Skills are scoped to this domain: a skill belongs to exactly one domain, and
      // the server rejects a question whose skill sits in a different one.
      const [sRes, catRes, asmRes] = await Promise.all([
        adminApi.skills.list({ category_id: catId }),
        adminApi.categories.get(catId),
        adminApi.assessments.get(asmId),
      ]);
      const sp = sRes.data as unknown as Skill[];
      setSkills(Array.isArray(sp) ? sp : []);

      const cat = catRes.data as unknown as { id: number; name_ar: string };
      setCategory(cat);

      const asm = asmRes.data as unknown as Assessment | { data: Assessment };
      setAssessment('id' in (asm as Assessment) ? asm as Assessment : (asm as { data: Assessment }).data ?? null);

      // Inherited options: this assessment's domain options first, then its global ones.
      const [catOptRes, asmOptRes] = await Promise.all([
        adminApi.categoryOptions.list(asmId, catId),
        adminApi.assessmentOptions.list(asmId),
      ]);
      const catOpts = catOptRes.data as unknown as InheritedOption[];
      const catOptArr = Array.isArray(catOpts) ? catOpts : (catOpts as unknown as { data: InheritedOption[] }).data ?? [];
      if (catOptArr.length > 0) {
        setInheritedOptions({ source: 'category', items: catOptArr });
        return;
      }
      const asmOpts = asmOptRes.data as unknown as InheritedOption[];
      const asmOptArr = Array.isArray(asmOpts) ? asmOpts : (asmOpts as unknown as { data: InheritedOption[] }).data ?? [];
      if (asmOptArr.length > 0) {
        setInheritedOptions({ source: 'assessment', items: asmOptArr });
      }
    } catch (err) { console.error(err); }
    finally { setMetaLoading(false); }
  }, [asmId, catId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.questions.list(asmId, catId, { page, per_page: perPage });
      const payload = res.data as unknown as { data: Question[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الأسئلة');
    } finally { setLoading(false); }
  }, [asmId, catId, page, perPage]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { load(); }, [load]);

  /** The rows the editor starts with when the toggle goes on. */
  const seedOwnOptions = useCallback(
    () => (inheritedOptions.items.length > 0
      ? inheritedToFormOptions(inheritedOptions.items)
      : DEFAULT_BLANK_OPTIONS()),
    [inheritedOptions],
  );

  const setOwnOptions = (on: boolean) => {
    clearFieldError('options');
    setForm((f) => ({ ...f, ownOptions: on, options: on ? seedOwnOptions() : [] }));
  };

  const openCreate = () => {
    // With nothing to inherit the question must carry its own scale, so the
    // toggle starts on (and stays hidden) with blank rows to fill in.
    const own = initialOwnOptions(0, inheritedOptions.items.length);
    setForm({ ...emptyForm, ownOptions: own, options: own ? DEFAULT_BLANK_OPTIONS() : [] });
    setFieldErrors({});
    setCreating(true);
  };
  const openEdit = async (q: Question) => {
    // Same race as openCreate: the toggle's initial state depends on the
    // inherited scale, so don't decide it before that has loaded.
    if (metaLoading) {
      toast.error('جارٍ تحميل بيانات المجال، حاول بعد لحظة');
      return;
    }
    try {
      const res = await adminApi.questions.get(asmId, catId, q.id);
      const full = res.data as unknown as Question & { options?: FormOption[] };
      const ownRows = (full.options ?? []).map((o) => ({
        text_ar: o.text_ar, text_en: o.text_en ?? '',
        weight: o.weight ?? 0,
        type: (o.type as 'positive' | 'negative') ?? 'positive',
      }));
      // Rows of its own mean this question already overrides the inherited scale.
      const own = initialOwnOptions(ownRows.length, inheritedOptions.items.length);
      setForm({
        text_ar: full.text_ar, text_en: full.text_en,
        points: String(full.points), skill_id: full.skill_id ? String(full.skill_id) : '',
        explanation_ar: '', explanation_en: '', is_active: full.is_active,
        options: own && ownRows.length === 0 ? DEFAULT_BLANK_OPTIONS() : ownRows,
        ownOptions: own,
      });
      setFieldErrors({});
      setEditing(full);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل السؤال');
    }
  };

  const addOption = () => setForm((f) => ({ ...f, options: [...f.options, { text_ar: '', text_en: '', weight: 1, type: 'positive' }] }));
  const removeOption = (i: number) => setForm((f) => ({ ...f, options: f.options.filter((_, idx) => idx !== i) }));
  const updateOption = (i: number, field: keyof FormOption, value: string | number) => {
    setForm((f) => {
      const opts = [...f.options];
      opts[i] = { ...opts[i], [field]: value };
      return { ...f, options: opts };
    });
  };

  const buildPayload = () => {
    if (!form.text_ar.trim()) {
      toast.error('نص السؤال مطلوب');
      return null;
    }
    if (!form.skill_id) {
      toast.error('المهارة مطلوبة');
      return null;
    }
    if (form.options.length > 0 && form.options.length < 2) {
      toast.error('يجب وجود خيارين على الأقل');
      return null;
    }
    // Backstop: unreachable through the UI, which forces the toggle on with
    // blank rows when there is no scale to inherit.
    if (form.options.length === 0 && inheritedOptions.items.length === 0) {
      toast.error('يجب إضافة خيارين على الأقل أو التأكد من وجود خيارات مورّثة');
      return null;
    }
    // The server requires text_ar on every submitted row (options.*.text_ar), and
    // that 422 keys to no field on screen — catch it here instead.
    if (form.ownOptions && form.options.some((o) => !o.text_ar.trim())) {
      toast.error('نص الخيار (عربي) مطلوب لكل خيار');
      return null;
    }
    return {
      text_ar: form.text_ar, text_en: form.text_en,
      type: 'single_choice',
      points: Number(form.points),
      skill_id: Number(form.skill_id),
      explanation_ar: form.explanation_ar || null, explanation_en: form.explanation_en || null,
      is_active: form.is_active,
      options: form.options,
    };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.questions.create(asmId, catId, payload);
      toast.success('تمت إضافة السؤال');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة السؤال');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.questions.update(asmId, catId, editing.id, payload);
      toast.success('تم تحديث السؤال');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث السؤال');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.questions.remove(asmId, catId, deleteId);
      toast.success('تم حذف السؤال');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    } finally { setDeleting(false); }
  };

  const submitDuplicate = async (q: Question) => {
    try {
      await adminApi.questions.duplicate(asmId, catId, q.id);
      toast.success('تم نسخ السؤال');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل النسخ');
    }
  };

  const ActionMenu = ({ item }: { item: Question }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}><Pencil className="ml-2 h-4 w-4" /> تعديل</DropdownMenuItem>
        <DropdownMenuItem onClick={() => submitDuplicate(item)}><Copy className="ml-2 h-4 w-4" /> نسخ</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}><Trash2 className="ml-2 h-4 w-4" /> حذف</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  /** Where the inherited scale comes from, for the toggle and panel copy. */
  const inheritedLabel = inheritedOptions.source === 'assessment' ? 'الاختبار' : 'المجال';

  const InheritedOptionsPanel = () => {
    const label = inheritedLabel;
    const positive = inheritedOptions.items.filter((o) => o.type === 'positive').sort((a, b) => a.order - b.order);
    const negative = inheritedOptions.items.filter((o) => o.type === 'negative').sort((a, b) => a.order - b.order);
    return (
      <div className="rounded-lg border bg-muted/40 p-3 space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info className="h-4 w-4 flex-shrink-0" />
          <span>الخيارات مورّثة من <strong>{label}</strong> — فعّل «خيارات خاصة بهذا السؤال» لتجاوزها</span>
        </div>
        {[{ label: 'إيجابية', items: positive }, { label: 'سلبية', items: negative }].map((grp) => (
          <div key={grp.label}>
            <p className="text-xs font-semibold mb-1.5 text-muted-foreground">{grp.label}</p>
            <div className="space-y-1">
              {grp.items.map((opt) => (
                <div key={opt.id} className="flex items-center justify-between gap-3 text-sm px-2 py-1 rounded bg-background border">
                  <Badge variant="outline" className="text-xs" dir="ltr">w={opt.weight}</Badge>
                  <span>{opt.text_ar}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const OptionsEditor = () => (
    <div className="space-y-3 border rounded-lg p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">خيارات السؤال</span>
        <Button type="button" variant="outline" size="sm" onClick={addOption}>
          <Plus className="h-3 w-3 ml-1" /> إضافة خيار
        </Button>
      </div>
      {form.options.map((opt, i) => (
        <div key={i} className="flex gap-2 items-start border-t pt-3">
          <div className="flex-1 grid grid-cols-2 gap-2">
            <Input placeholder="الخيار (عربي)" value={opt.text_ar} onChange={(e) => updateOption(i, 'text_ar', e.target.value)} />
            <Input placeholder="Option (English)" value={opt.text_en} onChange={(e) => updateOption(i, 'text_en', e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number" min={0} max={10}
              className="w-16 text-center"
              title="الوزن"
              value={opt.weight}
              onChange={(e) => updateOption(i, 'weight', Number(e.target.value))}
            />
            <Select value={opt.type} onValueChange={(v) => updateOption(i, 'type', v)}>
              <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="positive">إيجابي</SelectItem>
                <SelectItem value="negative">سلبي</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" variant="ghost" size="icon" onClick={() => removeOption(i)} disabled={form.options.length <= 2}>
              <X className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );

  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
      <div className="space-y-2">
        <Label>{arLabel('نص السؤال')}</Label>
        <Textarea value={form.text_ar} onChange={(e) => { setForm({ ...form, text_ar: e.target.value }); clearFieldError('text_ar'); }} rows={3} />
        <FieldError msg={fieldErrors.text_ar} />
      </div>
      {enFields && (
        <div className="space-y-2">
          <Label>نص السؤال (إنجليزي)</Label>
          <Textarea value={form.text_en} onChange={(e) => { setForm({ ...form, text_en: e.target.value }); clearFieldError('text_en'); }} rows={3} />
          <FieldError msg={fieldErrors.text_en} />
        </div>
      )}
      <div className="space-y-2">
        <Label>المهارة</Label>
        <Select value={form.skill_id || undefined} onValueChange={(v) => { setForm({ ...form, skill_id: v }); clearFieldError('skill_id'); }}>
          <SelectTrigger className={cn(fieldErrors.skill_id && 'border-destructive')} disabled={skills.length === 0}>
            <SelectValue placeholder={skills.length === 0 ? 'لا توجد مهارات في هذا المجال' : 'اختر مهارة'} />
          </SelectTrigger>
          <SelectContent>{skills.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>)}</SelectContent>
        </Select>
        {skills.length === 0 ? (
          <p className="text-xs text-muted-foreground pt-2">
            المهارات المعروضة هي مهارات مجال «{category?.name_ar ?? ''}» فقط.{' '}
            <Link to="/admin/skills" className="underline">أضف مهارة لهذا المجال</Link> أولاً.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground pt-2">مهارات مجال «{category?.name_ar ?? ''}» فقط.</p>
        )}
        <FieldError msg={fieldErrors.skill_id} />
      </div>
      <div className="space-y-2">
        <Label>الدرجة</Label>
        <Input type="number" min={1} max={10} value={form.points} onChange={(e) => { setForm({ ...form, points: e.target.value }); clearFieldError('points'); }} className={cn(fieldErrors.points && 'border-destructive')} />
        <FieldError msg={fieldErrors.points} />
      </div>
      <div className="space-y-2">
        <FieldError msg={fieldErrors.type} />
        <div className="space-y-3">
          {/* No toggle when nothing is inherited: the question has to define its
              own scale, so the switch could never be turned off. */}
          {inheritedOptions.items.length > 0 && (
            <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
              <Switch
                id="own_options_switch"
                dir="ltr"
                checked={form.ownOptions}
                onCheckedChange={setOwnOptions}
              />
              <div className="flex-1 text-right">
                <Label htmlFor="own_options_switch" className="cursor-pointer">خيارات خاصة بهذا السؤال</Label>
                <p className="text-xs text-muted-foreground pt-1">
                  {form.ownOptions
                    ? `تتجاوز خيارات ${inheritedLabel}. أطفئه للعودة إلى الخيارات المورّثة.`
                    : `يستخدم السؤال خيارات ${inheritedLabel}. شغّله لتحديد خيارات خاصة به.`}
                </p>
              </div>
            </div>
          )}
          {!form.ownOptions && inheritedOptions.items.length > 0 && InheritedOptionsPanel()}
          {form.ownOptions && OptionsEditor()}
        </div>
      </div>
      <div className="space-y-2">
        <Label>شرح الإجابة (عربي، اختياري)</Label>
        <Textarea value={form.explanation_ar} onChange={(e) => { setForm({ ...form, explanation_ar: e.target.value }); clearFieldError('explanation_ar'); }} rows={2} />
        <FieldError msg={fieldErrors.explanation_ar} />
      </div>
      <div className="space-y-2">
        <Textarea value={form.explanation_en} onChange={(e) => { setForm({ ...form, explanation_en: e.target.value }); clearFieldError('explanation_en'); }} rows={2} className="hidden" />
        <FieldError msg={fieldErrors.explanation_en} />
      </div>
      <div className="flex items-center gap-3">
        <Label htmlFor="q_is_active" className="cursor-pointer">نشط</Label>
        <Switch id="q_is_active" dir="ltr" checked={form.is_active} onCheckedChange={(v) => { setForm({ ...form, is_active: v }); clearFieldError('is_active'); }} />
        <FieldError msg={fieldErrors.is_active} />
      </div>
    </div>
  );

  return (
    <AdminLayout title="أسئلة المجال">
      <div className="space-y-4">
        {/* Sourced from the route, so it always names the assessment being edited —
            a shared domain has no single parent to derive it from. */}
        <nav className="flex items-center gap-1 text-sm text-muted-foreground flex-row-reverse">
          <Link to="/admin/assessments" className="hover:text-foreground">الاختبارات</Link>
          <ChevronRight className="h-4 w-4" />
          <Link to={`/admin/assessments/${asmId}/categories`} className="hover:text-foreground">
            {assessment?.title_ar ?? '...'}
          </Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-foreground font-medium">{category?.name_ar ?? '...'}</span>
          <ChevronRight className="h-4 w-4" />
          <span>الأسئلة</span>
        </nav>

        {inheritedOptions.items.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
            <Info className="h-4 w-4 flex-shrink-0" />
            <span>
              خيارات الإجابة مورّثة من{' '}
              <strong>{inheritedOptions.source === 'assessment' ? 'الاختبار' : 'المجال'}</strong>
              {' '}— يشترك بها جميع أسئلة هذا الاختبار في هذا المجال
            </span>
          </div>
        )}

        <div className="flex items-center justify-end">
          <Button onClick={openCreate} disabled={metaLoading}><Plus className="h-4 w-4 ml-2" /> إضافة سؤال</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الترتيب</TableHead>
                <TableHead className="text-right">نص السؤال</TableHead>
                <TableHead className="text-right">الدرجة</TableHead>
                <TableHead className="text-right">المهارة</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={6} rows={4} />
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">لا توجد أسئلة</TableCell></TableRow>
              ) : (
                items.map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right"><span dir="ltr">{item.order}</span></TableCell>
                    <TableCell className="text-right max-w-xs">
                      <span className="block truncate" title={item.text_ar}>{item.text_ar.length > 60 ? item.text_ar.slice(0, 60) + '…' : item.text_ar}</span>
                    </TableCell>
                    <TableCell className="text-right"><span dir="ltr">{item.points}</span></TableCell>
                    <TableCell className="text-right">{item.skill ? <Badge variant="outline">{item.skill.name_ar}</Badge> : '—'}</TableCell>
                    <TableCell><Badge variant={item.is_active ? 'default' : 'secondary'}>{item.is_active ? 'نشط' : 'معطل'}</Badge></TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>إضافة سؤال</DialogTitle></DialogHeader>
            {FormBody()}
            <Button onClick={submitCreate} disabled={saving} className="w-full mt-2">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>تعديل سؤال</DialogTitle></DialogHeader>
            {FormBody()}
            <Button onClick={submitUpdate} disabled={saving} className="w-full mt-2">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>حذف السؤال؟</AlertDialogTitle><AlertDialogDescription>سيُحذف السؤال مع جميع خياراته.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>{deleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
