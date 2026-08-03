import { useCallback, useEffect, useState } from 'react';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Plus, MoreVertical, Pencil, Trash2, FileDown } from 'lucide-react';
import { ICON_MAP, IconPicker } from '@/components/admin/IconPicker';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { adminApi } from '@/services/adminApiService';
import { exportToExcel } from '@/utils/exportExcel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import type { SkillDomain } from './CategoriesPage';
import { useEnglishFields } from '@/hooks/useEnglishFields';

interface Skill {
  id: number;
  /** The skill domain (مجال المهارات) this skill belongs to. Required. */
  category_id: number | null;
  category?: { id: number; name_ar: string; name_en: string; color?: string | null } | null;
  name_ar: string;
  name_en: string;
  description_ar?: string;
  description_en?: string;
  slug: string;
  icon?: string;
  color?: string;
  questions_count?: number;
}
interface FormState {
  category_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  icon: string;
  color: string;
}
const emptyForm: FormState = { category_id: '', name_ar: '', name_en: '', description_ar: '', description_en: '', icon: '', color: '' };
const ALL_CATEGORIES = 'all';

export default function SkillsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const [items, setItems] = useState<Skill[]>([]);
  const [categories, setCategories] = useState<SkillDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('admin_skills_view') as 'table' | 'grid') ?? 'table');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Skill | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleViewChange = (v: 'table' | 'grid') => {
    setView(v);
    localStorage.setItem('admin_skills_view', v);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (search) params.search = search;
      if (filterCategoryId) params.category_id = filterCategoryId;
      const res = await adminApi.skills.list(Object.keys(params).length ? params : undefined);
      const payload = res.data as unknown as Skill[] | { data: Skill[] };
      setItems(Array.isArray(payload) ? payload : (payload as { data: Skill[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المهارات');
    } finally { setLoading(false); }
  }, [search, filterCategoryId]);

  // The domains that populate both the filter and the form's المجال select.
  const loadCategories = useCallback(async () => {
    try {
      const res = await adminApi.categories.list();
      const payload = res.data as unknown as SkillDomain[] | { data: SkillDomain[] };
      setCategories(Array.isArray(payload) ? payload : (payload as { data: SkillDomain[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل مجالات المهارات');
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const openCreate = () => {
    // Pre-select the filtered domain so adding inside a filtered view is one less click.
    setForm({ ...emptyForm, category_id: filterCategoryId });
    setFieldErrors({});
    setCreating(true);
  };
  const openEdit = (s: Skill) => {
    setForm({ category_id: s.category_id ? String(s.category_id) : '', name_ar: s.name_ar, name_en: s.name_en, description_ar: s.description_ar ?? '', description_en: s.description_en ?? '', icon: s.icon ?? '', color: s.color ?? '' });
    setFieldErrors({});
    setEditing(s);
  };

  const buildPayload = () => ({
    category_id: form.category_id ? Number(form.category_id) : null,
    name_ar: form.name_ar, name_en: form.name_en || null,
    description_ar: form.description_ar || null, description_en: form.description_en || null,
    icon: form.icon || null, color: form.color || null,
  });

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const submitCreate = async () => {
    setSaving(true);
    try {
      await adminApi.skills.create(buildPayload());
      toast.success('تمت إضافة المهارة');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة المهارة');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.skills.update(editing.id, buildPayload());
      toast.success('تم تحديث المهارة');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث المهارة');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.skills.remove(deleteId);
      toast.success('تم حذف المهارة');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف المهارة');
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((s) => ({ ...s, questions_count: s.questions_count ?? 0, icon: s.icon ?? '', color: s.color ?? '', category_name: s.category?.name_ar ?? '' })),
      [
        { key: 'name_ar', header: 'الاسم العربي' },
        { key: 'name_en', header: 'الاسم الإنجليزي' },
        { key: 'category_name', header: 'المجال' },
        { key: 'slug', header: 'المعرف' },
        { key: 'icon', header: 'الأيقونة' },
        { key: 'color', header: 'اللون' },
        { key: 'questions_count', header: 'عدد الأسئلة' },
      ],
      'skills',
    );
  };

  const ActionMenu = ({ item }: { item: Skill }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
      <div className="space-y-2">
        <Label>المجال</Label>
        <Select
          value={form.category_id || undefined}
          onValueChange={(v) => { setForm({ ...form, category_id: v }); clearFieldError('category_id'); }}
        >
          <SelectTrigger className={cn(fieldErrors.category_id && 'border-destructive')}>
            <SelectValue placeholder="اختر المجال" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                <span className="flex items-center gap-2">
                  {c.color && <span className="w-3 h-3 rounded-full border flex-shrink-0" style={{ background: c.color }} />}
                  {c.name_ar}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError msg={fieldErrors.category_id} />
      </div>
      <div className={pairGrid}>
        <div className="space-y-2">
          <Label>{arLabel('الاسم')}</Label>
          <Input className={cn(fieldErrors.name_ar && 'border-destructive')} value={form.name_ar} onChange={(e) => { setForm({ ...form, name_ar: e.target.value }); clearFieldError('name_ar'); }} />
          <FieldError msg={fieldErrors.name_ar} />
        </div>
        {enFields && (
          <div className="space-y-2">
            <Label>الاسم (إنجليزي)</Label>
            <Input className={cn(fieldErrors.name_en && 'border-destructive')} value={form.name_en} onChange={(e) => { setForm({ ...form, name_en: e.target.value }); clearFieldError('name_en'); }} />
            <FieldError msg={fieldErrors.name_en} />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label>{arLabel('الوصف')}</Label>
        <Textarea value={form.description_ar} onChange={(e) => { setForm({ ...form, description_ar: e.target.value }); clearFieldError('description_ar'); }} rows={2} />
        <FieldError msg={fieldErrors.description_ar} />
      </div>
      {enFields && (
        <div className="space-y-2">
          <Label>الوصف (إنجليزي)</Label>
          <Textarea value={form.description_en} onChange={(e) => { setForm({ ...form, description_en: e.target.value }); clearFieldError('description_en'); }} rows={2} />
          <FieldError msg={fieldErrors.description_en} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>الأيقونة</Label>
          <IconPicker value={form.icon} onChange={(v) => { setForm({ ...form, icon: v }); clearFieldError('icon'); }} />
          <FieldError msg={fieldErrors.icon} />
        </div>
        <div className="space-y-2">
          <Label>اللون</Label>
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(form.color) ? form.color : '#22c55e'}
              onChange={(e) => { setForm({ ...form, color: e.target.value }); clearFieldError('color'); }}
              className="w-10 h-10 rounded cursor-pointer border border-input p-0.5 bg-background flex-shrink-0"
            />
            <Input
              value={form.color}
              onChange={(e) => { setForm({ ...form, color: e.target.value }); clearFieldError('color'); }}
              placeholder="#22c55e"
              className="font-mono"
            />
          </div>
          <FieldError msg={fieldErrors.color} />
        </div>
      </div>
    </div>
  );

  return (
    <AdminLayout title="المهارات">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في المهارات..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <Select
              value={filterCategoryId || ALL_CATEGORIES}
              onValueChange={(v) => setFilterCategoryId(v === ALL_CATEGORIES ? '' : v)}
            >
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>كل المجالات</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <ViewToggle view={view} onChange={handleViewChange} />
            <Button variant="outline" size="sm" onClick={handleExport} disabled={items.length === 0}>
              <FileDown className="h-4 w-4 ml-2" /> تصدير Excel
            </Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة مهارة</Button>
          </div>
        </div>

        {view === 'table' ? (
          <AdminTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الاسم (عربي)</TableHead>
                  <TableHead className="text-right">المجال</TableHead>
                  <TableHead className="text-right">المعرّف</TableHead>
                  <TableHead className="text-right">الأيقونة</TableHead>
                  <TableHead className="text-right">اللون</TableHead>
                  <TableHead className="text-right">الأسئلة</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={7} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا توجد مهارات</TableCell>
                  </TableRow>
                ) : (
                  items.map((item, idx) => (
                    <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="text-right font-medium">{item.name_ar}</TableCell>
                      <TableCell className="text-right">
                        {item.category ? (
                          <Badge
                            variant="outline"
                            style={item.category.color ? { borderColor: item.category.color, color: item.category.color } : undefined}
                          >
                            {item.category.name_ar}
                          </Badge>
                        ) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground font-mono text-xs" dir="ltr">{item.slug}</TableCell>
                      <TableCell className="text-right">
                        {item.icon && ICON_MAP[item.icon]
                          ? (() => { const I = ICON_MAP[item.icon!]!; return <span className="flex items-center gap-1 justify-start"><I className="h-4 w-4 flex-shrink-0" /><span className="text-xs text-muted-foreground pt-2font-mono" dir="ltr">{item.icon}</span></span>; })()
                          : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        {item.color ? (
                          <div className="flex items-center gap-2 justify-end">
                            <span className="font-mono text-xs" dir="ltr">{item.color}</span>
                            <div className="w-5 h-5 rounded-full border flex-shrink-0" style={{ background: item.color }} />
                          </div>
                        ) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant="outline"><span dir="ltr">{item.questions_count ?? 0}</span></Badge>
                      </TableCell>
                      <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </AdminTableShell>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="rounded-xl border bg-card animate-pulse h-36" />
              ))
            ) : items.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">لا توجد مهارات</p>
            ) : (
              items.map((item, idx) => {
                const Icon = item.icon ? ICON_MAP[item.icon] : null;
                return (
                  <div key={item.id} className="rounded-xl border bg-card overflow-hidden admin-row-in flex flex-col" style={{ animationDelay: `${idx * 25}ms` }}>
                    <div className="h-1.5 w-full" style={{ background: item.color ?? '#94a3b8' }} />
                    <div className="flex-1 p-4 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                          {/* RTL flex-start = right; name_ar first → rightmost, icon trails to the left */}
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm truncate text-right">{item.name_ar}</span>
                            {Icon && <Icon className="h-4 w-4 flex-shrink-0" style={{ color: item.color ?? undefined }} />}
                          </div>
                          <span className="text-xs text-muted-foreground pt-2truncate text-right">{item.name_en}</span>
                          {item.category && (
                            <span
                              className="text-[11px] truncate text-right"
                              style={{ color: item.category.color ?? undefined }}
                            >
                              {item.category.name_ar}
                            </span>
                          )}
                        </div>
                        <ActionMenu item={item} />
                      </div>
                      <div className="flex items-center justify-between mt-auto pt-2 border-t">
                        <span className="font-mono text-xs text-muted-foreground pt-2truncate max-w-[8rem]" dir="ltr">{item.slug}</span>
                        <Badge variant="outline" className="text-xs"><span dir="ltr">{item.questions_count ?? 0} سؤال</span></Badge>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl">
            <DialogHeader><DialogTitle>إضافة مهارة</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl">
            <DialogHeader><DialogTitle>تعديل مهارة</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف المهارة؟</AlertDialogTitle>
              <AlertDialogDescription>لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>
                {deleting ? 'جارٍ الحذف...' : 'حذف'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
