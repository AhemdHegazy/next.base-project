import { useCallback, useEffect, useState } from 'react';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Plus, MoreVertical, Pencil, Trash2, FileDown } from 'lucide-react';
import { ICON_MAP, IconPicker } from '@/components/admin/IconPicker';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { exportToExcel } from '@/utils/exportExcel';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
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
import { toast } from 'sonner';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';

interface RelatedValueSkill {
  id: number;
  category_id: number;
  skill_id?: number | null;
  title: string;
  icon?: string;
  type: string;
  order: number;
  /** Eager-loaded by the API (RelatedValueSkillResource whenLoaded). */
  category?: { id: number; name_ar: string } | null;
  skill?: { id: number; name_ar: string } | null;
}
interface Category {
  id: number;
  name_ar: string;
}
interface SkillOption {
  id: number;
  name_ar: string;
  name_en?: string;
  /** The domain this skill belongs to — drives the المجال → المهارة cascade. */
  category_id: number | null;
}
interface FormState {
  title: string;
  icon: string;
  type: string;
  category_id: string;
  skill_id: string;
}

/** shadcn <SelectItem> cannot hold value="", so "no skill" needs a sentinel. */
const NO_SKILL = 'none';

interface RelatedValueSkillsPanelProps {
  categoryId: string;
  categories: Category[];
  activeCategoryName: string;
}

/**
 * The related values (القيم المرتبطة) of ONE skill domain — the third tab of
 * /admin/career-paths/:categoryId. Kept as its own component so the career-paths
 * path/role logic next to it stays untouched.
 */
export function RelatedValueSkillsPanel({ categoryId, categories, activeCategoryName }: RelatedValueSkillsPanelProps) {
  const [items, setItems] = useState<RelatedValueSkill[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [skills, setSkills] = useState<SkillOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('admin_related_values_view') as 'table' | 'grid') ?? 'table');
  const [exporting, setExporting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<RelatedValueSkill | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({ title: '', icon: '', type: '', category_id: '', skill_id: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Options for the optional skill picker. Reuses the existing admin skills list.
  useEffect(() => {
    (async () => {
      try {
        const res = await adminApi.skills.list({ per_page: 100 });
        const payload = res.data as unknown as SkillOption[] | { data: SkillOption[] };
        setSkills(Array.isArray(payload) ? payload : payload?.data ?? []);
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل المهارات');
      }
    })();
  }, []);

  /** The filters that define the current result set — shared by the list and the export. */
  const listQuery = useCallback(() => ({
    category_id: categoryId,
    ...(search ? { search } : {}),
  }), [categoryId, search]);

  const load = useCallback(async () => {
    if (!categoryId) return;
    setLoading(true);
    try {
      const res = await adminApi.relatedValueSkills.list({ ...listQuery(), page, per_page: perPage });
      const payload = res.data as unknown as { data: RelatedValueSkill[]; meta?: PaginatedMeta };

      // Laravel echoes back an out-of-range page rather than clamping it, so deleting
      // the last row of the last page would otherwise strand the admin on an empty page.
      const lastPage = payload.meta?.last_page ?? 1;
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }

      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل القيم المرتبطة');
    } finally { setLoading(false); }
  }, [categoryId, listQuery, page, perPage]);

  // Debounced on search only — typing would otherwise fire a count query per keystroke.
  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const changeSearch = (v: string) => { setPage(1); setSearch(v); };
  const changePerPage = (n: number) => { setPage(1); setPerPage(n); };

  const handleViewChange = (v: 'table' | 'grid') => {
    setView(v);
    localStorage.setItem('admin_related_values_view', v);
  };

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  /** The skill picker only offers skills of the domain chosen above it. */
  const visibleSkills = form.category_id
    ? skills.filter((s) => String(s.category_id) === form.category_id)
    : [];

  const openCreate = () => {
    setForm({ title: '', icon: '', type: '', category_id: categoryId, skill_id: '' });
    setFieldErrors({});
    setCreating(true);
  };

  const openEdit = (item: RelatedValueSkill) => {
    setForm({
      title: item.title,
      icon: item.icon ?? '',
      type: item.type,
      category_id: String(item.category_id),
      skill_id: item.skill_id ? String(item.skill_id) : '',
    });
    setFieldErrors({});
    setEditing(item);
  };

  const buildPayload = () => ({
    title: form.title,
    icon: form.icon || null,
    type: form.type,
    category_id: form.category_id ? Number(form.category_id) : null,
    // null, not '' or 0 — the FK is nullable and the API validates `nullable|exists`.
    skill_id: form.skill_id ? Number(form.skill_id) : null,
  });

  const submitCreate = async () => {
    setSaving(true);
    try {
      await adminApi.relatedValueSkills.create(buildPayload());
      toast.success('تمت الإضافة');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل الإضافة');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.relatedValueSkills.update(editing.id, buildPayload());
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
    try {
      await adminApi.relatedValueSkills.remove(deleteId);
      toast.success('تم الحذف');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    } finally { setDeleting(false); }
  };

  const ActionMenu = ({ item }: { item: RelatedValueSkill }) => (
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

  // Called as FormBody(), not <FormBody />: rendering it as a component would remount
  // the inputs on every keystroke and drop focus mid-typing.
  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
      <div className="space-y-2">
        <Label>العنوان</Label>
        <Input
          className={cn(fieldErrors.title && 'border-destructive')}
          value={form.title}
          onChange={(e) => { clearFieldError('title'); setForm({ ...form, title: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.title} />
      </div>
      <div className="space-y-2">
        <Label>الأيقونة</Label>
        <IconPicker value={form.icon} onChange={(v) => { clearFieldError('icon'); setForm({ ...form, icon: v }); }} />
        <FieldError msg={fieldErrors.icon} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>النوع</Label>
          <Input
            className={cn(fieldErrors.type && 'border-destructive')}
            value={form.type}
            onChange={(e) => { clearFieldError('type'); setForm({ ...form, type: e.target.value }); }}
          />
          <FieldError msg={fieldErrors.type} />
        </div>
        <div className="space-y-2">
          <Label>المجال</Label>
          <Select
            value={form.category_id}
            onValueChange={(v) => {
              clearFieldError('category_id');
              // Changing the domain invalidates a skill from the previous one.
              const stillValid = skills.some((s) => String(s.id) === form.skill_id && String(s.category_id) === v);
              setForm({ ...form, category_id: v, skill_id: stillValid ? form.skill_id : '' });
            }}
          >
            <SelectTrigger><SelectValue placeholder="اختر المجال" /></SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.category_id} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>المهارة (اختياري)</Label>
        <Select
          value={form.skill_id || NO_SKILL}
          onValueChange={(v) => { clearFieldError('skill_id'); setForm({ ...form, skill_id: v === NO_SKILL ? '' : v }); }}
        >
          <SelectTrigger disabled={!form.category_id}>
            <SelectValue placeholder={form.category_id ? 'بدون' : 'اختر المجال أولاً'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_SKILL}>بدون</SelectItem>
            {visibleSkills.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError msg={fieldErrors.skill_id} />
      </div>
    </div>
  );

  /**
   * Exports the WHOLE filtered set, not the page on screen — the filename claims the
   * entire domain list, so exporting `items` would hand the admin a truncated file
   * under an authoritative name. The API clamps per_page at 100.
   */
  const fetchAllForExport = async (): Promise<RelatedValueSkill[]> => {
    const EXPORT_PER_PAGE = 100;
    const all: RelatedValueSkill[] = [];

    for (let p = 1; ; p++) {
      const res = await adminApi.relatedValueSkills.list({ ...listQuery(), page: p, per_page: EXPORT_PER_PAGE });
      const payload = res.data as unknown as { data: RelatedValueSkill[]; meta?: PaginatedMeta };
      const batch = payload.data ?? [];
      all.push(...batch);

      const lastPage = payload.meta?.last_page ?? 1;
      if (p >= lastPage || batch.length === 0) break;
    }

    return all;
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllForExport();
      const domainName = rows.find((r) => r.category?.name_ar)?.category?.name_ar ?? activeCategoryName;

      exportToExcel(
        rows.map((item) => ({
          title: item.title,
          type: item.type,
          skill: item.skill?.name_ar ?? '',
          category: item.category?.name_ar ?? domainName,
          icon: item.icon ?? '',
        })),
        [
          { key: 'title', header: 'العنوان' },
          { key: 'type', header: 'النوع' },
          { key: 'skill', header: 'المهارة' },
          { key: 'category', header: 'المجال' },
          { key: 'icon', header: 'الأيقونة' },
        ],
        domainName ? `القيم المرتبطة - ${domainName}` : 'القيم المرتبطة',
      );
    } catch (err) {
      console.error(err);
      toast.error('فشل تصدير البيانات');
    } finally { setExporting(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Input
          placeholder="بحث..."
          value={search}
          onChange={(e) => changeSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onChange={handleViewChange} />
          {/* Gated on the reported total, not the current page: the export re-fetches
              from page 1, so an empty page (or an out-of-range one) must not block it. */}
          <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting || (meta?.total ?? 0) === 0}>
            <FileDown className="h-4 w-4 ml-2" /> {exporting ? 'جارٍ التصدير...' : 'تصدير Excel'}
          </Button>
          <Button onClick={openCreate} disabled={!categoryId}>
            <Plus className="h-4 w-4 ml-2" /> إضافة قيمة
          </Button>
        </div>
      </div>

      {activeCategoryName && (
        <p className="text-sm text-muted-foreground">
          القيم المرتبطة — {activeCategoryName}
        </p>
      )}

      {view === 'table' ? (
        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الأيقونة</TableHead>
                <TableHead className="text-right">العنوان</TableHead>
                <TableHead className="text-right">النوع</TableHead>
                <TableHead className="text-right">المهارة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={5} rows={4} />
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    لا توجد بيانات
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.icon ? ICON_MAP[item.icon] : null;
                  return (
                    <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="text-right">
                        {Icon
                          ? <span className="flex items-center gap-1 justify-start"><Icon className="h-4 w-4 flex-shrink-0" /><span className="text-xs text-muted-foreground font-mono" dir="ltr">{item.icon}</span></span>
                          : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right font-medium">{item.title}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant="outline" className="text-xs">{item.type}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">{item.skill?.name_ar ?? '—'}</TableCell>
                      <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </AdminTableShell>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border bg-card animate-pulse h-28" />
            ))
          ) : items.length === 0 ? (
            <p className="col-span-full text-center text-muted-foreground py-8">لا توجد بيانات</p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon ? ICON_MAP[item.icon] : null;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border bg-card p-4 flex flex-col gap-2 admin-row-in"
                  style={{ animationDelay: `${idx * 25}ms` }}
                >
                  {/* RTL flex-start = right: the icon leads, the title trails to its left */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <div className={cn('p-2 rounded-lg flex-shrink-0', Icon ? 'bg-primary/10' : 'bg-muted')}>
                        {Icon
                          ? <Icon className="h-4 w-4 text-primary" />
                          : <span className="block h-4 w-4 text-xs text-muted-foreground text-center leading-4">—</span>}
                      </div>
                      <span className="font-semibold text-sm truncate text-right">{item.title}</span>
                    </div>
                    <ActionMenu item={item} />
                  </div>
                  <div className="flex items-center justify-between mt-auto pt-2 border-t gap-2">
                    <span className="text-xs text-muted-foreground truncate max-w-[8rem]">
                      {item.skill?.name_ar ?? '—'}
                    </span>
                    <Badge variant="outline" className="text-xs">{item.type}</Badge>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Outside the view branch — the table and card views share one pagination bar. */}
      <AdminPagination
        meta={meta}
        page={page}
        onPage={setPage}
        perPage={perPage}
        onPerPage={changePerPage}
      />

      <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>إضافة قيمة مرتبطة</DialogTitle></DialogHeader>
          {FormBody()}
          <Button onClick={submitCreate} disabled={saving} className="w-full mt-2">
            {saving ? 'جارٍ الحفظ...' : 'حفظ'}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>تعديل قيمة مرتبطة</DialogTitle></DialogHeader>
          {FormBody()}
          <Button onClick={submitUpdate} disabled={saving} className="w-full mt-2">
            {saving ? 'جارٍ الحفظ...' : 'حفظ'}
          </Button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف العنصر؟</AlertDialogTitle>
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
  );
}
