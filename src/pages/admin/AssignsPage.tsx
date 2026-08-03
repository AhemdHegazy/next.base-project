import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, XCircle } from 'lucide-react';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { Button } from '@/components/ui/button';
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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { formatDateShort } from '@/lib/format-ar';

interface Assessment { id: number; title_ar: string }
interface Department { id: number; name_ar: string }
interface School { id: number; name_ar: string }
interface Assign {
  id: number;
  assessment_id: number;
  assignable_type: string;
  assignable_id: number;
  assigned_by: number;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active: boolean;
  assessment?: { id: number; title_ar: string } | null;
  assignable?: { id: number; name_ar: string } | null;
  assigned_by_user?: { id: number; name: string } | null;
}
interface FormState {
  assessment_id: string;
  assignable_type: 'department' | 'school';
  assignable_id: string;
  starts_at: string;
  ends_at: string;
}
const emptyForm: FormState = { assessment_id: '', assignable_type: 'department', assignable_id: '', starts_at: '', ends_at: '' };

export default function AssignsPage() {
  const [items, setItems] = useState<Assign[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [filterAssessmentId, setFilterAssessmentId] = useState('');
  const [filterType, setFilterType] = useState('');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Assign | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [revokeId, setRevokeId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [schools, setSchools] = useState<School[]>([]);

  const loadMeta = useCallback(async () => {
    try {
      const [aRes, dRes, sRes] = await Promise.all([
        adminApi.assessments.list({ per_page: 100 }),
        adminApi.departments.list({ per_page: 200 }),
        adminApi.schools.list({ per_page: 200 }),
      ]);
      const ap = aRes.data as unknown as { data: Assessment[] };
      setAssessments(Array.isArray(aRes.data) ? aRes.data as unknown as Assessment[] : ap.data ?? []);
      const dp = dRes.data as unknown as { data: Department[] };
      setDepartments(dp.data ?? []);
      const sp = sRes.data as unknown as { data: School[] };
      setSchools(sp.data ?? []);
    } catch (err) { console.error(err); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, per_page: perPage };
      if (filterAssessmentId) params.assessment_id = filterAssessmentId;
      if (filterType) params.assignable_type = filterType;
      const res = await adminApi.assigns.list(params);
      const payload = res.data as unknown as { data: Assign[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل التعيينات');
    } finally { setLoading(false); }
  }, [page, perPage, filterAssessmentId, filterType]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { load(); }, [load]);

  const buildPayload = () => {
    if (!form.assessment_id || !form.assignable_id) {
      toast.error('الاختبار والجهة مطلوبان');
      return null;
    }
    return { assessment_id: Number(form.assessment_id), assignable_type: form.assignable_type, assignable_id: Number(form.assignable_id), starts_at: form.starts_at || null, ends_at: form.ends_at || null };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try { await adminApi.assigns.create(payload); toast.success('تم التعيين'); setCreating(false); await load(); }
    catch (err) { console.error(err); handleFormError(err, setFieldErrors, 'فشل التعيين'); }
    finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try { await adminApi.assigns.update(editing.id, { starts_at: form.starts_at || null, ends_at: form.ends_at || null }); toast.success('تم التحديث'); setEditing(null); await load(); }
    catch (err) { console.error(err); handleFormError(err, setFieldErrors, 'فشل التحديث'); }
    finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try { await adminApi.assigns.remove(deleteId); toast.success('تم الحذف'); setDeleteId(null); await load(); }
    catch (err) { console.error(err); toast.error('فشل الحذف'); }
    finally { setDeleting(false); }
  };

  const submitRevoke = async () => {
    if (revokeId === null) return;
    setRevoking(true);
    try { await adminApi.assigns.revoke(revokeId); toast.success('تم سحب التعيين'); setRevokeId(null); await load(); }
    catch (err) { console.error(err); toast.error('فشلت العملية'); }
    finally { setRevoking(false); }
  };

  const assignableTargets = form.assignable_type === 'department' ? departments : schools;

  const typeLabel = (a: Assign) => {
    if (a.assignable_type.includes('Department')) return 'إدارة تعليمية';
    if (a.assignable_type.includes('School')) return 'مدرسة';
    return a.assignable_type;
  };

  const ActionMenu = ({ item }: { item: Assign }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => { setForm({ ...emptyForm, assessment_id: String(item.assessment_id), assignable_type: item.assignable_type.includes('Department') ? 'department' : 'school', assignable_id: String(item.assignable_id), starts_at: item.starts_at?.slice(0, 16) ?? '', ends_at: item.ends_at?.slice(0, 16) ?? '' }); setEditing(item); }}><Pencil className="ml-2 h-4 w-4" /> تعديل التواريخ</DropdownMenuItem>
        {item.is_active && (
          <DropdownMenuItem onClick={() => setRevokeId(item.id)}><XCircle className="ml-2 h-4 w-4 text-amber-500" /> سحب التعيين</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}><Trash2 className="ml-2 h-4 w-4" /> حذف</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <AdminLayout title="التعيينات">
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap justify-between">
          <div className="flex gap-2">
            <Select value={filterAssessmentId || 'all'} onValueChange={(v) => { setPage(1); setFilterAssessmentId(v === 'all' ? '' : v); }}>
              <SelectTrigger className="w-44"><SelectValue placeholder="كل الاختبارات" /></SelectTrigger>
              <SelectContent><SelectItem value="all">كل الاختبارات</SelectItem>{assessments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={filterType || 'all'} onValueChange={(v) => { setPage(1); setFilterType(v === 'all' ? '' : v); }}>
              <SelectTrigger className="w-36"><SelectValue placeholder="كل الأنواع" /></SelectTrigger>
              <SelectContent><SelectItem value="all">الكل</SelectItem><SelectItem value="department">إدارة تعليمية</SelectItem><SelectItem value="school">مدرسة</SelectItem></SelectContent>
            </Select>
          </div>
          <Button onClick={() => { setForm(emptyForm); setFieldErrors({}); setCreating(true); }}><Plus className="h-4 w-4 ml-2" /> تعيين اختبار</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الاختبار</TableHead>
                <TableHead className="text-right">النوع</TableHead>
                <TableHead className="text-right">الجهة</TableHead>
                <TableHead className="text-right">عيّن بواسطة</TableHead>
                <TableHead className="text-right">تاريخ البدء</TableHead>
                <TableHead className="text-right">تاريخ الانتهاء</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={8} rows={4} />
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">لا توجد تعيينات</TableCell></TableRow>
              ) : (
                items.map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right font-medium">{item.assessment?.title_ar ?? '—'}</TableCell>
                    <TableCell><Badge variant="outline">{typeLabel(item)}</Badge></TableCell>
                    <TableCell className="text-right">{item.assignable?.name_ar ?? '—'}</TableCell>
                    <TableCell className="text-right text-sm">{item.assigned_by_user?.name ?? '—'}</TableCell>
                    <TableCell className="text-right text-sm">{formatDateShort(item.starts_at)}</TableCell>
                    <TableCell className="text-right text-sm">{formatDateShort(item.ends_at)}</TableCell>
                    <TableCell><Badge variant={item.is_active ? 'default' : 'secondary'}>{item.is_active ? 'نشط' : 'منتهي'}</Badge></TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        {/* Create Dialog */}
        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>تعيين اختبار</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4 mb-4">
              <div className="space-y-2">
                <Label>الاختبار</Label>
                <Select value={form.assessment_id} onValueChange={(v) => { clearFieldError('assessment_id'); setForm({ ...form, assessment_id: v }); }}>
                  <SelectTrigger><SelectValue placeholder="اختر الاختبار" /></SelectTrigger>
                  <SelectContent>{assessments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title_ar}</SelectItem>)}</SelectContent>
                </Select>
                <FieldError msg={fieldErrors.assessment_id} />
              </div>
              <div className="space-y-2">
                <Label>نوع الجهة</Label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer"><input type="radio" checked={form.assignable_type === 'department'} onChange={() => { clearFieldError('assignable_type'); setForm({ ...form, assignable_type: 'department', assignable_id: '' }); }} className="accent-primary" /><span className="text-sm">إدارة تعليمية</span></label>
                  <label className="flex items-center gap-2 cursor-pointer"><input type="radio" checked={form.assignable_type === 'school'} onChange={() => { clearFieldError('assignable_type'); setForm({ ...form, assignable_type: 'school', assignable_id: '' }); }} className="accent-primary" /><span className="text-sm">مدرسة</span></label>
                </div>
                <FieldError msg={fieldErrors.assignable_type} />
              </div>
              <div className="space-y-2">
                <Label>{form.assignable_type === 'department' ? 'الإدارة التعليمية' : 'المدرسة'}</Label>
                <Select value={form.assignable_id} onValueChange={(v) => { clearFieldError('assignable_id'); setForm({ ...form, assignable_id: v }); }}>
                  <SelectTrigger><SelectValue placeholder="اختر الجهة" /></SelectTrigger>
                  <SelectContent>{assignableTargets.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name_ar}</SelectItem>)}</SelectContent>
                </Select>
                <FieldError msg={fieldErrors.assignable_id} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>تاريخ البدء</Label>
                  <DateTimePicker
                    value={form.starts_at}
                    onChange={(v) => { clearFieldError('starts_at'); setForm({ ...form, starts_at: v }); }}
                    placeholder="تاريخ البدء..."
                  />
                  <FieldError msg={fieldErrors.starts_at} />
                </div>
                <div className="space-y-2">
                  <Label>تاريخ الانتهاء</Label>
                  <DateTimePicker
                    value={form.ends_at}
                    onChange={(v) => { clearFieldError('ends_at'); setForm({ ...form, ends_at: v }); }}
                    placeholder="تاريخ الانتهاء..."
                  />
                  <FieldError msg={fieldErrors.ends_at} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>تعديل تواريخ التعيين</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4 mb-4">
              <div className="space-y-2">
                <Label>تاريخ البدء</Label>
                <DateTimePicker
                  value={form.starts_at}
                  onChange={(v) => { clearFieldError('starts_at'); setForm({ ...form, starts_at: v }); }}
                  placeholder="تاريخ البدء..."
                />
                <FieldError msg={fieldErrors.starts_at} />
              </div>
              <div className="space-y-2">
                <Label>تاريخ الانتهاء</Label>
                <DateTimePicker
                  value={form.ends_at}
                  onChange={(v) => { clearFieldError('ends_at'); setForm({ ...form, ends_at: v }); }}
                  placeholder="تاريخ الانتهاء..."
                />
                <FieldError msg={fieldErrors.ends_at} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={revokeId !== null} onOpenChange={(o) => !o && setRevokeId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>سحب التعيين؟</AlertDialogTitle><AlertDialogDescription>سيُعطّل التعيين فوراً ولن يظهر للطلاب.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={revoking}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitRevoke} disabled={revoking}>{revoking ? 'جارٍ السحب...' : 'سحب'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>حذف التعيين؟</AlertDialogTitle><AlertDialogDescription>لا يمكن التراجع.</AlertDialogDescription></AlertDialogHeader>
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
