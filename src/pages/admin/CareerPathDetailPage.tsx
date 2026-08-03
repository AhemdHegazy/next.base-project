import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Plus, MoreVertical, Pencil, Trash2, FileDown, ArrowRight, ChevronRight } from 'lucide-react';
import { ICON_MAP, IconPicker } from '@/components/admin/IconPicker';
import { AdminLayout } from '@/components/admin/AdminLayout';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { RelatedValueSkillsPanel } from '@/components/admin/RelatedValueSkillsPanel';

type CareerPathType = 'path' | 'role';
/** The tab strip carries a third, non-career-path panel; `type` stays a valid CareerPathType. */
type DetailTab = CareerPathType | 'related';

interface CareerPath {
  id: number;
  category_id: number;
  name: string;
  icon?: string;
  type: CareerPathType;
  order: number;
  /** Eager-loaded by the API (CareerPathResource whenLoaded). */
  category?: { id: number; name_ar: string } | null;
}
interface Category {
  id: number;
  name_ar: string;
}
interface FormState {
  name: string;
  icon: string;
  type: CareerPathType;
  category_id: string;
}

const TYPE_LABELS: Record<CareerPathType, string> = { path: 'مسار', role: 'دور' };

/**
 * The paths & roles of ONE skill domain. The domain comes from the route — the
 * list page at /admin/career-paths picks it.
 */
export default function CareerPathDetailPage() {
  const { categoryId: categoryIdParam } = useParams<{ categoryId: string }>();
  const categoryId = categoryIdParam ?? '';

  const [items, setItems] = useState<CareerPath[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<CareerPathType>('path');
  const [tab, setTab] = useState<DetailTab>('path');
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('admin_career_paths_view') as 'table' | 'grid') ?? 'table');
  const [exporting, setExporting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CareerPath | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({ name: '', icon: '', type: 'path', category_id: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Only needed to name the domain in the header/breadcrumb — the id is the route's.
  useEffect(() => {
    (async () => {
      try {
        const res = await adminApi.careerPaths.categories();
        const payload = res.data as unknown as Category[] | { data: Category[] };
        setCategories(Array.isArray(payload) ? payload : payload?.data ?? []);
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل المجالات');
      }
    })();
  }, []);

  /** The filters that define the current result set — shared by the list and the export. */
  const listQuery = useCallback(() => ({
    category_id: categoryId,
    type,
    ...(search ? { search } : {}),
  }), [categoryId, type, search]);

  const load = useCallback(async () => {
    if (!categoryId) return;
    setLoading(true);
    try {
      const res = await adminApi.careerPaths.list({ ...listQuery(), page, per_page: perPage });
      // Read the paginated shape directly rather than tolerating a bare array: if the
      // envelope ever regresses, the list should break loudly instead of quietly
      // rendering page 1 with the pagination bar missing.
      const payload = res.data as unknown as { data: CareerPath[]; meta?: PaginatedMeta };

      // Laravel echoes back an out-of-range page rather than clamping it, so deleting
      // the last row of the last page would otherwise leave the admin stranded on an
      // empty "صفحة 3 من 2". Step back instead; the change re-fires this effect.
      const lastPage = payload.meta?.last_page ?? 1;
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }

      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المسارات والأدوار');
    } finally { setLoading(false); }
  }, [categoryId, listQuery, page, perPage]);

  // Debounced on search only — typing would otherwise fire a count query per keystroke.
  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  // Any filter change invalidates the current page number: switching from 120 paths on
  // page 4 to 8 roles would otherwise request page 4 and render an empty list.
  const changeType = (v: CareerPathType) => { setPage(1); setType(v); };
  const changeSearch = (v: string) => { setPage(1); setSearch(v); };
  const changePerPage = (n: number) => { setPage(1); setPerPage(n); };

  const handleViewChange = (v: 'table' | 'grid') => {
    setView(v);
    localStorage.setItem('admin_career_paths_view', v);
  };

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const openCreate = () => {
    setForm({ name: '', icon: '', type, category_id: categoryId });
    setFieldErrors({});
    setCreating(true);
  };

  const openEdit = (item: CareerPath) => {
    setForm({
      name: item.name,
      icon: item.icon ?? '',
      type: item.type,
      category_id: String(item.category_id),
    });
    setFieldErrors({});
    setEditing(item);
  };

  const buildPayload = () => ({
    name: form.name,
    icon: form.icon || null,
    type: form.type,
    category_id: form.category_id ? Number(form.category_id) : null,
  });

  const submitCreate = async () => {
    setSaving(true);
    try {
      await adminApi.careerPaths.create(buildPayload());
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
      await adminApi.careerPaths.update(editing.id, buildPayload());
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
      await adminApi.careerPaths.remove(deleteId);
      toast.success('تم الحذف');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    } finally { setDeleting(false); }
  };

  const ActionMenu = ({ item }: { item: CareerPath }) => (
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
        <Label>الاسم</Label>
        <Input
          className={cn(fieldErrors.name && 'border-destructive')}
          value={form.name}
          onChange={(e) => { clearFieldError('name'); setForm({ ...form, name: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.name} />
      </div>
      <div className="space-y-2">
        <Label>الأيقونة</Label>
        <IconPicker value={form.icon} onChange={(v) => { clearFieldError('icon'); setForm({ ...form, icon: v }); }} />
        <FieldError msg={fieldErrors.icon} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>النوع</Label>
          <Select
            value={form.type}
            onValueChange={(v) => { clearFieldError('type'); setForm({ ...form, type: v as CareerPathType }); }}
          >
            <SelectTrigger><SelectValue placeholder="اختر النوع" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="path">مسار</SelectItem>
              <SelectItem value="role">دور</SelectItem>
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.type} />
        </div>
        <div className="space-y-2">
          <Label>المجال</Label>
          <Select
            value={form.category_id}
            onValueChange={(v) => { clearFieldError('category_id'); setForm({ ...form, category_id: v }); }}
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
    </div>
  );

  const activeCategoryName = categories.find((c) => String(c.id) === categoryId)?.name_ar ?? '';
  const typeHeading = type === 'path' ? 'المسارات المهنية المستقبلية' : 'الأدوار المتوقعة';

  /**
   * Exports the WHOLE filtered set, not the page on screen.
   *
   * The filename claims the entire domain+type list, so exporting `items` would
   * hand the admin a truncated file under an authoritative name. Pages are fetched
   * until the reported total is covered (the API clamps per_page at 100).
   */
  const fetchAllForExport = async (): Promise<CareerPath[]> => {
    const EXPORT_PER_PAGE = 100;
    const all: CareerPath[] = [];

    for (let p = 1; ; p++) {
      const res = await adminApi.careerPaths.list({ ...listQuery(), page: p, per_page: EXPORT_PER_PAGE });
      const payload = res.data as unknown as { data: CareerPath[]; meta?: PaginatedMeta };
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

      // Prefer the domain the API eager-loads onto the rows. `categories` is fetched
      // separately and only for the header, so if that call is slow or fails the list
      // still renders — and the export would otherwise write a blank المجال column
      // and drop the domain from the filename, with nothing looking wrong.
      const domainName = rows.find((r) => r.category?.name_ar)?.category?.name_ar ?? activeCategoryName;

      exportToExcel(
        rows.map((item) => ({
          name: item.name,
          icon: item.icon ?? '',
          type: TYPE_LABELS[item.type],
          category: item.category?.name_ar ?? domainName,
        })),
        [
          { key: 'name', header: 'الاسم' },
          { key: 'type', header: 'النوع' },
          { key: 'category', header: 'المجال' },
          { key: 'icon', header: 'الأيقونة' },
        ],
        domainName ? `${typeHeading} - ${domainName}` : typeHeading,
      );
    } catch (err) {
      console.error(err);
      toast.error('فشل تصدير البيانات');
    } finally { setExporting(false); }
  };

  return (
    <AdminLayout title="المسارات والأدوار">
      <div className="space-y-4">
        <nav className="flex items-center gap-1 text-sm text-muted-foreground flex-row-reverse">
          <Link to="/admin/career-paths" className="hover:text-foreground">المسارات والأدوار</Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-foreground font-medium">{activeCategoryName || '...'}</span>
        </nav>

        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/admin/career-paths"><ArrowRight className="h-4 w-4 ml-1" /> رجوع</Link>
            </Button>
            <Tabs
              value={tab}
              onValueChange={(v) => {
                const t = v as DetailTab;
                setTab(t);
                // Keep `type` in sync only for the career-path tabs — 'related' is not a
                // CareerPathType and must never reach the career-paths query.
                if (t === 'path' || t === 'role') changeType(t);
              }}
            >
              <TabsList>
                <TabsTrigger value="path">المسارات</TabsTrigger>
                <TabsTrigger value="role">الأدوار</TabsTrigger>
                <TabsTrigger value="related">القيم المرتبطة</TabsTrigger>
              </TabsList>
            </Tabs>
            {tab !== 'related' && (
              <Input
                placeholder="بحث..."
                value={search}
                onChange={(e) => changeSearch(e.target.value)}
                className="max-w-xs"
              />
            )}
          </div>
          {tab !== 'related' && (
            <div className="flex items-center gap-2">
              <ViewToggle view={view} onChange={handleViewChange} />
              {/* Gated on the reported total, not the current page: the export re-fetches
                  from page 1, so an empty page (or an out-of-range one) must not block it. */}
              <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting || (meta?.total ?? 0) === 0}>
                <FileDown className="h-4 w-4 ml-2" /> {exporting ? 'جارٍ التصدير...' : 'تصدير Excel'}
              </Button>
              <Button onClick={openCreate} disabled={!categoryId}>
                <Plus className="h-4 w-4 ml-2" /> إضافة {TYPE_LABELS[type]}
              </Button>
            </div>
          )}
        </div>

        {tab === 'related' ? (
          <RelatedValueSkillsPanel
            categoryId={categoryId}
            categories={categories}
            activeCategoryName={activeCategoryName}
          />
        ) : (
          <>
        {activeCategoryName && (
          <p className="text-sm text-muted-foreground">
            {typeHeading} — {activeCategoryName}
          </p>
        )}

        {view === 'table' ? (
          <AdminTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الأيقونة</TableHead>
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={3} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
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
                        <TableCell className="text-right font-medium">{item.name}</TableCell>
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
                    {/* RTL flex-start = right: the icon leads, the name trails to its left */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div className={cn('p-2 rounded-lg flex-shrink-0', Icon ? 'bg-primary/10' : 'bg-muted')}>
                          {Icon
                            ? <Icon className="h-4 w-4 text-primary" />
                            : <span className="block h-4 w-4 text-xs text-muted-foreground text-center leading-4">—</span>}
                        </div>
                        <span className="font-semibold text-sm truncate text-right">{item.name}</span>
                      </div>
                      <ActionMenu item={item} />
                    </div>
                    <div className="flex items-center justify-between mt-auto pt-2 border-t">
                      <span className="font-mono text-xs text-muted-foreground truncate max-w-[8rem]" dir="ltr">
                        {item.icon || '—'}
                      </span>
                      <Badge variant="outline" className="text-xs">{TYPE_LABELS[item.type]}</Badge>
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
            <DialogHeader><DialogTitle>إضافة {TYPE_LABELS[form.type]}</DialogTitle></DialogHeader>
            {FormBody()}
            <Button onClick={submitCreate} disabled={saving} className="w-full mt-2">
              {saving ? 'جارٍ الحفظ...' : 'حفظ'}
            </Button>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>تعديل {TYPE_LABELS[form.type]}</DialogTitle></DialogHeader>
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
          </>
        )}
      </div>
    </AdminLayout>
  );
}
