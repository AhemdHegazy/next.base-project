import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import {
  Plus, MoreVertical, Pencil, Trash2, Power, PowerOff, FolderOpen, ClipboardList,
  FileDown, Clock, CheckCircle, SlidersHorizontal, PlusCircle, Copy, Gauge,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { ColumnToggle } from '@/components/admin/TableControls';
import { useColumnVisibility, type ColumnConfig } from '@/hooks/useAdminTable';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { exportToExcel } from '@/utils/exportExcel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { LevelBandsSheet } from '@/components/admin/LevelBandsSheet';

interface Assessment {
  id: number;
  title_ar: string;
  title_en: string;
  description_ar?: string;
  description_en?: string;
  duration_minutes?: number | null;
  pass_score: number;
  is_active: boolean;
  categories_count?: number;
  assigns_count?: number;
  levels_count?: number;
  created_at?: string;
}

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};

type AssessmentsCol = 'title' | 'status' | 'duration' | 'pass_score' | 'categories' | 'levels' | 'assignments' | 'created_at' | 'actions';
const ASSESSMENTS_COLS: ColumnConfig<AssessmentsCol>[] = [
  { key: 'title',       label: 'العنوان',      fixed: true,  defaultVisible: true },
  { key: 'status',      label: 'الحالة',       fixed: false, defaultVisible: true },
  { key: 'duration',    label: 'المدة',        fixed: false, defaultVisible: true },
  { key: 'pass_score',  label: 'درجة النجاح',  fixed: false, defaultVisible: true },
  { key: 'categories',  label: 'الفئات',       fixed: false, defaultVisible: true },
  { key: 'levels',      label: 'المستويات',    fixed: false, defaultVisible: true },
  { key: 'assignments', label: 'التعيينات',    fixed: false, defaultVisible: true },
  { key: 'created_at',  label: 'تاريخ الإنشاء', fixed: false, defaultVisible: false },
  { key: 'actions',     label: 'الإجراءات',   fixed: true,  defaultVisible: true },
];
interface FormState {
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  duration_minutes: string;
  pass_score: string;
  is_active: boolean;
}
const emptyForm: FormState = {
  title_ar: '', title_en: '', description_ar: '', description_en: '',
  duration_minutes: '', pass_score: '60', is_active: true,
};

interface AsmOption { id: number; text_ar: string; text_en?: string; weight: number; type: 'positive' | 'negative'; order: number }
interface AsmOptForm { text_ar: string; text_en: string; weight: string; type: 'positive' | 'negative' }
const emptyOptForm: AsmOptForm = { text_ar: '', text_en: '', weight: '1', type: 'positive' };

export default function AssessmentsPage() {
  const navigate = useNavigate();
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(ASSESSMENTS_COLS, 'admin-assessments-cols');
  const [items, setItems] = useState<Assessment[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('all');
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('admin_assessments_view') as 'table' | 'grid') ?? 'table');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Assessment | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Duplicate state
  const [duplicating, setDuplicating] = useState<Assessment | null>(null);
  const [dupForm, setDupForm] = useState({ title_ar: '', title_en: '' });
  const [dupSaving, setDupSaving] = useState(false);
  const [dupFieldErrors, setDupFieldErrors] = useState<Record<string, string>>({});
  const clearDupFieldError = (f: string) =>
    setDupFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  // Options sheet state
  const [optAssessment, setOptAssessment] = useState<Assessment | null>(null);
  const [optItems, setOptItems] = useState<AsmOption[]>([]);
  const [optLoading, setOptLoading] = useState(false);
  const [optCreatingType, setOptCreatingType] = useState<'positive' | 'negative' | null>(null);
  const [optEditing, setOptEditing] = useState<AsmOption | null>(null);
  const [optDeleteId, setOptDeleteId] = useState<number | null>(null);
  const [optForm, setOptForm] = useState<AsmOptForm>(emptyOptForm);
  const [optSaving, setOptSaving] = useState(false);
  const [optDeleting, setOptDeleting] = useState(false);

  // Level bands sheet
  const [levelsFor, setLevelsFor] = useState<Assessment | null>(null);

  const handleViewChange = (v: 'table' | 'grid') => {
    setView(v);
    localStorage.setItem('admin_assessments_view', v);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, per_page: perPage };
      if (search) params.search = search;
      if (filterActive === 'active') params.is_active = 1;
      if (filterActive === 'inactive') params.is_active = 0;
      const res = await adminApi.assessments.list(params);
      const payload = res.data as unknown as { data: Assessment[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الاختبارات');
    } finally { setLoading(false); }
  }, [page, search, perPage, filterActive]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (a: Assessment) => {
    setForm({
      title_ar: a.title_ar, title_en: a.title_en,
      description_ar: a.description_ar ?? '', description_en: a.description_en ?? '',
      duration_minutes: a.duration_minutes ? String(a.duration_minutes) : '',
      pass_score: String(a.pass_score), is_active: a.is_active,
    });
    setFieldErrors({});
    setEditing(a);
  };

  const buildPayload = () => {
    if (!form.title_ar.trim()) {
      toast.error('العنوان بالعربي مطلوب');
      return null;
    }
    return {
      title_ar: form.title_ar, title_en: form.title_en || null,
      description_ar: form.description_ar || null,
      description_en: form.description_en || null,
      duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null,
      pass_score: Number(form.pass_score),
      is_active: form.is_active,
    };
  };

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.assessments.create(payload);
      toast.success('تمت إضافة الاختبار');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الاختبار');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.assessments.update(editing.id, payload);
      toast.success('تم تحديث الاختبار');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الاختبار');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.assessments.remove(deleteId);
      toast.success('تم حذف الاختبار');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الاختبار');
    } finally { setDeleting(false); }
  };

  const toggleActive = async (a: Assessment) => {
    try {
      if (a.is_active) {
        await adminApi.assessments.deactivate(a.id);
      } else {
        await adminApi.assessments.activate(a.id);
      }
      toast.success(a.is_active ? 'تم تعطيل الاختبار' : 'تم تفعيل الاختبار');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشلت العملية');
    }
  };

  const openDuplicate = (a: Assessment) => {
    setDupForm({ title_ar: `${a.title_ar} — نسخة`, title_en: a.title_en ? `${a.title_en} - Copy` : '' });
    setDupFieldErrors({});
    setDupSaving(false);
    setDuplicating(a);
  };

  const submitDuplicate = async () => {
    if (!duplicating) return;
    if (!dupForm.title_ar.trim()) {
      toast.error('العنوان بالعربي مطلوب');
      return;
    }
    setDupSaving(true);
    try {
      await adminApi.assessments.duplicate(duplicating.id, {
        ...dupForm,
        title_en: dupForm.title_en || null,
      });
      toast.success('تم نسخ الاختبار');
      setDuplicating(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setDupFieldErrors, 'فشل نسخ الاختبار');
    } finally { setDupSaving(false); }
  };

  const openOptionsSheet = async (a: Assessment) => {
    setOptAssessment(a);
    setOptLoading(true);
    try {
      const res = await adminApi.assessmentOptions.list(a.id);
      const data = res.data as unknown as AsmOption[];
      setOptItems(Array.isArray(data) ? data : (data as unknown as { data: AsmOption[] }).data ?? []);
    } catch { setOptItems([]); }
    finally { setOptLoading(false); }
  };

  const openOptCreate = (type: 'positive' | 'negative') => {
    setOptForm({ ...emptyOptForm, type });
    setOptCreatingType(type);
  };

  const openOptEdit = (opt: AsmOption) => {
    setOptForm({ text_ar: opt.text_ar, text_en: opt.text_en ?? '', weight: String(opt.weight), type: opt.type });
    setOptEditing(opt);
  };

  const submitOptCreate = async () => {
    if (!optAssessment || !optCreatingType) return;
    if (!optForm.text_ar.trim()) return;
    setOptSaving(true);
    try {
      await adminApi.assessmentOptions.create(optAssessment.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptCreatingType(null);
      const res = await adminApi.assessmentOptions.list(optAssessment.id);
      const data = res.data as unknown as AsmOption[];
      setOptItems(Array.isArray(data) ? data : (data as unknown as { data: AsmOption[] }).data ?? []);
    } catch { toast.error('فشل إضافة الخيار'); }
    finally { setOptSaving(false); }
  };

  const submitOptUpdate = async () => {
    if (!optAssessment || !optEditing) return;
    setOptSaving(true);
    try {
      await adminApi.assessmentOptions.update(optAssessment.id, optEditing.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptEditing(null);
      const res = await adminApi.assessmentOptions.list(optAssessment.id);
      const data = res.data as unknown as AsmOption[];
      setOptItems(Array.isArray(data) ? data : (data as unknown as { data: AsmOption[] }).data ?? []);
    } catch { toast.error('فشل تحديث الخيار'); }
    finally { setOptSaving(false); }
  };

  const submitOptDelete = async () => {
    if (!optAssessment || optDeleteId === null) return;
    setOptDeleting(true);
    try {
      await adminApi.assessmentOptions.remove(optAssessment.id, optDeleteId);
      setOptDeleteId(null);
      const res = await adminApi.assessmentOptions.list(optAssessment.id);
      const data = res.data as unknown as AsmOption[];
      setOptItems(Array.isArray(data) ? data : (data as unknown as { data: AsmOption[] }).data ?? []);
    } catch { toast.error('فشل حذف الخيار'); }
    finally { setOptDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((a) => ({
        ...a,
        is_active: a.is_active ? 'نشط' : 'معطل',
        duration_minutes: a.duration_minutes ?? '—',
        categories_count: a.categories_count ?? 0,
        assigns_count: a.assigns_count ?? 0,
      })),
      [
        { key: 'title_ar', header: 'العنوان العربي' },
        { key: 'title_en', header: 'العنوان الإنجليزي' },
        { key: 'is_active', header: 'الحالة' },
        { key: 'duration_minutes', header: 'المدة (دقيقة)' },
        { key: 'pass_score', header: 'درجة النجاح' },
        { key: 'categories_count', header: 'الفئات' },
        { key: 'assigns_count', header: 'التعيينات' },
      ],
      'assessments',
    );
  };

  const ActionMenu = ({ item }: { item: Assessment }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/admin/assessments/${item.id}/categories`)}>
          <FolderOpen className="ml-2 h-4 w-4" /> ربط المجالات
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openOptionsSheet(item)}>
          <SlidersHorizontal className="ml-2 h-4 w-4" /> إدارة الخيارات
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setLevelsFor(item)}>
          <Gauge className="ml-2 h-4 w-4" /> المستويات
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openDuplicate(item)}>
          <Copy className="ml-2 h-4 w-4" /> تكرار
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => toggleActive(item)}>
          {item.is_active
            ? <PowerOff className="ml-2 h-4 w-4 text-amber-500" />
            : <Power className="ml-2 h-4 w-4 text-emerald-500" />}
          {item.is_active ? 'تعطيل' : 'تفعيل'}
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
      <div className={pairGrid}>
        <div className="space-y-2">
          <Label>{arLabel('العنوان')}</Label>
          <Input value={form.title_ar} onChange={(e) => { setForm({ ...form, title_ar: e.target.value }); clearFieldError('title_ar'); }} className={cn(fieldErrors.title_ar && 'border-destructive')} />
          <FieldError msg={fieldErrors.title_ar} />
        </div>
        {enFields && (
          <div className="space-y-2">
            <Label>العنوان (إنجليزي)</Label>
            <Input value={form.title_en} onChange={(e) => { setForm({ ...form, title_en: e.target.value }); clearFieldError('title_en'); }} className={cn(fieldErrors.title_en && 'border-destructive')} />
            <FieldError msg={fieldErrors.title_en} />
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
          <Label style={{ fontSize: '12px' }}>المدة (دقيقة) — اتركه فارغاً بلا حد زمني</Label>
          <Input type="number" min={1} max={480} value={form.duration_minutes}
            onChange={(e) => { setForm({ ...form, duration_minutes: e.target.value }); clearFieldError('duration_minutes'); }} placeholder="بلا حد زمني" className={cn(fieldErrors.duration_minutes && 'border-destructive')} />
          <FieldError msg={fieldErrors.duration_minutes} />
        </div>
        <div className="space-y-2">
          <Label>درجة النجاح (%)</Label>
          <Input type="number" min={0} max={100} value={form.pass_score}
            onChange={(e) => { setForm({ ...form, pass_score: e.target.value }); clearFieldError('pass_score'); }} className={cn(fieldErrors.pass_score && 'border-destructive')} />
          <FieldError msg={fieldErrors.pass_score} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Label htmlFor="is_active_switch" className="cursor-pointer">نشط</Label>
        <Switch
          id="is_active_switch"
          dir="ltr"
          checked={form.is_active}
          onCheckedChange={(v) => { setForm({ ...form, is_active: v }); clearFieldError('is_active'); }}
        />
        <FieldError msg={fieldErrors.is_active} />
      </div>
    </div>
  );

  return (
    <AdminLayout title="الاختبارات">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="بحث في الاختبارات..."
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              className="w-full sm:w-72"
            />
            <Select value={filterActive} onValueChange={(v) => { setFilterActive(v as 'all' | 'active' | 'inactive'); setPage(1); }}>
              <SelectTrigger className="flex-1 sm:flex-none sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="inactive">معطل</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {view === 'table' && <ColumnToggle columns={ASSESSMENTS_COLS} visibleColumns={visibleColumns} onToggle={toggleColumn} />}
            <ViewToggle view={view} onChange={handleViewChange} />
            <Button variant="outline" size="sm" onClick={handleExport} disabled={items.length === 0}>
              <FileDown className="h-4 w-4 ml-2" /> تصدير Excel
            </Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة اختبار</Button>
          </div>
        </div>

        {view === 'table' ? (
          <AdminTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">العنوان (عربي)</TableHead>
                  <TableHead className={cn('text-right', !isVisible('status') && 'hidden')}>الحالة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('duration') && 'hidden')}>المدة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('pass_score') && 'hidden')}>درجة النجاح</TableHead>
                  <TableHead className={cn('text-right', !isVisible('categories') && 'hidden')}>الفئات</TableHead>
                  <TableHead className={cn('text-right', !isVisible('levels') && 'hidden')}>المستويات</TableHead>
                  <TableHead className={cn('text-right', !isVisible('assignments') && 'hidden')}>التعيينات</TableHead>
                  <TableHead className={cn('text-right', !isVisible('created_at') && 'hidden')}>تاريخ الإنشاء</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={9} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-8">لا توجد اختبارات</TableCell>
                  </TableRow>
                ) : (
                  items.map((item, idx) => (
                    <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="text-right font-medium">{item.title_ar}</TableCell>
                      <TableCell className={cn(!isVisible('status') && 'hidden')}>
                        <Badge variant={item.is_active ? 'default' : 'secondary'}>
                          {item.is_active ? 'نشط' : 'معطل'}
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('duration') && 'hidden')}>
                        {item.duration_minutes ? <span dir="ltr">{item.duration_minutes} د</span> : '—'}
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('pass_score') && 'hidden')}><span dir="ltr">{item.pass_score}%</span></TableCell>
                      <TableCell className={cn('text-right', !isVisible('categories') && 'hidden')}>
                        <Badge variant="outline">
                          <ClipboardList className="h-3 w-3 ml-1" /><span dir="ltr">{item.categories_count ?? 0}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('levels') && 'hidden')}>
                        {/* destructive when 0 — a band-less assessment gives its
                            students no level on their result. */}
                        <Badge variant={item.levels_count ? 'outline' : 'destructive'}>
                          <span dir="ltr">{item.levels_count ?? 0}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right', !isVisible('assignments') && 'hidden')}>
                        <Badge variant="outline"><span dir="ltr">{item.assigns_count ?? 0}</span></Badge>
                      </TableCell>
                      <TableCell className={cn('text-right text-xs text-muted-foreground', !isVisible('created_at') && 'hidden')} dir="ltr">{fmtDate(item.created_at)}</TableCell>
                      <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </AdminTableShell>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="rounded-xl border bg-card animate-pulse h-44" />
              ))
            ) : items.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">لا توجد اختبارات</p>
            ) : (
              items.map((item, idx) => (
                <div key={item.id} className="rounded-xl border bg-card overflow-hidden admin-row-in flex flex-col" style={{ animationDelay: `${idx * 25}ms` }}>
                  <div className="p-4 flex flex-col gap-3 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5 flex-1 min-w-0 text-right">
                        <span className="font-semibold text-base leading-tight">{item.title_ar}</span>
                        {enFields && <span className="text-xs text-muted-foreground pt-2">{item.title_en}</span>}
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Badge variant={item.is_active ? 'default' : 'secondary'} className="text-xs">
                          {item.is_active ? 'نشط' : 'معطل'}
                        </Badge>
                        <ActionMenu item={item} />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap mt-auto pt-2 border-t justify-end">
                      {item.duration_minutes && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground pt-2">
                          <Clock className="h-3 w-3" /><span dir="ltr">{item.duration_minutes} د</span>
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-xs text-muted-foreground pt-2">
                        <CheckCircle className="h-3 w-3" /><span dir="ltr">{item.pass_score}%</span>
                      </span>
                      <Badge variant="outline" className="text-xs">
                        <ClipboardList className="h-3 w-3 ml-1" /><span dir="ltr">{item.categories_count ?? 0} فئة</span>
                      </Badge>
                      <Badge variant={item.levels_count ? 'outline' : 'destructive'} className="text-xs">
                        <span dir="ltr">{item.levels_count ?? 0} مستوى</span>
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        <span dir="ltr">{item.assigns_count ?? 0} تعيين</span>
                      </Badge>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="w-full sm:mmmax-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>إضافة اختبار</DialogTitle></DialogHeader>
            {/* The server seeds the standard scale on create (DefaultAssessmentOptions). */}
            <p className="text-xs text-muted-foreground pt-4">
              سيتم إنشاء خيارات الإجابة الافتراضية تلقائيًا (إيجابية تصاعدي وسلبية تنازلي — ٥ خيارات لكل منهما)، ويمكنك تعديلها بعد الحفظ من «خيارات الاختبار».
            </p>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="w-full sm:mmmax-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>تعديل اختبار</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!duplicating} onOpenChange={(o) => { if (!o) { setDuplicating(null); setDupFieldErrors({}); } }}>
          <DialogContent className="w-full sm:max-w-lg" style={{ direction: 'rtl' }}>
            <DialogHeader><DialogTitle>تكرار الاختبار</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4 mb-4">
              <div className="space-y-2">
                <Label>{arLabel('العنوان')}</Label>
                <Input
                  value={dupForm.title_ar}
                  onChange={(e) => { clearDupFieldError('title_ar'); setDupForm({ ...dupForm, title_ar: e.target.value }); }}
                  className={cn(dupFieldErrors.title_ar && 'border-destructive')}
                />
                <FieldError msg={dupFieldErrors.title_ar} />
              </div>
              {enFields && (
                <div className="space-y-2">
                  <Label>العنوان (إنجليزي)</Label>
                  <Input
                    value={dupForm.title_en}
                    onChange={(e) => { clearDupFieldError('title_en'); setDupForm({ ...dupForm, title_en: e.target.value }); }}
                    className={cn(dupFieldErrors.title_en && 'border-destructive')}
                  />
                  <FieldError msg={dupFieldErrors.title_en} />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button onClick={submitDuplicate} disabled={dupSaving} className="w-full">
                {dupSaving ? 'جارٍ النسخ...' : 'نسخ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف الاختبار؟</AlertDialogTitle>
              <AlertDialogDescription>سيُحذف الاختبار مع جميع فئاته وأسئلته. لا يمكن التراجع.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>
                {deleting ? 'جارٍ الحذف...' : 'حذف'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Assessment Options Sheet */}
        <Sheet open={!!optAssessment} onOpenChange={(o) => !o && setOptAssessment(null)}>
          <SheetContent side="left" className="w-full sm:max-w-lg overflow-y-auto" style={{ direction: 'rtl' }}>
            <SheetHeader className="text-right">
              <SheetTitle>خيارات الاختبار — {optAssessment?.title_ar}</SheetTitle>
            </SheetHeader>
            {optLoading ? (
              <div className="mt-6 space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 rounded-lg border bg-muted animate-pulse" />)}</div>
            ) : (
              <div className="mt-4 space-y-6">
                {(['positive', 'negative'] as const).map((type) => {
                  const label = type === 'positive' ? 'إيجابية (تصاعدي)' : 'سلبية (تنازلي)';
                  const grouped = optItems.filter((o) => o.type === type).sort((a, b) => a.order - b.order);
                  return (
                    <div key={type}>
                      <div className="flex items-center justify-between border-b pb-2 mb-3">
                        <Button size="sm" variant="outline" onClick={() => openOptCreate(type)}>
                          <PlusCircle className="h-3.5 w-3.5 ml-1" /> إضافة
                        </Button>
                        <p className="text-sm font-semibold">{label} ({grouped.length})</p>
                      </div>
                      {grouped.length === 0 ? (
                        <p className="text-xs text-muted-foreground pt-2text-center py-3">لا توجد خيارات</p>
                      ) : (
                        <div className="space-y-2">
                          {grouped.map((opt) => (
                            <div key={opt.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openOptEdit(opt)}>
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setOptDeleteId(opt.id)}>
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                              <div className="flex items-center gap-3 flex-1 justify-end">
                                <Badge variant="outline" className="text-xs" dir="ltr">w={opt.weight}</Badge>
                                <span className="text-sm font-medium">{opt.text_ar}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SheetContent>
        </Sheet>

        {/* Option Create/Edit Dialog */}
        <Dialog open={!!optCreatingType || !!optEditing} onOpenChange={(o) => { if (!o) { setOptCreatingType(null); setOptEditing(null); } }}>
          <DialogContent className="max-w-sm" style={{ direction: 'rtl' }}>
            <DialogHeader><DialogTitle>{optEditing ? 'تعديل خيار' : 'إضافة خيار'}</DialogTitle></DialogHeader>
            <div className="space-y-3 mt-2">
              <div className="space-y-1"><Label>{arLabel('النص')}</Label><Input value={optForm.text_ar} onChange={(e) => setOptForm({ ...optForm, text_ar: e.target.value })} /></div>
              {enFields && <div className="space-y-1"><Label>النص (إنجليزي)</Label><Input value={optForm.text_en} onChange={(e) => setOptForm({ ...optForm, text_en: e.target.value })} /></div>}
              <div className="space-y-1"><Label>الوزن (1–10)</Label><Input type="number" min={0} max={10} value={optForm.weight} onChange={(e) => setOptForm({ ...optForm, weight: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button onClick={optEditing ? submitOptUpdate : submitOptCreate} disabled={optSaving} className="w-full">
                {optSaving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Option Delete */}
        <AlertDialog open={optDeleteId !== null} onOpenChange={(o) => !o && setOptDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف الخيار؟</AlertDialogTitle>
              <AlertDialogDescription>لا يمكن التراجع.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={optDeleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitOptDelete} disabled={optDeleting}>
                {optDeleting ? 'جارٍ الحذف...' : 'حذف'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <LevelBandsSheet
          owner={levelsFor ? { id: levelsFor.id, name: levelsFor.title_ar } : null}
          type="assessment"
          onClose={() => setLevelsFor(null)}
          onGenerated={load}
        />
      </div>
    </AdminLayout>
  );
}
