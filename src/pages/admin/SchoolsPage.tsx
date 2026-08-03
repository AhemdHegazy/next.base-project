import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, Download, School, Eye } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface Area { id: number; name_ar: string; name_en: string }
interface Department { id: number; name_ar: string; name_en: string }
interface SchoolItem {
  id: number;
  name_ar: string;
  name_en: string;
  area?: Area;
  department?: Department;
  teachers_count?: number;
  students_count?: number;
  created_at?: string;
}

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};

interface FormState {
  name_ar: string;
  name_en: string;
  area_id: number | null;
  department_id: number | null;
}

const emptyForm: FormState = { name_ar: '', name_en: '', area_id: null, department_id: null };

type SchoolsCol = 'name' | 'department' | 'teachers' | 'students' | 'created_at' | 'actions';
const SCHOOLS_COLS: ColumnConfig<SchoolsCol>[] = [
  { key: 'name',       label: 'الاسم',              fixed: true,  defaultVisible: true },
  { key: 'department', label: 'الإدارة التعليمية',  fixed: false, defaultVisible: true },
  { key: 'teachers',   label: 'الميسرون',           fixed: false, defaultVisible: true },
  { key: 'students',   label: 'الطلاب',             fixed: false, defaultVisible: true },
  { key: 'created_at', label: 'تاريخ الإنشاء',      fixed: false, defaultVisible: false },
  { key: 'actions',    label: 'الإجراءات',          fixed: true,  defaultVisible: true },
];

export default function AdminSchoolsPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(SCHOOLS_COLS, 'admin-schools-cols');
  const [items, setItems] = useState<SchoolItem[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [filteredDepts, setFilteredDepts] = useState<Department[]>([]);
  const [formDepts, setFormDepts] = useState<Department[]>([]);
  const [formDeptsLoading, setFormDeptsLoading] = useState(false);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterAreaId, setFilterAreaId] = useState<number | null>(null);
  const [filterDeptId, setFilterDeptId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [view, setView] = useState<'table' | 'grid'>('table');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SchoolItem | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [viewItem, setViewItem] = useState<SchoolItem | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const loadAreas = useCallback(async () => {
    try {
      const res = await adminApi.areas.list({ per_page: 100 });
      setAreas(((res.data as unknown as { data: Area[] }).data) ?? []);
    } catch (err) { console.error(err); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, search };
      if (filterAreaId) params.area_id = filterAreaId;
      if (filterDeptId) params.department_id = filterDeptId;
      params.per_page = perPage;
      const res = await adminApi.schools.list(params);
      const payload = res.data as unknown as { data: SchoolItem[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المدارس');
    } finally { setLoading(false); }
  }, [page, search, perPage, filterAreaId, filterDeptId]);

  useEffect(() => { loadAreas(); }, [loadAreas]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!filterAreaId) {
      setFilteredDepts([]);
      setFilterDeptId(null);
    } else {
      adminApi.departments.list({ area_id: filterAreaId, per_page: 200 })
        .then((r) => setFilteredDepts(((r.data as unknown as { data: Department[] }).data) ?? []))
        .catch((e) => console.error(e));
    }
  }, [filterAreaId]);

  // الإدارات التعليمية داخل نموذج الإضافة/التعديل تتبع المنطقة المختارة
  useEffect(() => {
    if (!form.area_id) { setFormDepts([]); return; }
    let cancelled = false;
    setFormDeptsLoading(true);
    adminApi.departments.list({ area_id: form.area_id, per_page: 200 })
      .then((r) => { if (!cancelled) setFormDepts(((r.data as unknown as { data: Department[] }).data) ?? []); })
      .catch((e) => console.error(e))
      .finally(() => { if (!cancelled) setFormDeptsLoading(false); });
    return () => { cancelled = true; };
  }, [form.area_id]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (s: SchoolItem) => {
    setForm({
      name_ar: s.name_ar,
      name_en: s.name_en,
      area_id: s.area?.id ?? null,
      department_id: s.department?.id ?? null,
    });
    setFieldErrors({});
    setEditing(s);
  };

  const buildPayload = () => {
    if (!form.name_ar.trim() || !form.area_id || !form.department_id) {
      toast.error('جميع الحقول مطلوبة');
      return null;
    }
    return {
      name_ar: form.name_ar,
      // Empty means "no English name", which the column stores as NULL.
      name_en: form.name_en || null,
      area_id: form.area_id,
      department_id: form.department_id,
    };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.schools.create(payload);
      toast.success('تمت إضافة المدرسة');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة المدرسة');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.schools.update(editing.id, payload);
      toast.success('تم تحديث المدرسة');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث المدرسة');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.schools.remove(deleteId);
      toast.success('تم حذف المدرسة');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف المدرسة');
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((s) => ({ ...s, dept_name: s.department?.name_ar ?? '' })) as unknown as Record<string, unknown>[],
      [
        { key: 'name_ar', header: 'الاسم (عربي)' },
        { key: 'name_en', header: 'الاسم (إنجليزي)' },
        { key: 'dept_name', header: 'الإدارة التعليمية' },
        { key: 'teachers_count', header: 'عدد الميسرين' },
        { key: 'students_count', header: 'عدد الطلاب' },
      ],
      'المدارس',
    );
  };

  const ActionMenu = ({ school }: { school: SchoolItem }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => setViewItem(school)}>
          <Eye className="ml-2 h-4 w-4" /> عرض التفاصيل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openEdit(school)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(school.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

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
          onValueChange={(v) => {
            clearFieldError('area_id');
            clearFieldError('department_id');
            // تغيير المنطقة يُلغي الإدارة التعليمية المختارة لأنها تتبع المنطقة
            setForm({ ...form, area_id: Number(v), department_id: null });
          }}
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
      <div className="space-y-2">
        <Label>الإدارة التعليمية</Label>
        <Select
          value={form.department_id ? String(form.department_id) : ''}
          disabled={!form.area_id || formDeptsLoading}
          onValueChange={(v) => { clearFieldError('department_id'); setForm({ ...form, department_id: Number(v) }); }}
        >
          <SelectTrigger>
            <SelectValue placeholder={form.area_id ? 'اختر الإدارة التعليمية' : 'اختر المنطقة أولاً'} />
          </SelectTrigger>
          <SelectContent>
            {formDepts.length === 0 && !formDeptsLoading ? (
              <div className="px-2 py-3 text-sm text-muted-foreground text-center">لا توجد إدارات تعليمية في هذه المنطقة</div>
            ) : (
              formDepts.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>{d.name_ar}</SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        <FieldError msg={fieldErrors.department_id} />
      </div>
    </div>
  );

  return (
    <AdminLayout title="المدارس">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في المدارس..."
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              className="w-full sm:w-72"
            />
            <Select
              value={filterAreaId ? String(filterAreaId) : 'all'}
              onValueChange={(v) => {
                setPage(1);
                setFilterAreaId(v === 'all' ? null : Number(v));
                setFilterDeptId(null);
              }}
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
            {filterAreaId && (
              <Select
                value={filterDeptId ? String(filterDeptId) : 'all'}
                onValueChange={(v) => { setPage(1); setFilterDeptId(v === 'all' ? null : Number(v)); }}
              >
                <SelectTrigger className="flex-1 sm:flex-none sm:w-36">
                  <SelectValue placeholder="كل الإدارات التعليمية" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الإدارات التعليمية</SelectItem>
                  {filteredDepts.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>{d.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="ml-2 h-4 w-4" /> تصدير Excel
            </Button>
            {view === 'table' && <ColumnToggle columns={SCHOOLS_COLS} visibleColumns={visibleColumns} onToggle={toggleColumn} />}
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
              <p className="col-span-full text-center text-muted-foreground py-8">لا توجد مدارس</p>
            ) : (
              items.map((s) => (
                <Card key={s.id}>
                  <CardHeader className="flex flex-row-reverse items-center justify-between pb-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <School className="h-5 w-5 text-primary" />
                    </div>
                    <ActionMenu school={s} />
                  </CardHeader>
                  <CardContent className="text-right">
                    <p className="font-semibold">{s.name_ar}</p>
                    {enFields && <p className="text-sm text-muted-foreground">{s.name_en}</p>}
                    {s.department && (
                      <p className="text-xs text-muted-foreground pt-2mt-1">{s.department.name_ar}</p>
                    )}
                    <div className="flex gap-2 mt-3 justify-end flex-wrap">
                      <Badge variant={Number(s.teachers_count) > 0 ? 'default' : 'secondary'}>
                        <span dir="ltr">{s.teachers_count ?? 0}</span>&nbsp;ميسرين
                      </Badge>
                      <Badge variant={Number(s.students_count) > 0 ? 'default' : 'secondary'}>
                        <span dir="ltr">{s.students_count ?? 0}</span>&nbsp;طلاب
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
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className={cn('text-right', !isVisible('department') && 'hidden')}>الإدارة التعليمية</TableHead>
                  <TableHead className={cn('text-right', !isVisible('teachers') && 'hidden')}>الميسرون</TableHead>
                  <TableHead className={cn('text-right', !isVisible('students') && 'hidden')}>الطلاب</TableHead>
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
                      لا توجد مدارس
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((s, idx) => (
                    <TableRow key={s.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="text-right">
                        <p className="font-medium">{s.name_ar}</p>
                        {enFields && <p className="text-xs text-muted-foreground pt-2">{s.name_en}</p>}
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('department') && 'hidden')}>{s.department?.name_ar ?? '—'}</TableCell>
                      <TableCell className={cn('text-right', !isVisible('teachers') && 'hidden')}>
                        <Badge variant={Number(s.teachers_count) > 0 ? 'default' : 'secondary'}>
                          <span dir="ltr">{s.teachers_count ?? 0}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('students') && 'hidden')}>
                        <Badge variant={Number(s.students_count) > 0 ? 'default' : 'secondary'}>
                          <span dir="ltr">{s.students_count ?? 0}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right text-xs text-muted-foreground', !isVisible('created_at') && 'hidden')} dir="ltr">{fmtDate(s.created_at)}</TableCell>
                      <TableCell className="text-right"><ActionMenu school={s} /></TableCell>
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
            <DialogHeader><DialogTitle>إضافة مدرسة</DialogTitle></DialogHeader>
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
            <DialogHeader><DialogTitle>تعديل مدرسة</DialogTitle></DialogHeader>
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
              <AlertDialogTitle>حذف المدرسة؟</AlertDialogTitle>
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
                    ['المنطقة', viewItem?.area?.name_ar ?? '—'],
                    ['الإدارة التعليمية', viewItem?.department?.name_ar ?? '—'],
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
      </div>
    </AdminLayout>
  );
}
