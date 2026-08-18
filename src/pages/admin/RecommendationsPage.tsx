import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, Power, PowerOff } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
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

type ScopeType = 'assessment' | 'category' | 'skill';
interface Assessment { id: number; title_ar: string }
interface Category { id: number; name_ar: string; assessment_id: number }
interface Skill { id: number; name_ar: string; category_id: number | null; category?: { id: number; name_ar: string } | null }
interface Level {
  id: number;
  name_ar: string;
  min_score?: number;
  max_score?: number;
  color?: string | null;
  type?: ScopeType | null;
  assessment_id?: number | null;
  category_id?: number | null;
  skill_id?: number | null;
}
interface Recommendation {
  id: number;
  title_ar: string; title_en: string;
  body_ar: string; body_en: string;
  assessment_id?: number | null; category_id?: number | null; skill_id?: number | null; level_id?: number | null;
  min_score: number; max_score: number;
  type: 'improvement' | 'maintenance' | 'excellence';
  is_active: boolean;
  assessment?: { id: number; title_ar: string } | null;
  category?: { id: number; name_ar: string } | null;
  skill?: { id: number; name_ar: string } | null;
  level?: { id: number; name_ar: string } | null;
}
interface FormState {
  title_ar: string; title_en: string;
  body_ar: string; body_en: string;
  scope: ScopeType;
  assessment_id: string; category_id: string; skill_id: string; level_id: string;
  min_score: string; max_score: string;
  type: string; is_active: boolean;
}
const emptyForm: FormState = { title_ar: '', title_en: '', body_ar: '', body_en: '', scope: 'assessment', assessment_id: '', category_id: '', skill_id: '', level_id: '', min_score: '0', max_score: '100', type: 'improvement', is_active: true };
const typeLabels: Record<string, string> = { improvement: 'تحسين', maintenance: 'استمرارية', excellence: 'تميّز' };
const typeVariant: Record<string, 'default' | 'secondary' | 'outline'> = { improvement: 'default', maintenance: 'secondary', excellence: 'outline' };

export default function RecommendationsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const [items, setItems] = useState<Recommendation[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [filterAssessmentId, setFilterAssessmentId] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterSkillId, setFilterSkillId] = useState('');
  const [filterType, setFilterType] = useState('');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Recommendation | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  /** Skill options narrowed by the domain filter above them. */
  const filteredSkills = filterCategoryId
    ? skills.filter((s) => String(s.category_id) === filterCategoryId)
    : skills;

  const loadMeta = useCallback(async () => {
    try {
      const [aRes, sRes, lRes] = await Promise.all([
        adminApi.assessments.list({ per_page: 100 }),
        adminApi.skills.list(),
        adminApi.levels.list(),
      ]);
      const ap = aRes.data as unknown as { data: Assessment[] };
      setAssessments(Array.isArray(aRes.data) ? aRes.data as unknown as Assessment[] : ap.data ?? []);
      const sp = sRes.data as unknown as Skill[];
      setSkills(Array.isArray(sp) ? sp : []);
      const lp = lRes.data as unknown as Level[] | { data: Level[] };
      setLevels(Array.isArray(lp) ? lp : lp?.data ?? []);
    } catch (err) { console.error(err); }
  }, []);

  // Domains are global — fetched once, not per assessment.
  const loadCategories = useCallback(async () => {
    try {
      const res = await adminApi.categories.list();
      const p = res.data as unknown as Category[] | { data: Category[] };
      setAllCategories(Array.isArray(p) ? p : (p as { data: Category[] }).data ?? []);
    } catch (err) { console.error(err); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, per_page: perPage };
      if (filterAssessmentId) params.assessment_id = filterAssessmentId;
      if (filterCategoryId) params.category_id = filterCategoryId;
      if (filterSkillId) params.skill_id = filterSkillId;
      if (filterType) params.type = filterType;
      const res = await adminApi.recommendations.list(params);
      const payload = res.data as unknown as { data: Recommendation[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل التوصيات');
    } finally { setLoading(false); }
  }, [page, perPage, filterAssessmentId, filterCategoryId, filterSkillId, filterType]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const buildPayload = () => {
    if (!form.title_ar.trim()) {
      toast.error('العنوان بالعربي مطلوب');
      return null;
    }
    const base = { title_ar: form.title_ar, title_en: form.title_en || null, body_ar: form.body_ar, body_en: form.body_en || null, min_score: Number(form.min_score), max_score: Number(form.max_score), type: form.type, is_active: form.is_active, level_id: form.level_id ? Number(form.level_id) : null, assessment_id: null as number | null, category_id: null as number | null, skill_id: null as number | null };
    if (form.scope === 'assessment') base.assessment_id = form.assessment_id ? Number(form.assessment_id) : null;
    if (form.scope === 'category') { base.assessment_id = form.assessment_id ? Number(form.assessment_id) : null; base.category_id = form.category_id ? Number(form.category_id) : null; }
    if (form.scope === 'skill') base.skill_id = form.skill_id ? Number(form.skill_id) : null;
    return base;
  };

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (r: Recommendation) => {
    const scope: ScopeType = r.skill_id ? 'skill' : r.category_id ? 'category' : 'assessment';
    setForm({ title_ar: r.title_ar, title_en: r.title_en, body_ar: r.body_ar, body_en: r.body_en, scope, assessment_id: r.assessment_id ? String(r.assessment_id) : '', category_id: r.category_id ? String(r.category_id) : '', skill_id: r.skill_id ? String(r.skill_id) : '', level_id: r.level_id ? String(r.level_id) : '', min_score: String(r.min_score), max_score: String(r.max_score), type: r.type, is_active: r.is_active });
    setFieldErrors({});
    setEditing(r);
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.recommendations.create(payload);
      toast.success('تمت الإضافة');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل الحفظ');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.recommendations.update(editing.id, payload);
      toast.success('تم التحديث');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل التحديث');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try { await adminApi.recommendations.remove(deleteId); toast.success('تم الحذف'); setDeleteId(null); await load(); }
    catch (err) { console.error(err); toast.error('فشل الحذف'); }
    finally { setDeleting(false); }
  };

  const toggleActive = async (r: Recommendation) => {
    try {
      if (r.is_active) {
        await adminApi.recommendations.deactivate(r.id);
      } else {
        await adminApi.recommendations.activate(r.id);
      }
      toast.success(r.is_active ? 'تم التعطيل' : 'تم التفعيل');
      await load();
    } catch (err) { console.error(err); }
  };

  const scopeLabel = (r: Recommendation) => {
    if (r.skill_id && r.skill) return `مهارة: ${r.skill.name_ar}`;
    if (r.category_id && r.category) return `فئة: ${r.category.name_ar}`;
    if (r.assessment_id && r.assessment) return `قياس: ${r.assessment.title_ar}`;
    return '—';
  };

  // Levels belong to one owner — only offer bands for the selected assessment /
  // category / skill. No owner selected ⇒ empty list (not every level).
  const levelOwnerReady =
    (form.scope === 'assessment' && !!form.assessment_id)
    || (form.scope === 'category' && !!form.category_id)
    || (form.scope === 'skill' && !!form.skill_id);

  const scopedLevels = !levelOwnerReady
    ? []
    : levels.filter((l) => {
      if (form.scope === 'assessment') {
        return (l.type ?? 'assessment') === 'assessment' && String(l.assessment_id) === form.assessment_id;
      }
      if (form.scope === 'category') {
        return l.type === 'category' && String(l.category_id) === form.category_id;
      }
      return l.type === 'skill' && String(l.skill_id) === form.skill_id;
    });

  const ActionMenu = ({ item }: { item: Recommendation }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}><Pencil className="ml-2 h-4 w-4" /> تعديل</DropdownMenuItem>
        <DropdownMenuItem onClick={() => toggleActive(item)}>
          {item.is_active ? <PowerOff className="ml-2 h-4 w-4 text-amber-500" /> : <Power className="ml-2 h-4 w-4 text-emerald-500" />}
          {item.is_active ? 'تعطيل' : 'تفعيل'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}><Trash2 className="ml-2 h-4 w-4" /> حذف</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
      <div className={pairGrid}>
        <div className="space-y-2">
          <Label>{arLabel('العنوان')}</Label>
          <Input value={form.title_ar} onChange={(e) => { setForm({ ...form, title_ar: e.target.value }); clearFieldError('title_ar'); }} />
          <FieldError msg={fieldErrors.title_ar} />
        </div>
        {enFields && (
          <div className="space-y-2">
            <Label>العنوان (إنجليزي)</Label>
            <Input value={form.title_en} onChange={(e) => { setForm({ ...form, title_en: e.target.value }); clearFieldError('title_en'); }} />
            <FieldError msg={fieldErrors.title_en} />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label>{arLabel('المحتوى')}</Label>
        <Textarea value={form.body_ar} onChange={(e) => { setForm({ ...form, body_ar: e.target.value }); clearFieldError('body_ar'); }} rows={3} />
        <FieldError msg={fieldErrors.body_ar} />
      </div>
      {enFields && (
        <div className="space-y-2">
          <Label>المحتوى (إنجليزي)</Label>
          <Textarea value={form.body_en} onChange={(e) => { setForm({ ...form, body_en: e.target.value }); clearFieldError('body_en'); }} rows={3} />
          <FieldError msg={fieldErrors.body_en} />
        </div>
      )}
      <div className="space-y-2">
        <Label>نطاق التوصية</Label>
        <div className="flex gap-4">
          {(['assessment', 'category', 'skill'] as ScopeType[]).map((s) => (
            <label key={s} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={form.scope === s}
                onChange={() => {
                  // Switching scope invalidates owner + level — bands are type-specific.
                  setForm({ ...form, scope: s, assessment_id: '', category_id: '', skill_id: '', level_id: '' });
                  clearFieldError('scope');
                }}
                className="accent-primary"
              />
              <span className="text-sm">{s === 'assessment' ? 'قياس' : s === 'category' ? 'فئة' : 'مهارة'}</span>
            </label>
          ))}
        </div>
        <FieldError msg={fieldErrors.scope} />
      </div>
      {/* A domain-scoped recommendation still needs its assessment: the domain is
          shared, so the pair (قياس + مجال) is what identifies it. The two selects
          are independent now — picking an assessment no longer filters the domains. */}
      {(form.scope === 'assessment' || form.scope === 'category') && (
        <div className="space-y-2">
          <Label>القياس</Label>
          <Select
            value={form.assessment_id}
            onValueChange={(v) => {
              setForm({
                ...form,
                assessment_id: v,
                // Assessment-scoped levels change with the owner; category/skill keep theirs.
                level_id: form.scope === 'assessment' ? '' : form.level_id,
              });
              clearFieldError('assessment_id');
            }}
          >
            <SelectTrigger><SelectValue placeholder="اختر القياس" /></SelectTrigger>
            <SelectContent>{assessments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>)}</SelectContent>
          </Select>
          <FieldError msg={fieldErrors.assessment_id} />
        </div>
      )}
      {form.scope === 'category' && (
        <div className="space-y-2">
          <Label>المجال</Label>
          <Select
            value={form.category_id}
            onValueChange={(v) => {
              setForm({ ...form, category_id: v, level_id: '' });
              clearFieldError('category_id');
            }}
          >
            <SelectTrigger><SelectValue placeholder="اختر المجال" /></SelectTrigger>
            <SelectContent>{allCategories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>)}</SelectContent>
          </Select>
          <FieldError msg={fieldErrors.category_id} />
        </div>
      )}
      {form.scope === 'skill' && (
        <div className="space-y-2">
          <Label>المهارة</Label>
          <Select
            value={form.skill_id}
            onValueChange={(v) => {
              setForm({ ...form, skill_id: v, level_id: '' });
              clearFieldError('skill_id');
            }}
          >
            <SelectTrigger><SelectValue placeholder="اختر المهارة" /></SelectTrigger>
            <SelectContent>
              {skills.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name_ar}
                  {s.category && <span className="text-muted-foreground text-xs"> — {s.category.name_ar}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.skill_id} />
        </div>
      )}
      <div className="space-y-2">
        <Label>المستوى (اختياري)</Label>
        <Select
          value={form.level_id || 'none'}
          onValueChange={(v) => { setForm({ ...form, level_id: v === 'none' ? '' : v }); clearFieldError('level_id'); }}
          disabled={!levelOwnerReady}
        >
          <SelectTrigger>
            <SelectValue placeholder={levelOwnerReady ? 'بلا مستوى' : 'اختر النطاق أولاً'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">بلا مستوى</SelectItem>
            {scopedLevels.map((l) => (
              <SelectItem key={l.id} value={String(l.id)}>
                <span className="inline-flex items-center gap-2">
                  {l.color && (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: l.color }}
                    />
                  )}
                  <span style={l.color ? { color: l.color } : undefined}>
                    {l.name_ar}
                    {l.min_score != null && l.max_score != null && (
                      <span className="text-muted-foreground" dir="ltr"> ({l.min_score}–{l.max_score})</span>
                    )}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError msg={fieldErrors.level_id} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>الحد الأدنى للدرجة (%)</Label>
          <Input type="number" min={0} max={100} value={form.min_score} onChange={(e) => { setForm({ ...form, min_score: e.target.value }); clearFieldError('min_score'); }} className={cn(fieldErrors.min_score && 'border-destructive')} />
          <FieldError msg={fieldErrors.min_score} />
        </div>
        <div className="space-y-2">
          <Label>الحد الأعلى للدرجة (%)</Label>
          <Input type="number" min={0} max={100} value={form.max_score} onChange={(e) => { setForm({ ...form, max_score: e.target.value }); clearFieldError('max_score'); }} className={cn(fieldErrors.max_score && 'border-destructive')} />
          <FieldError msg={fieldErrors.max_score} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>النوع</Label>
          <Select value={form.type} onValueChange={(v) => { setForm({ ...form, type: v }); clearFieldError('type'); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="improvement">تحسين</SelectItem>
              <SelectItem value="maintenance">استمرارية</SelectItem>
              <SelectItem value="excellence">تميّز</SelectItem>
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.type} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-3 pt-6">
            <Label htmlFor="rec_is_active" className="cursor-pointer">نشط</Label>
            <Switch id="rec_is_active" dir="ltr" checked={form.is_active} onCheckedChange={(v) => { setForm({ ...form, is_active: v }); clearFieldError('is_active'); }} />
          </div>
          <FieldError msg={fieldErrors.is_active} />
        </div>
      </div>
    </div>
  );

  return (
    <AdminLayout title="التوصيات">
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap justify-between">
          <div className="flex gap-2 flex-wrap">
            <Select value={filterAssessmentId || 'all'} onValueChange={(v) => { setPage(1); setFilterAssessmentId(v === 'all' ? '' : v); }}>
              <SelectTrigger className="w-44"><SelectValue placeholder="كل قياس المهارات" /></SelectTrigger>
              <SelectContent><SelectItem value="all">كل قياس المهارات</SelectItem>{assessments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>)}</SelectContent>
            </Select>
            {/* Domain filter — also narrows the skill filter beside it. */}
            <Select
              value={filterCategoryId || 'all'}
              onValueChange={(v) => {
                setPage(1);
                const next = v === 'all' ? '' : v;
                setFilterCategoryId(next);
                // Drop a skill filter that no longer belongs to the chosen domain.
                if (next && !skills.some((s) => String(s.id) === filterSkillId && String(s.category_id) === next)) {
                  setFilterSkillId('');
                }
              }}
            >
              <SelectTrigger className="w-40"><SelectValue placeholder="كل المجالات" /></SelectTrigger>
              <SelectContent><SelectItem value="all">كل المجالات</SelectItem>{allCategories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={filterSkillId || 'all'} onValueChange={(v) => { setPage(1); setFilterSkillId(v === 'all' ? '' : v); }}>
              <SelectTrigger className="w-36"><SelectValue placeholder="كل المهارات" /></SelectTrigger>
              <SelectContent><SelectItem value="all">كل المهارات</SelectItem>{filteredSkills.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={filterType || 'all'} onValueChange={(v) => { setPage(1); setFilterType(v === 'all' ? '' : v); }}>
              <SelectTrigger className="w-32"><SelectValue placeholder="كل الأنواع" /></SelectTrigger>
              <SelectContent><SelectItem value="all">كل الأنواع</SelectItem><SelectItem value="improvement">تحسين</SelectItem><SelectItem value="maintenance">استمرارية</SelectItem><SelectItem value="excellence">تميّز</SelectItem></SelectContent>
            </Select>
          </div>
          <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة توصية</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">العنوان (عربي)</TableHead>
                <TableHead className="text-right">النطاق</TableHead>
                <TableHead className="text-right">المستوى</TableHead>
                <TableHead className="text-right">نطاق الدرجة</TableHead>
                <TableHead className="text-right">النوع</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={7} rows={4} />
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا توجد توصيات</TableCell></TableRow>
              ) : (
                items.map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right font-medium">{item.title_ar}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">{scopeLabel(item)}</TableCell>
                    <TableCell className="text-right">{item.level?.name_ar ?? '—'}</TableCell>
                    <TableCell className="text-right"><span dir="ltr">{item.min_score}%–{item.max_score}%</span></TableCell>
                    <TableCell><Badge variant={typeVariant[item.type] ?? 'secondary'}>{typeLabels[item.type] ?? item.type}</Badge></TableCell>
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
            <DialogHeader><DialogTitle>إضافة توصية</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>تعديل توصية</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>حذف التوصية؟</AlertDialogTitle><AlertDialogDescription>لا يمكن التراجع.</AlertDialogDescription></AlertDialogHeader>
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
