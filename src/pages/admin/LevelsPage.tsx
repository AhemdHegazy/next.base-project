import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, FileDown, Eye, PlusCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { exportToExcel } from '@/utils/exportExcel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { useEnglishFields } from '@/hooks/useEnglishFields';

/** A level is bound to exactly one owner; the type decides which one. */
type LevelType = 'assessment' | 'category' | 'skill';

const TYPE_OPTIONS: { value: LevelType; label: string; ownerLabel: string; placeholder: string }[] = [
  { value: 'assessment', label: 'قياس', ownerLabel: 'القياس', placeholder: 'اختر القياس' },
  { value: 'category',   label: 'مجال',   ownerLabel: 'المجال',   placeholder: 'اختر المجال' },
  { value: 'skill',      label: 'مهارة',  ownerLabel: 'المهارة',  placeholder: 'اختر المهارة' },
];
const typeLabel = (t?: LevelType | null) =>
  TYPE_OPTIONS.find((o) => o.value === t)?.label ?? 'قياس';
/** type => the payload key holding its owner id. */
const OWNER_KEY: Record<LevelType, 'assessment_id' | 'category_id' | 'skill_id'> = {
  assessment: 'assessment_id', category: 'category_id', skill: 'skill_id',
};

interface Level {
  id: number;
  name_ar: string;
  name_en: string;
  description_ar?: string;
  description_en?: string;
  min_score: number;
  max_score: number;
  color?: string;
  order: number;
  type?: LevelType | null;
  assessment_id?: number | null;
  category_id?: number | null;
  skill_id?: number | null;
  assessment?: { id: number; title_ar: string } | null;
  category?: { id: number; name_ar: string } | null;
  skill?: { id: number; name_ar: string } | null;
}
const ownerName = (l: Level) =>
  (l.type === 'skill' ? l.skill?.name_ar
    : l.type === 'category' ? l.category?.name_ar
    : l.assessment?.title_ar) ?? '—';

interface Assessment { id: number; title_ar: string }
interface Category   { id: number; name_ar: string }
interface Skill      { id: number; name_ar: string; category_id: number | null; category?: { id: number; name_ar: string } | null }

interface FormState {
  name_ar: string; name_en: string;
  description_ar: string; description_en: string;
  min_score: string; max_score: string;
  color: string; order: string;
  type: LevelType;
  assessment_id: string; category_id: string; skill_id: string;
}
const emptyForm: FormState = { name_ar: '', name_en: '', description_ar: '', description_en: '', min_score: '0', max_score: '100', color: '', order: '0', type: 'assessment', assessment_id: '', category_id: '', skill_id: '' };

interface Recommendation {
  id: number;
  title_ar?: string;
  title_en?: string;
  body_ar?: string;
  body_en?: string;
  type?: string;
  is_active?: boolean;
  min_score?: number;
  max_score?: number;
}

const REC_TYPES = [
  { value: 'improvement', label: 'تحسين' },
  { value: 'maintenance', label: 'صيانة' },
  { value: 'excellence',  label: 'تميز' },
] as const;

interface RecFormState {
  title_ar: string; title_en: string;
  body_ar: string; body_en: string;
  type: string;
  min_score: string; max_score: string;
}
const emptyRecForm: RecFormState = { title_ar: '', title_en: '', body_ar: '', body_en: '', type: 'improvement', min_score: '0', max_score: '100' };

export default function LevelsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const [items, setItems] = useState<Level[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  /** Set only when type is assessment/category — drives the band bar + owner filter. */
  const [filterOwnerId, setFilterOwnerId] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [levelsPage, setLevelsPage] = useState(1);
  const [levelsPerPage, setLevelsPerPage] = useState(10);
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('admin_levels_view') as 'table' | 'grid') ?? 'table');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Level | null>(null);
  const [viewingLevel, setViewingLevel] = useState<Level | null>(null);
  const [recItems, setRecItems] = useState<Recommendation[]>([]);
  const [recMeta, setRecMeta] = useState<PaginatedMeta | undefined>();
  const [recPage, setRecPage] = useState(1);
  const [recLoading, setRecLoading] = useState(false);
  const [recCreating, setRecCreating] = useState(false);
  const [recEditing, setRecEditing] = useState<Recommendation | null>(null);
  const [recDeleteId, setRecDeleteId] = useState<number | null>(null);
  const [recForm, setRecForm] = useState<RecFormState>(emptyRecForm);
  const [recSaving, setRecSaving] = useState(false);
  const [recDeleting, setRecDeleting] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const [recFieldErrors, setRecFieldErrors] = useState<Record<string, string>>({});
  const clearRecFieldError = (f: string) => setRecFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const handleViewChange = (v: 'table' | 'grid') => {
    setView(v);
    localStorage.setItem('admin_levels_view', v);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.levels.list();
      const payload = res.data as unknown as Level[] | { data: Level[] };
      setItems(Array.isArray(payload) ? payload : (payload as { data: Level[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المستويات');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Owner options for the scope selector — all three lists are small and global.
  const loadMeta = useCallback(async () => {
    try {
      const [aRes, cRes, sRes] = await Promise.all([
        adminApi.assessments.list({ per_page: 100 }),
        adminApi.categories.list(),
        adminApi.skills.list(),
      ]);
      const unwrap = <T,>(payload: unknown): T[] =>
        Array.isArray(payload) ? payload as T[] : ((payload as { data?: T[] })?.data ?? []);
      setAssessments(unwrap<Assessment>(aRes.data));
      setCategories(unwrap<Category>(cRes.data));
      setSkills(unwrap<Skill>(sRes.data));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل قوائم النطاقات');
    }
  }, []);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  const loadRecs = useCallback(async (levelId: number, page: number) => {
    setRecLoading(true);
    try {
      const res = await adminApi.recommendations.list({ level_id: levelId, page, per_page: 10 });
      const payload = res.data as unknown as { data: Recommendation[]; meta?: PaginatedMeta };
      setRecItems(payload.data ?? []);
      setRecMeta(payload.meta);
    } catch (err) {
      console.error(err);
    } finally { setRecLoading(false); }
  }, []);

  useEffect(() => {
    if (viewingLevel) { setRecPage(1); loadRecs(viewingLevel.id, 1); }
    else { setRecItems([]); setRecMeta(undefined); }
  }, [viewingLevel, loadRecs]);

  useEffect(() => {
    if (viewingLevel) loadRecs(viewingLevel.id, recPage);
  }, [recPage, viewingLevel, loadRecs]);

  const filteredItems = items.filter((l) => {
    const matchesSearch = !search.trim()
      || l.name_ar.includes(search)
      || l.name_en.toLowerCase().includes(search.toLowerCase());
    const matchesType = !filterType || (l.type ?? 'assessment') === filterType;
    const ownerKey = filterType === 'assessment' || filterType === 'category' || filterType === 'skill'
      ? OWNER_KEY[filterType as LevelType]
      : null;
    const matchesOwner = !filterOwnerId || !ownerKey || String(l[ownerKey] ?? '') === filterOwnerId;
    return matchesSearch && matchesType && matchesOwner;
  });

  const paginatedItems = filteredItems.slice((levelsPage - 1) * levelsPerPage, levelsPage * levelsPerPage);
  const levelsMeta: PaginatedMeta = {
    current_page: levelsPage,
    last_page: Math.max(1, Math.ceil(filteredItems.length / levelsPerPage)),
    total: filteredItems.length,
    per_page: levelsPerPage,
    from: (levelsPage - 1) * levelsPerPage + 1,
    to: Math.min(levelsPage * levelsPerPage, filteredItems.length),
  };

  const openCreate = () => {
    const nextOrder = items.length > 0 ? Math.max(...items.map((i) => i.order)) + 1 : 0;
    setForm({ ...emptyForm, order: String(nextOrder) });
    setFieldErrors({});
    setCreating(true);
  };
  const openEdit = (l: Level) => {
    setForm({ name_ar: l.name_ar, name_en: l.name_en, description_ar: l.description_ar ?? '', description_en: l.description_en ?? '', min_score: String(l.min_score), max_score: String(l.max_score), color: l.color ?? '', order: String(l.order), type: l.type ?? 'assessment', assessment_id: l.assessment_id ? String(l.assessment_id) : '', category_id: l.category_id ? String(l.category_id) : '', skill_id: l.skill_id ? String(l.skill_id) : '' });
    setFieldErrors({});
    setEditing(l);
  };

  const buildPayload = () => {
    if (!form.name_ar.trim()) {
      toast.error('الاسم مطلوب');
      return null;
    }
    if (Number(form.max_score) < Number(form.min_score)) {
      toast.error('الحد الأعلى يجب أن يكون أكبر من الحد الأدنى');
      return null;
    }
    const ownerKey = OWNER_KEY[form.type];
    if (!form[ownerKey]) {
      toast.error(`${TYPE_OPTIONS.find((o) => o.value === form.type)?.ownerLabel} مطلوب`);
      return null;
    }
    // Only the owner matching the chosen type is sent; the other two are cleared
    // so switching type can't leave a stale id behind.
    return {
      name_ar: form.name_ar, name_en: form.name_en,
      description_ar: form.description_ar || null, description_en: form.description_en || null,
      min_score: Number(form.min_score), max_score: Number(form.max_score),
      color: form.color || null, order: Number(form.order),
      type: form.type,
      assessment_id: null as number | null,
      category_id: null as number | null,
      skill_id: null as number | null,
      [ownerKey]: Number(form[ownerKey]),
    };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.levels.create(payload);
      toast.success('تمت إضافة المستوى');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة المستوى');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.levels.update(editing.id, payload);
      toast.success('تم تحديث المستوى');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث المستوى');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.levels.remove(deleteId);
      toast.success('تم حذف المستوى');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف المستوى');
    } finally { setDeleting(false); }
  };

  const openRecCreate = () => {
    setRecForm({ ...emptyRecForm, min_score: String(viewingLevel?.min_score ?? 0), max_score: String(viewingLevel?.max_score ?? 100) });
    setRecFieldErrors({});
    setRecCreating(true);
  };
  const openRecEdit = (r: Recommendation) => {
    setRecForm({ title_ar: r.title_ar ?? '', title_en: r.title_en ?? '', body_ar: r.body_ar ?? '', body_en: r.body_en ?? '', type: r.type ?? 'improvement', min_score: String(r.min_score ?? 0), max_score: String(r.max_score ?? 100) });
    setRecFieldErrors({});
    setRecEditing(r);
  };
  const buildRecPayload = () => {
    if (!recForm.title_ar.trim()) {
      toast.error('العنوان مطلوب'); return null;
    }
    if (!recForm.body_ar.trim()) {
      toast.error('المحتوى مطلوب'); return null;
    }
    // Empty means "no English copy", which the columns store as NULL.
    return { title_ar: recForm.title_ar, title_en: recForm.title_en || null, body_ar: recForm.body_ar, body_en: recForm.body_en || null, type: recForm.type, min_score: Number(recForm.min_score), max_score: Number(recForm.max_score), level_id: viewingLevel?.id ?? null };
  };
  const submitRecCreate = async () => {
    const payload = buildRecPayload(); if (!payload || !viewingLevel) return;
    setRecSaving(true);
    try {
      await adminApi.recommendations.create(payload);
      toast.success('تمت إضافة التوصية');
      setRecCreating(false); loadRecs(viewingLevel.id, recPage);
    } catch (err) { console.error(err); handleFormError(err, setRecFieldErrors, 'فشل إضافة التوصية'); }
    finally { setRecSaving(false); }
  };
  const submitRecUpdate = async () => {
    const payload = buildRecPayload(); if (!payload || !recEditing || !viewingLevel) return;
    setRecSaving(true);
    try {
      await adminApi.recommendations.update(recEditing.id, payload);
      toast.success('تم تحديث التوصية');
      setRecEditing(null); loadRecs(viewingLevel.id, recPage);
    } catch (err) { console.error(err); handleFormError(err, setRecFieldErrors, 'فشل تحديث التوصية'); }
    finally { setRecSaving(false); }
  };
  const submitRecDelete = async () => {
    if (recDeleteId === null || !viewingLevel) return;
    setRecDeleting(true);
    try {
      await adminApi.recommendations.remove(recDeleteId);
      toast.success('تم حذف التوصية');
      setRecDeleteId(null); loadRecs(viewingLevel.id, recPage);
    } catch { toast.error('فشل حذف التوصية'); }
    finally { setRecDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((l) => ({ ...l, color: l.color ?? '', type_label: typeLabel(l.type), owner: ownerName(l) })),
      [
        { key: 'order', header: 'الترتيب' },
        { key: 'name_ar', header: 'الاسم العربي' },
        { key: 'name_en', header: 'الاسم الإنجليزي' },
        { key: 'type_label', header: 'النوع' },
        { key: 'owner', header: 'النطاق' },
        { key: 'min_score', header: 'الحد الأدنى' },
        { key: 'max_score', header: 'الحد الأعلى' },
        { key: 'color', header: 'اللون' },
      ],
      'levels',
    );
  };

  const ActionMenu = ({ item }: { item: Level }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => setViewingLevel(item)}><Eye className="ml-2 h-4 w-4" /> عرض التفاصيل</DropdownMenuItem>
        <DropdownMenuItem onClick={() => openEdit(item)}><Pencil className="ml-2 h-4 w-4" /> تعديل</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const OwnerSelect = () => {
    const opt = TYPE_OPTIONS.find((o) => o.value === form.type)!;
    const key = OWNER_KEY[form.type];
    // Skills carry their domain as a sublabel — a skill name alone ("القيادة")
    // does not say which of the four domains it is scoped to.
    const options: { id: number; label: string; sublabel?: string }[] =
      form.type === 'assessment' ? assessments.map((a) => ({ id: a.id, label: a.title_ar }))
        : form.type === 'category' ? categories.map((c) => ({ id: c.id, label: c.name_ar }))
        : skills.map((s) => ({ id: s.id, label: s.name_ar, sublabel: s.category?.name_ar }));

    return (
      <div className="space-y-2">
        <Label>{opt.ownerLabel}</Label>
        <Select
          value={form[key]}
          onValueChange={(v) => { clearFieldError(key); setForm({ ...form, [key]: v }); }}
        >
          <SelectTrigger><SelectValue placeholder={opt.placeholder} /></SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={String(o.id)}>
                {o.label}
                {o.sublabel && <span className="text-muted-foreground text-xs"> — {o.sublabel}</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError msg={fieldErrors[key]} />
      </div>
    );
  };

  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>نوع المستوى</Label>
          <Select
            value={form.type}
            onValueChange={(v) => {
              clearFieldError('type');
              // Clear every owner id — the level moves to a different scope entirely.
              setForm({ ...form, type: v as LevelType, assessment_id: '', category_id: '', skill_id: '' });
            }}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.type} />
        </div>
        {OwnerSelect()}
      </div>
      <div className={pairGrid}>
        <div className="space-y-2"><Label>{arLabel('الاسم')}</Label><Input value={form.name_ar} onChange={(e) => { setForm({ ...form, name_ar: e.target.value }); clearFieldError('name_ar'); }} className={cn(fieldErrors.name_ar && 'border-destructive')} /><FieldError msg={fieldErrors.name_ar} /></div>
        {enFields && <div className="space-y-2"><Label>الاسم (إنجليزي)</Label><Input value={form.name_en} onChange={(e) => { setForm({ ...form, name_en: e.target.value }); clearFieldError('name_en'); }} className={cn(fieldErrors.name_en && 'border-destructive')} /><FieldError msg={fieldErrors.name_en} /></div>}
      </div>
      <div className="space-y-2"><Label>{arLabel('الوصف')}</Label><Textarea value={form.description_ar} onChange={(e) => setForm({ ...form, description_ar: e.target.value })} rows={2} /></div>
      {enFields && <div className="space-y-2"><Label>الوصف (إنجليزي)</Label><Textarea value={form.description_en} onChange={(e) => setForm({ ...form, description_en: e.target.value })} rows={2} /></div>}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>الحد الأدنى (نقطة)</Label><Input type="number" min={0} value={form.min_score} onChange={(e) => { setForm({ ...form, min_score: e.target.value }); clearFieldError('min_score'); }} className={cn(fieldErrors.min_score && 'border-destructive')} /><FieldError msg={fieldErrors.min_score} /></div>
        <div className="space-y-2"><Label>الحد الأعلى (نقطة)</Label><Input type="number" min={0} value={form.max_score} onChange={(e) => { setForm({ ...form, max_score: e.target.value }); clearFieldError('max_score'); }} className={cn(fieldErrors.max_score && 'border-destructive')} /><FieldError msg={fieldErrors.max_score} /></div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>اللون</Label>
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(form.color) ? form.color : '#22c55e'}
              onChange={(e) => setForm({ ...form, color: e.target.value })}
              className="w-10 h-10 rounded cursor-pointer border border-input p-0.5 bg-background flex-shrink-0"
            />
            <Input
              value={form.color}
              onChange={(e) => setForm({ ...form, color: e.target.value })}
              placeholder="#22c55e"
              className="font-mono"
            />
          </div>
        </div>
        <div className="space-y-2"><Label>الترتيب</Label><Input type="number" min={0} value={form.order} onChange={(e) => { setForm({ ...form, order: e.target.value }); clearFieldError('order'); }} className={cn(fieldErrors.order && 'border-destructive')} /><FieldError msg={fieldErrors.order} /></div>
      </div>
    </div>
  );

  const RecFormBody = ({ form, setForm }: { form: RecFormState; setForm: (f: RecFormState) => void }) => (
    <div className="space-y-4 mt-2">
      <div className={pairGrid}>
        <div className="space-y-2"><Label>{arLabel('العنوان')}</Label><Input value={form.title_ar} onChange={(e) => { setForm({ ...form, title_ar: e.target.value }); clearRecFieldError('title_ar'); }} className={cn(recFieldErrors.title_ar && 'border-destructive')} /><FieldError msg={recFieldErrors.title_ar} /></div>
        {enFields && <div className="space-y-2"><Label>العنوان (إنجليزي)</Label><Input value={form.title_en} onChange={(e) => { setForm({ ...form, title_en: e.target.value }); clearRecFieldError('title_en'); }} className={cn(recFieldErrors.title_en && 'border-destructive')} /><FieldError msg={recFieldErrors.title_en} /></div>}
      </div>
      <div className="space-y-2"><Label>{arLabel('المحتوى')}</Label><Textarea value={form.body_ar} onChange={(e) => { setForm({ ...form, body_ar: e.target.value }); clearRecFieldError('body_ar'); }} rows={3} className={cn(recFieldErrors.body_ar && 'border-destructive')} /><FieldError msg={recFieldErrors.body_ar} /></div>
      {enFields && <div className="space-y-2"><Label>المحتوى (إنجليزي)</Label><Textarea value={form.body_en} onChange={(e) => { setForm({ ...form, body_en: e.target.value }); clearRecFieldError('body_en'); }} rows={3} className={cn(recFieldErrors.body_en && 'border-destructive')} /><FieldError msg={recFieldErrors.body_en} /></div>}
      <div className="space-y-2">
        <Label>النوع</Label>
        <select
          value={form.type}
          onChange={(e) => { setForm({ ...form, type: e.target.value }); clearRecFieldError('type'); }}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {REC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <FieldError msg={recFieldErrors.type} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>الحد الأدنى (%)</Label><Input type="number" min={0} max={100} value={form.min_score} onChange={(e) => { setForm({ ...form, min_score: e.target.value }); clearRecFieldError('min_score'); }} className={cn(recFieldErrors.min_score && 'border-destructive')} /><FieldError msg={recFieldErrors.min_score} /></div>
        <div className="space-y-2"><Label>الحد الأعلى (%)</Label><Input type="number" min={0} max={100} value={form.max_score} onChange={(e) => { setForm({ ...form, max_score: e.target.value }); clearRecFieldError('max_score'); }} className={cn(recFieldErrors.max_score && 'border-destructive')} /><FieldError msg={recFieldErrors.max_score} /></div>
      </div>
    </div>
  );

  // Bar only for a concrete assessment or category — mixing owners (or skill
  // bands) produces a meaningless span. Widths are normalised against that
  // owner's own min/max; raw points used as % widths overflowed (assessment
  // bands alone sum to 161).
  const showLevelBar =
    (filterType === 'assessment' || filterType === 'category') && !!filterOwnerId;

  const LevelBar = () => {
    if (!showLevelBar) return null;
    const barType = filterType as 'assessment' | 'category';
    const ownerKey = OWNER_KEY[barType];
    const ownerLabel = barType === 'assessment'
      ? assessments.find((a) => String(a.id) === filterOwnerId)?.title_ar
      : categories.find((c) => String(c.id) === filterOwnerId)?.name_ar;

    const sorted = items
      .filter((l) => (l.type ?? 'assessment') === barType && String(l[ownerKey] ?? '') === filterOwnerId)
      .sort((a, b) => a.min_score - b.min_score);
    if (sorted.length === 0) return null;

    const floor = sorted[0].min_score;
    const ceiling = Math.max(...sorted.map((l) => l.max_score));
    const span = Math.max(1, ceiling - floor + 1);
    return (
      <div className="rounded-xl border p-4 bg-card">
        <p className="text-sm font-medium text-right mb-3 text-muted-foreground">
          شريط مستويات {typeLabel(barType)}
          {ownerLabel ? ` — ${ownerLabel}` : ''}
          {' '}({sorted.map((l) => l.name_ar).join(' – ')})
        </p>
        <div className="relative h-8 w-full rounded-full overflow-hidden bg-muted flex">
          {sorted.map((l) => {
            const share = ((l.max_score - l.min_score + 1) / span) * 100;
            return (
              <div
                key={l.id}
                className="h-full flex items-center justify-center text-xs font-bold text-white overflow-hidden"
                style={{ width: `${share}%`, background: l.color ?? '#94a3b8' }}
                title={`${l.name_ar}: ${l.min_score} – ${l.max_score} نقطة`}
              >
                {share >= 10 ? l.name_ar : ''}
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground pt-2 mt-1" dir="ltr">
          <span>{floor}</span>
          <span>{ceiling}</span>
        </div>
      </div>
    );
  };

  return (
    <AdminLayout title="المستويات">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في المستويات..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <Select
              value={filterType || 'all'}
              onValueChange={(v) => {
                setLevelsPage(1);
                setFilterType(v === 'all' ? '' : v);
                setFilterOwnerId('');
              }}
            >
              <SelectTrigger className="w-36"><SelectValue placeholder="كل الأنواع" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأنواع</SelectItem>
                {TYPE_OPTIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {filterType === 'assessment' && (
              <Select
                value={filterOwnerId || 'all'}
                onValueChange={(v) => { setLevelsPage(1); setFilterOwnerId(v === 'all' ? '' : v); }}
              >
                <SelectTrigger className="w-52"><SelectValue placeholder="اختر القياس" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل قياس المهارات</SelectItem>
                  {assessments.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {filterType === 'category' && (
              <Select
                value={filterOwnerId || 'all'}
                onValueChange={(v) => { setLevelsPage(1); setFilterOwnerId(v === 'all' ? '' : v); }}
              >
                <SelectTrigger className="w-52"><SelectValue placeholder="اختر المجال" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل المجالات</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ViewToggle view={view} onChange={handleViewChange} />
            <Button variant="outline" size="sm" onClick={handleExport} disabled={items.length === 0}>
              <FileDown className="h-4 w-4 ml-2" /> تصدير Excel
            </Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة مستوى</Button>
          </div>
        </div>

        <LevelBar />

        {view === 'table' ? (
          <div dir="rtl">
            <AdminTableShell>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">الترتيب</TableHead>
                    <TableHead className="text-right">الاسم (عربي)</TableHead>
                    <TableHead className="text-right">النوع</TableHead>
                    <TableHead className="text-right">نطاق الدرجة (نقطة)</TableHead>
                    <TableHead className="text-right">اللون</TableHead>
                    <TableHead className="text-right">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={6} rows={4} />
                  ) : filteredItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        {search ? 'لا نتائج للبحث' : 'لا توجد مستويات'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    [...paginatedItems].sort((a, b) => a.min_score - b.min_score).map((item, idx) => (
                      <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                        <TableCell className="text-right">{(levelsPage - 1) * levelsPerPage + idx + 1}</TableCell>
                        <TableCell className="text-right font-medium">
                          <div className="flex items-center gap-2 justify-start">
                            {item.name_ar}
                            {item.color && <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: item.color }} />}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-col items-start gap-0.5">
                            <Badge variant={item.type === 'assessment' ? 'secondary' : 'outline'} className="text-xs">
                              {typeLabel(item.type)}
                            </Badge>
                            <span className="text-xs text-muted-foreground pt-2">{ownerName(item)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="font-mono text-sm" dir="ltr">{item.min_score} – {item.max_score}</span>
                        </TableCell>
                        <TableCell className="text-right">
                          {item.color ? (
                            <div className="flex items-center gap-2 justify-start">
                              <div className="w-5 h-5 rounded-full border flex-shrink-0" style={{ background: item.color }} />
                              <span className="font-mono text-xs" dir="ltr">{item.color}</span>
                            </div>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </AdminTableShell>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border bg-card animate-pulse h-36" />
              ))
            ) : filteredItems.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">
                {search ? 'لا نتائج للبحث' : 'لا توجد مستويات'}
              </p>
            ) : (
              [...paginatedItems].sort((a, b) => a.min_score - b.min_score).map((item, idx) => (
                <div key={item.id} className="rounded-xl border bg-card overflow-hidden admin-row-in flex flex-col" style={{ animationDelay: `${idx * 25}ms` }}>
                  <div
                    className="px-4 py-5 text-center text-white font-bold text-lg"
                    style={{ background: item.color ?? '#94a3b8' }}
                  >
                    {item.name_ar}
                  </div>
                  <div className="p-4 flex flex-col gap-2">
                    <p className="text-xs text-muted-foreground pt-2text-center">{item.name_en}</p>
                    <div className="flex items-center justify-between gap-1">
                      <Badge variant={item.type === 'assessment' ? 'secondary' : 'outline'} className="text-xs">
                        {typeLabel(item.type)}
                      </Badge>
                      <span className="text-xs text-muted-foreground pt-2truncate max-w-[8rem] text-right">
                        {ownerName(item)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground pt-2">ترتيب {(levelsPage - 1) * levelsPerPage + idx + 1}</span>
                      <span className="font-mono text-xs font-semibold" dir="ltr">{item.min_score} – {item.max_score}</span>
                    </div>
                    <div className="flex justify-end mt-1">
                      <ActionMenu item={item} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        <Dialog open={creating} onOpenChange={(o) => !o && setCreating(false)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>إضافة مستوى</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>تعديل مستوى</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AdminPagination
          meta={levelsMeta}
          page={levelsPage}
          onPage={(p) => { setLevelsPage(p); }}
          perPage={levelsPerPage}
          onPerPage={(n) => { setLevelsPerPage(n); setLevelsPage(1); }}
        />

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف المستوى؟</AlertDialogTitle>
              <AlertDialogDescription>لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>{deleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Recommendation Delete */}
        <AlertDialog open={recDeleteId !== null} onOpenChange={(o) => !o && setRecDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف التوصية؟</AlertDialogTitle>
              <AlertDialogDescription>لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={recDeleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitRecDelete} disabled={recDeleting}>{recDeleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Level Details Sheet */}
        <Sheet open={!!viewingLevel} onOpenChange={(o) => !o && setViewingLevel(null)}>
          <SheetContent side="left" className="w-full sm:max-w-xl overflow-y-auto" style={{ direction: 'rtl' }}>
            <SheetHeader className="text-right">
              <SheetTitle className="flex items-center gap-2">
                {viewingLevel?.color && (
                  <span className="inline-block w-4 h-4 rounded-full flex-shrink-0" style={{ background: viewingLevel.color }} />
                )}
                {viewingLevel?.name_ar}
              </SheetTitle>
            </SheetHeader>

            {viewingLevel && (
              <div className="mt-4 space-y-5">
                {/* Level info */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {enFields && (
                    <div className="rounded-lg border p-3 space-y-1">
                      <p className="text-xs text-muted-foreground pt-2">الاسم الإنجليزي</p>
                      <p className="font-medium" dir="ltr">{viewingLevel.name_en}</p>
                    </div>
                  )}
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground pt-2">نطاق الدرجة (نقطة)</p>
                    <p className="font-mono font-medium" dir="ltr">{viewingLevel.min_score} – {viewingLevel.max_score}</p>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground pt-2">النوع</p>
                    <Badge variant={viewingLevel.type === 'assessment' ? 'secondary' : 'outline'}>
                      {typeLabel(viewingLevel.type)}
                    </Badge>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground pt-2">
                      {TYPE_OPTIONS.find((o) => o.value === (viewingLevel.type ?? 'assessment'))?.ownerLabel}
                    </p>
                    <p className="font-medium text-sm">{ownerName(viewingLevel)}</p>
                  </div>
                </div>

                {/* Recommendations */}
                <div>
                  <div className="flex items-center justify-between border-b pb-2 mb-3">
                    {!recCreating && !recEditing && (
                      <Button size="sm" variant="outline" onClick={openRecCreate}>
                        <PlusCircle className="h-4 w-4 ml-1" /> إضافة توصية
                      </Button>
                    )}
                    <p className="text-sm font-semibold">التوصيات ({recMeta?.total ?? 0})</p>
                  </div>

                  {/* Inline create form */}
                  {recCreating && (
                    <div className="rounded-lg border bg-muted/30 p-3 mb-4">
                      <div className="flex items-center justify-between mb-3">
                        <button
                          type="button"
                          onClick={() => setRecCreating(false)}
                          className="text-xs text-muted-foreground pt-2hover:text-foreground"
                        >
                          إلغاء ✕
                        </button>
                        <p className="text-sm font-semibold">توصية جديدة</p>
                      </div>
                      {RecFormBody({ form: recForm, setForm: setRecForm })}
                      <Button onClick={submitRecCreate} disabled={recSaving} className="w-full mt-3">
                        {recSaving ? 'جارٍ الحفظ...' : 'حفظ'}
                      </Button>
                    </div>
                  )}

                  {recLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-lg border bg-muted animate-pulse" />
                      ))}
                    </div>
                  ) : recItems.length === 0 && !recCreating ? (
                    <p className="text-center text-muted-foreground text-sm py-6">لا توجد توصيات لهذا المستوى</p>
                  ) : (
                    <div className="space-y-2">
                      {recItems.map((rec) =>
                        recEditing?.id === rec.id ? (
                          /* Inline edit form */
                          <div key={rec.id} className="rounded-lg border bg-muted/30 p-3">
                            <div className="flex items-center justify-between mb-3">
                              <button
                                type="button"
                                onClick={() => setRecEditing(null)}
                                className="text-xs text-muted-foreground pt-2hover:text-foreground"
                              >
                                إلغاء ✕
                              </button>
                              <p className="text-sm font-semibold">تعديل التوصية</p>
                            </div>
                            {RecFormBody({ form: recForm, setForm: setRecForm })}
                            <Button onClick={submitRecUpdate} disabled={recSaving} className="w-full mt-3">
                              {recSaving ? 'جارٍ الحفظ...' : 'حفظ'}
                            </Button>
                          </div>
                        ) : (
                          <div key={rec.id} className="rounded-lg border p-3 space-y-1 text-right">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openRecEdit(rec)}>
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setRecDeleteId(rec.id)}>
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                              <div className="flex items-center gap-2 flex-1 justify-end">
                                <p className="font-medium text-sm">{rec.title_ar ?? '—'}</p>
                                <Badge variant="outline" className="text-xs flex-shrink-0">
                                  {REC_TYPES.find((t) => t.value === rec.type)?.label ?? rec.type ?? '—'}
                                </Badge>
                              </div>
                            </div>
                            {rec.body_ar && (
                              <p className="text-xs text-muted-foreground pt-2line-clamp-2">{rec.body_ar}</p>
                            )}
                            {(rec.min_score != null || rec.max_score != null) && (
                              <p className="text-xs text-muted-foreground pt-2" dir="ltr">
                                {rec.min_score ?? 0}% – {rec.max_score ?? 100}%
                              </p>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                  {recMeta && recMeta.last_page > 1 && (
                    <div className="mt-3">
                      <AdminPagination meta={recMeta} page={recPage} onPage={setRecPage} />
                    </div>
                  )}
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </AdminLayout>
  );
}
