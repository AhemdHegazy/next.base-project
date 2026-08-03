import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, MoreVertical, Pencil, Trash2, Download, Globe, Eye } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { ColumnToggle } from '@/components/admin/TableControls';
import { useColumnVisibility, type ColumnConfig } from '@/hooks/useAdminTable';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { exportToExcel } from '@/utils/exportExcel';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';

interface Area { id: number; name_ar: string; name_en: string }
interface District {
  id: number;
  area_id: number;
  name_ar: string;
  name_en: string;
  slug?: string;
  area?: Area;
  created_at?: string;
}

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};
interface FormState { area_id: number | null; name_ar: string; name_en: string; slug: string }

const emptyForm: FormState = { area_id: null, name_ar: '', name_en: '', slug: '' };

type DistrictsCol = 'name_ar' | 'name_en' | 'slug' | 'area' | 'created_at' | 'actions';
const DISTRICTS_COLS: ColumnConfig<DistrictsCol>[] = [
  { key: 'name_ar',    label: 'الاسم (عربي)',    fixed: true,  defaultVisible: true },
  { key: 'name_en',    label: 'الاسم (إنجليزي)', fixed: false, defaultVisible: true },
  { key: 'slug',       label: 'Slug',            fixed: false, defaultVisible: true },
  { key: 'area',       label: 'المنطقة',         fixed: false, defaultVisible: true },
  { key: 'created_at', label: 'تاريخ الإنشاء',   fixed: false, defaultVisible: false },
  { key: 'actions',    label: 'الإجراءات',       fixed: true,  defaultVisible: true },
];

export default function AdminDistrictsPage() {
  const [searchParams] = useSearchParams();
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  // Dropped from the config so the English column also leaves the column-toggle menu.
  const columns = useMemo(
    () => (enFields ? DISTRICTS_COLS : DISTRICTS_COLS.filter(c => !c.key.endsWith('_en'))),
    [enFields],
  );
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(columns, 'admin-districts-cols');
  const [items, setItems] = useState<District[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterAreaId, setFilterAreaId] = useState<number | null>(() => {
    const v = searchParams.get('area_id');
    return v ? Number(v) : null;
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [view, setView] = useState<'table' | 'grid'>('table');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<District | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [viewItem, setViewItem] = useState<District | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const loadAreas = useCallback(async () => {
    try {
      const res = await adminApi.areas.list({ per_page: 100 });
      const payload = res.data as unknown as { data: Area[] };
      setAreas(payload.data ?? []);
    } catch { /* ignore */ }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, search };
      if (filterAreaId) params.area_id = filterAreaId;
      params.per_page = perPage;
      const res = await adminApi.districts.list(params);
      const payload = res.data as unknown as { data: District[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الأحياء');
    } finally { setLoading(false); }
  }, [page, search, perPage, filterAreaId]);

  useEffect(() => { loadAreas(); }, [loadAreas]);
  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm({ ...emptyForm, area_id: filterAreaId });
    setFieldErrors({});
    setCreating(true);
  };
  const openEdit = (d: District) => {
    setForm({ area_id: d.area_id, name_ar: d.name_ar, name_en: d.name_en, slug: d.slug ?? '' });
    setFieldErrors({});
    setEditing(d);
  };

  const validate = () => {
    if (!form.area_id) {
      toast.error('المنطقة مطلوبة');
      return false;
    }
    if (!form.name_ar.trim()) {
      toast.error('الاسم مطلوب');
      return false;
    }
    return true;
  };

  const submitCreate = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      // Empty means "no English name", which the column stores as NULL.
      const payload = { ...form, name_en: form.name_en || null };
      await adminApi.districts.create(payload as unknown as Record<string, unknown>);
      toast.success('تمت إضافة الحي');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الحي');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing || !validate()) return;
    setSaving(true);
    try {
      const payload = { ...form, name_en: form.name_en || null };
      await adminApi.districts.update(editing.id, payload as unknown as Record<string, unknown>);
      toast.success('تم تحديث الحي');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الحي');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.districts.remove(deleteId);
      toast.success('تم حذف الحي');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الحي');
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((d) => ({ ...d, area_name: d.area?.name_ar ?? '' })) as unknown as Record<string, unknown>[],
      [
        { key: 'name_ar', header: 'الاسم (عربي)' },
        { key: 'name_en', header: 'الاسم (إنجليزي)' },
        { key: 'area_name', header: 'المنطقة' },
      ],
      'الأحياء',
    );
  };

  const ActionMenu = ({ district }: { district: District }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => setViewItem(district)}>
          <Eye className="ml-2 h-4 w-4" /> عرض التفاصيل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openEdit(district)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(district.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const DistrictForm = () => (
    <div className="space-y-4 mt-4 mb-4">
      {creating && filterAreaId ? (
        <div className="space-y-2">
          <Label>المنطقة</Label>
          <div className="flex h-10 w-full items-center rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
            {areas.find((a) => a.id === filterAreaId)?.name_ar ?? ''}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label>المنطقة</Label>
          <Select
            value={form.area_id ? String(form.area_id) : ''}
            onValueChange={(v) => { clearFieldError('area_id'); setForm({ ...form, area_id: Number(v) }); }}
          >
            <SelectTrigger><SelectValue placeholder="اختر المنطقة" /></SelectTrigger>
            <SelectContent>
              {areas.map((a) => (
                <SelectItem key={a.id} value={String(a.id)}>{a.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.area_id} />
        </div>
      )}
      <div className={pairGrid}>
        <div className="space-y-2">
          <Label>{arLabel('الاسم')}</Label>
          <Input value={form.name_ar} onChange={(e) => { clearFieldError('name_ar'); setForm({ ...form, name_ar: e.target.value }); }} className={cn(fieldErrors.name_ar && 'border-destructive')} />
          <FieldError msg={fieldErrors.name_ar} />
        </div>
        {enFields && (
          <div className="space-y-2">
            <Label>الاسم (إنجليزي)</Label>
            <Input value={form.name_en} onChange={(e) => { clearFieldError('name_en'); setForm({ ...form, name_en: e.target.value }); }} className={cn(fieldErrors.name_en && 'border-destructive')} />
            <FieldError msg={fieldErrors.name_en} />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label>الـ Slug <span className="text-xs text-muted-foreground pt-2">(يُولَّد تلقائياً إن تُرك فارغاً)</span></Label>
        <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="riyadh-district" dir="ltr" />
      </div>
    </div>
  );

  return (
    <AdminLayout title="الأحياء">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في الأحياء..."
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              className="w-full sm:w-72"
            />
            <Select
              value={filterAreaId ? String(filterAreaId) : 'all'}
              onValueChange={(v) => { setPage(1); setFilterAreaId(v === 'all' ? null : Number(v)); }}
            >
              <SelectTrigger className="flex-1 sm:flex-none sm:w-36">
                <SelectValue placeholder="كل المناطق" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل المناطق</SelectItem>
                {areas.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>{a.name_ar}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="ml-2 h-4 w-4" /> تصدير Excel
            </Button>
            {view === 'table' && <ColumnToggle columns={columns} visibleColumns={visibleColumns} onToggle={toggleColumn} />}
            <ViewToggle view={view} onChange={setView} />
            <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة</Button>
          </div>
        </div>

        {view === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <Card key={i}><CardContent className="pt-6"><Skeleton className="h-20 w-full" /></CardContent></Card>
              ))
            ) : items.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">لا توجد محافظات</p>
            ) : (
              items.map((d) => (
                <Card key={d.id}>
                  <CardHeader className="flex flex-row-reverse items-center justify-between pb-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <Globe className="h-5 w-5 text-primary" />
                    </div>
                    <ActionMenu district={d} />
                  </CardHeader>
                  <CardContent className="text-right">
                    <p className="font-semibold">{d.name_ar}</p>
                    {enFields && <p className="text-sm text-muted-foreground">{d.name_en}</p>}
                    {d.area && (
                      <div className="flex gap-2 mt-3 justify-end">
                        <Badge variant="secondary">{d.area.name_ar}</Badge>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        ) : (
          <AdminTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">{arLabel('الاسم')}</TableHead>
                  <TableHead className={cn('text-right', !(enFields && isVisible('name_en')) && 'hidden')}>الاسم (إنجليزي)</TableHead>
                  <TableHead className={cn('text-right', !isVisible('slug') && 'hidden')}>Slug</TableHead>
                  <TableHead className={cn('text-right', !isVisible('area') && 'hidden')}>المنطقة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('created_at') && 'hidden')}>تاريخ الإنشاء</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={5} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      لا توجد محافظات
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((d, idx) => (
                    <TableRow key={d.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="text-right">{d.name_ar}</TableCell>
                      <TableCell className={cn('text-right', !(enFields && isVisible('name_en')) && 'hidden')}>{d.name_en}</TableCell>
                      <TableCell className={cn('text-right', !isVisible('slug') && 'hidden')}>
                        <span className="text-xs font-mono text-muted-foreground" dir="ltr">{d.slug ?? '—'}</span>
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('area') && 'hidden')}>{d.area?.name_ar ?? '—'}</TableCell>
                      <TableCell className={cn('text-right text-xs text-muted-foreground', !isVisible('created_at') && 'hidden')} dir="ltr">{fmtDate(d.created_at)}</TableCell>
                      <TableCell className="text-right"><ActionMenu district={d} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </AdminTableShell>
        )}

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>إضافة حي</DialogTitle></DialogHeader>
            {DistrictForm()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>تعديل حي</DialogTitle></DialogHeader>
            {DistrictForm()}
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
              <AlertDialogTitle>حذف الحي؟</AlertDialogTitle>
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

        <Dialog open={!!viewItem} onOpenChange={(o) => !o && setViewItem(null)}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>{viewItem?.name_ar}</DialogTitle></DialogHeader>
            <div className="mt-3 divide-y text-sm">
              {([
                [arLabel('الاسم'), viewItem?.name_ar],
                ...(enFields ? [['الاسم (إنجليزي)', viewItem?.name_en]] : []),
                ['Slug', viewItem?.slug],
                ['المنطقة', viewItem?.area?.name_ar ?? '—'],
              ] as [string, string | number | undefined][]).map(([label, value]) => (
                <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                  <span className="text-muted-foreground">{label}</span>
                  <span className={`font-medium${label === 'Slug' ? ' font-mono text-xs' : ''}`} dir={label === 'Slug' ? 'ltr' : undefined}>{value ?? '—'}</span>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
