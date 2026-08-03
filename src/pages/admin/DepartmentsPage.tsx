import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus, MoreVertical, Pencil, Trash2, Download, Building2,
  BookOpen, Briefcase, GraduationCap, Power, PowerOff, Eye,
} from 'lucide-react';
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
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface Area { id: number; name_ar: string; name_en: string }
interface Department {
  id: number;
  name_ar: string;
  name_en: string;
  area?: Area;
  is_active?: boolean;
  schools_count?: number;
  managers_count?: number;
  teachers_count?: number;
  students_count?: number;
  created_at?: string;
}

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};
interface DrillSchool { id: number; name_ar: string; name_en: string; teachers_count?: number; students_count?: number }
interface DrillUser   { id: number; name: string; email: string }
interface FormState { name_ar: string; name_en: string; area_id: number | null }

type DrillType = 'schools' | 'managers' | 'teachers';

const emptyForm: FormState = { name_ar: '', name_en: '', area_id: null };

type DepartmentsCol = 'name_ar' | 'name_en' | 'area' | 'schools' | 'managers' | 'teachers' | 'students' | 'status' | 'created_at' | 'actions';
const DEPARTMENTS_COLS: ColumnConfig<DepartmentsCol>[] = [
  { key: 'name_ar',    label: 'الاسم (عربي)',  fixed: true,  defaultVisible: true },
  { key: 'name_en',    label: 'الاسم (إنجليزي)', fixed: false, defaultVisible: true },
  { key: 'area',       label: 'المنطقة',       fixed: false, defaultVisible: true },
  { key: 'schools',    label: 'مدارس',         fixed: false, defaultVisible: true },
  { key: 'managers',   label: 'منسقون',        fixed: false, defaultVisible: false },
  { key: 'teachers',   label: 'ميسرون',        fixed: false, defaultVisible: false },
  { key: 'students',   label: 'طلاب',          fixed: false, defaultVisible: false },
  { key: 'status',     label: 'الحالة',        fixed: false, defaultVisible: true },
  { key: 'created_at', label: 'تاريخ الإنشاء', fixed: false, defaultVisible: false },
  { key: 'actions',    label: 'الإجراءات',     fixed: true,  defaultVisible: true },
];
const drillLabels: Record<DrillType, string> = { schools: 'مدارس', managers: 'منسقون', teachers: 'ميسرون' };

export default function AdminDepartmentsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  // Dropped from the config so the English column also leaves the column-toggle menu.
  const columns = useMemo(
    () => (enFields ? DEPARTMENTS_COLS : DEPARTMENTS_COLS.filter(c => !c.key.endsWith('_en'))),
    [enFields],
  );
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(columns, 'admin-departments-cols');
  const [items, setItems] = useState<Department[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterAreaId, setFilterAreaId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [view, setView] = useState<'table' | 'grid'>('table');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const [viewItem, setViewItem] = useState<Department | null>(null);
  const [drilldown, setDrilldown] = useState<{ dept: Department; type: DrillType } | null>(null);
  const [drillItems, setDrillItems] = useState<(DrillSchool | DrillUser)[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);

  const loadAreas = useCallback(async () => {
    try {
      const res = await adminApi.areas.list({ per_page: 100 });
      const payload = res.data as unknown as { data: Area[] };
      setAreas(payload.data ?? []);
    } catch (err) { console.error(err); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, search };
      if (filterAreaId) params.area_id = filterAreaId;
      params.per_page = perPage;
      const res = await adminApi.departments.list(params);
      const payload = res.data as unknown as { data: Department[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الإدارات التعليمية');
    } finally { setLoading(false); }
  }, [page, search, perPage, filterAreaId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadAreas(); }, [loadAreas]);

  useEffect(() => {
    if (!drilldown) { setDrillItems([]); return; }
    setDrillLoading(true);
    const { dept, type } = drilldown;
    const fetcher =
      type === 'schools'
        ? adminApi.schools.list({ department_id: dept.id, per_page: 200 })
        : adminApi.users.list({
            department_id: dept.id,
            role: type === 'managers' ? 'manager' : 'teacher',
            per_page: 200,
          });
    fetcher
      .then((res) => {
        const payload = res.data as unknown as { data: (DrillSchool | DrillUser)[] };
        setDrillItems(payload.data ?? []);
      })
      .catch(console.error)
      .finally(() => setDrillLoading(false));
  }, [drilldown]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (dept: Department) => {
    setForm({ name_ar: dept.name_ar, name_en: dept.name_en, area_id: dept.area?.id ?? null });
    setFieldErrors({});
    setEditing(dept);
  };

  const buildPayload = () => {
    if (!form.name_ar.trim() || !form.area_id) {
      toast.error('جميع الحقول مطلوبة');
      return null;
    }
    // Empty means "no English name", which the column stores as NULL.
    return { name_ar: form.name_ar, name_en: form.name_en || null, area_id: form.area_id };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.departments.create(payload);
      toast.success('تمت إضافة الإدارة التعليمية');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الإدارة التعليمية');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.departments.update(editing.id, payload);
      toast.success('تم تحديث الإدارة التعليمية');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الإدارة التعليمية');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.departments.remove(deleteId);
      toast.success('تم حذف الإدارة التعليمية');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الإدارة التعليمية');
    } finally { setDeleting(false); }
  };

  const toggleActive = async (dept: Department) => {
    const isActive = dept.is_active !== false;
    try {
      if (isActive) {
        await adminApi.departments.deactivate(dept.id);
      } else {
        await adminApi.departments.activate(dept.id);
      }
      toast.success(isActive ? 'تم تعطيل الإدارة التعليمية' : 'تم تفعيل الإدارة التعليمية');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشلت العملية');
    }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((d) => ({ ...d, area_name: d.area?.name_ar ?? '' })) as unknown as Record<string, unknown>[],
      [
        { key: 'name_ar', header: 'الاسم (عربي)' },
        { key: 'name_en', header: 'الاسم (إنجليزي)' },
        { key: 'area_name', header: 'المنطقة' },
        { key: 'schools_count', header: 'مدارس' },
        { key: 'managers_count', header: 'منسقون' },
        { key: 'teachers_count', header: 'ميسرون' },
        { key: 'students_count', header: 'طلاب' },
      ],
      'الإدارات التعليمية',
    );
  };

  const ActionMenu = ({ dept }: { dept: Department }) => {
    const isActive = dept.is_active !== false;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
          <DropdownMenuItem onClick={() => setViewItem(dept)}>
            <Eye className="ml-2 h-4 w-4" /> عرض التفاصيل
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setDrilldown({ dept, type: 'schools' })}>
            <BookOpen className="ml-2 h-4 w-4" /> عرض المدارس
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDrilldown({ dept, type: 'managers' })}>
            <Briefcase className="ml-2 h-4 w-4" /> عرض المنسقين
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDrilldown({ dept, type: 'teachers' })}>
            <GraduationCap className="ml-2 h-4 w-4" /> عرض الميسرين
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => toggleActive(dept)}>
            {isActive
              ? <PowerOff className="ml-2 h-4 w-4 text-amber-500" />
              : <Power className="ml-2 h-4 w-4 text-emerald-500" />}
            {isActive ? 'تعطيل' : 'تفعيل'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openEdit(dept)}>
            <Pencil className="ml-2 h-4 w-4" /> تعديل
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(dept.id)}>
            <Trash2 className="ml-2 h-4 w-4" /> حذف
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4">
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
    </div>
  );

  return (
    <AdminLayout title="الإدارات التعليمية">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في الإدارات التعليمية..."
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
              <p className="col-span-full text-center text-muted-foreground py-8">لا توجد إدارات</p>
            ) : (
              items.map((d) => (
                <Card key={d.id} className={d.is_active === false ? 'opacity-60' : ''}>
                  <CardHeader className="flex flex-row-reverse items-center justify-between pb-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <ActionMenu dept={d} />
                  </CardHeader>
                  <CardContent className="text-right">
                    <p className="font-semibold">{d.name_ar}</p>
                    {enFields && <p className="text-sm text-muted-foreground">{d.name_en}</p>}
                    <div className="flex gap-2 mt-3 justify-end flex-wrap">
                      {d.area && <Badge variant="outline">{d.area.name_ar}</Badge>}
                      <Badge variant={Number(d.schools_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.schools_count ?? 0}</span>&nbsp;مدارس</Badge>
                      <Badge variant={Number(d.managers_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.managers_count ?? 0}</span>&nbsp;منسقون</Badge>
                      <Badge variant={Number(d.teachers_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.teachers_count ?? 0}</span>&nbsp;ميسرون</Badge>
                      <Badge variant={Number(d.students_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.students_count ?? 0}</span>&nbsp;طلاب</Badge>
                      <Badge variant={d.is_active !== false ? 'default' : 'secondary'}>
                        {d.is_active !== false ? 'نشط' : 'معطل'}
                      </Badge>
                    </div>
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
                  <TableHead className={cn('text-right', !isVisible('area') && 'hidden')}>المنطقة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('schools') && 'hidden')}>مدارس</TableHead>
                  <TableHead className={cn('text-right', !isVisible('managers') && 'hidden')}>منسقون</TableHead>
                  <TableHead className={cn('text-right', !isVisible('teachers') && 'hidden')}>ميسرون</TableHead>
                  <TableHead className={cn('text-right', !isVisible('students') && 'hidden')}>طلاب</TableHead>
                  <TableHead className={cn('text-right', !isVisible('status') && 'hidden')}>الحالة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('created_at') && 'hidden')}>تاريخ الإنشاء</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={9} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                      لا توجد إدارات
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((d, idx) => (
                    <TableRow
                      key={d.id}
                      className={`admin-table-row admin-row-in${d.is_active === false ? ' opacity-60' : ''}`}
                      style={{ animationDelay: `${idx * 25}ms` }}
                    >
                      <TableCell className="text-right font-medium">{d.name_ar}</TableCell>
                      <TableCell className={cn('text-right', !(enFields && isVisible('name_en')) && 'hidden')}>{d.name_en}</TableCell>
                      <TableCell className={cn('text-right', !isVisible('area') && 'hidden')}>{d.area?.name_ar ?? '—'}</TableCell>
                      <TableCell className={cn('text-right', !isVisible('schools') && 'hidden')}><Badge variant={Number(d.schools_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.schools_count ?? 0}</span></Badge></TableCell>
                      <TableCell className={cn('text-right', !isVisible('managers') && 'hidden')}><Badge variant={Number(d.managers_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.managers_count ?? 0}</span></Badge></TableCell>
                      <TableCell className={cn('text-right', !isVisible('teachers') && 'hidden')}><Badge variant={Number(d.teachers_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.teachers_count ?? 0}</span></Badge></TableCell>
                      <TableCell className={cn('text-right', !isVisible('students') && 'hidden')}><Badge variant={Number(d.students_count) > 0 ? 'default' : 'secondary'}><span dir="ltr">{d.students_count ?? 0}</span></Badge></TableCell>
                      <TableCell className={cn(!isVisible('status') && 'hidden')}>
                        <Badge variant={d.is_active !== false ? 'default' : 'secondary'}>
                          {d.is_active !== false ? 'نشط' : 'معطل'}
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right text-xs text-muted-foreground', !isVisible('created_at') && 'hidden')} dir="ltr">{fmtDate(d.created_at)}</TableCell>
                      <TableCell className="text-right"><ActionMenu dept={d} /></TableCell>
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
            <DialogHeader><DialogTitle>إضافة إدارة</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>تعديل إدارة</DialogTitle></DialogHeader>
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
              <AlertDialogTitle>حذف الإدارة التعليمية؟</AlertDialogTitle>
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
            <Tabs defaultValue="info" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="info" className="flex-1">معلومات عامة</TabsTrigger>
                <TabsTrigger value="stats" className="flex-1">إحصائيات</TabsTrigger>
              </TabsList>
              <TabsContent value="info">
                <div className="divide-y text-sm mt-2">
                  {([
                    [arLabel('الاسم'), viewItem?.name_ar],
                    ...(enFields ? [['الاسم (إنجليزي)', viewItem?.name_en]] : []),
                    ['المنطقة', viewItem?.area?.name_ar],
                    ['الحالة', viewItem?.is_active !== false ? 'نشط' : 'معطل'],
                  ] as [string, string | number | undefined][]).map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="stats">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['عدد المدارس', viewItem?.schools_count ?? 0],
                    ['عدد المنسقين', viewItem?.managers_count ?? 0],
                    ['عدد الميسرين', viewItem?.teachers_count ?? 0],
                    ['عدد الطلاب', viewItem?.students_count ?? 0],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-bold text-lg">{String(value)}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>

        <Dialog open={!!drilldown} onOpenChange={(o) => !o && setDrilldown(null)}>
          <DialogContent className="mmmax-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {drilldown ? `${drillLabels[drilldown.type]} — ${drilldown.dept.name_ar}` : ''}
              </DialogTitle>
            </DialogHeader>
            {drillLoading ? (
              <div className="space-y-2 py-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="admin-shimmer-row" style={{ animationDelay: `${i * 60}ms` }} />
                ))}
              </div>
            ) : drillItems.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">لا توجد بيانات</p>
            ) : drilldown?.type === 'schools' ? (
              <table className="w-full text-sm" dir="rtl">
                <thead>
                  <tr className="border-b">
                    <th className="text-right py-2 font-medium">الاسم</th>
                    <th className="text-right py-2 font-medium">ميسرون</th>
                    <th className="text-right py-2 font-medium">طلاب</th>
                  </tr>
                </thead>
                <tbody>
                  {(drillItems as DrillSchool[]).map((s) => (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-2">{s.name_ar}</td>
                      <td className="py-2" dir="ltr">{s.teachers_count ?? 0}</td>
                      <td className="py-2" dir="ltr">{s.students_count ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm" dir="rtl">
                <thead>
                  <tr className="border-b">
                    <th className="text-right py-2 font-medium">الاسم</th>
                    <th className="text-right py-2 font-medium">البريد الإلكتروني</th>
                  </tr>
                </thead>
                <tbody>
                  {(drillItems as DrillUser[]).map((u) => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-2">{u.name}</td>
                      <td className="py-2 text-muted-foreground">{u.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
