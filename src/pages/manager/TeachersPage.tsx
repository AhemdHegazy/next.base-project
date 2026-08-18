import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import type { PaginatedMeta } from '@/services/adminApiService';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Users, Eye, Plus, Loader2, Link2, Copy } from 'lucide-react';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { copyTeacherInviteLink, teacherInviteUrl } from '@/lib/teacher-invite';

interface Department { id: number; name_ar?: string; name_en?: string }
interface School     { id: number; name_ar?: string; name_en?: string; department_id?: number }

interface Teacher {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  invite_code?: string | null;
  school?: { name_ar?: string; name_en?: string; department?: { name_ar?: string; name_en?: string } };
  students_count?: number;
}

interface FormState {
  name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  school_id: string;
}

const emptyForm: FormState = {
  name: '', email: '', password: '', phone: '', address: '', school_id: '',
};

export default function ManagerTeachersPage() {
  const navigate        = useNavigate();
  const [searchParams]  = useSearchParams();

  const [items, setItems]   = useState<Teacher[]>([]);
  const [meta, setMeta]     = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);

  const [search,       setSearch]       = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [schoolId,     setSchoolId]     = useState(() => searchParams.get('school_id') ?? '');
  const [page,         setPage]         = useState(1);
  const [perPage,      setPerPage]      = useState(15);
  const selectedSchoolName = searchParams.get('school_name') ?? undefined;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [schools,     setSchools]     = useState<School[]>([]);
  const [viewItem,    setViewItem]    = useState<Teacher | null>(null);

  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdInvite, setCreatedInvite] = useState<{ name: string; code: string } | null>(null);

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const copyInviteForTeacher = async (t: Teacher) => {
    try {
      let code = t.invite_code ?? null;
      if (!code) {
        const res = await managerApi.teachers.ensureInviteLink(t.id);
        code = (res.data as { code: string }).code;
        setItems((prev) => prev.map((row) => (row.id === t.id ? { ...row, invite_code: code } : row)));
        if (viewItem?.id === t.id) setViewItem({ ...viewItem, invite_code: code });
      }
      if (!code) throw new Error('no code');
      await copyTeacherInviteLink(code);
      toast.success(t.invite_code ? 'تم نسخ رابط التسجيل' : 'تم إنشاء الرابط ونسخه');
    } catch (err) {
      console.error(err);
      toast.error('تعذّر نسخ رابط التسجيل');
    }
  };

  // Load filter options once
  useEffect(() => {
    managerApi.departments.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: Department[] } | Department[];
        setDepartments(Array.isArray(payload) ? payload : (payload.data ?? []));
      })
      .catch(() => {});

    managerApi.schools.list({ no_pagination: true })
      .then((r) => {
        const payload = r.data as { data?: School[] } | School[];
        setSchools(Array.isArray(payload) ? payload : (payload.data ?? []));
      })
      .catch(() => {});
  }, []);

  const visibleSchools = departmentId
    ? schools.filter((s) => String(s.department_id) === departmentId)
    : schools;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.teachers.list({
        page,
        per_page:      perPage,
        search:        search      || undefined,
        department_id: departmentId || undefined,
        school_id:     schoolId    || undefined,
      });
      const payload = res.data as { data: Teacher[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الميسرين');
    } finally { setLoading(false); }
  }, [page, perPage, search, departmentId, schoolId]);

  useEffect(() => { load(); }, [load]);

  const resetPage = () => setPage(1);

  const openCreate = () => {
    setForm({
      ...emptyForm,
      // Prefill school from the active list filter when present.
      school_id: schoolId || '',
    });
    setFieldErrors({});
    setCreating(true);
  };

  const submitCreate = async () => {
    setSaving(true);
    try {
      const res = await managerApi.teachers.create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || null,
        address: form.address.trim(),
        school_id: form.school_id ? Number(form.school_id) : null,
      });
      const created = res.data as unknown as Teacher;
      toast.success('تمت إضافة الميسر');
      setCreating(false);
      if (created.invite_code) {
        setCreatedInvite({ name: created.name, code: created.invite_code });
      }
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الميسر');
    } finally {
      setSaving(false);
    }
  };

  const totalTeachers = meta?.total ?? items.length;

  return (
    <ManagerLayout title="الميسرون">
      <div className="space-y-4">

        {/* Stats + add */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
            <Users className="h-4 w-4" />
            <span>إجمالي الميسرين: <strong className="text-foreground">{totalTeachers}</strong></span>
            {schoolId && selectedSchoolName && (
              <Badge variant="outline" className="mr-2">مدرسة: {selectedSchoolName}</Badge>
            )}
          </div>
          <Button onClick={openCreate} disabled={schools.length === 0}>
            <Plus className="h-4 w-4 ml-2" /> إضافة ميسر
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center" dir="rtl">
          <Input
            placeholder="بحث بالاسم أو البريد..."
            value={search}
            onChange={(e) => { resetPage(); setSearch(e.target.value); }}
            className="max-w-xs"
          />

          <Select value={departmentId} onValueChange={(v) => { resetPage(); setDepartmentId(v === 'all' ? '' : v); setSchoolId(''); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل الإدارات التعليمية" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الإدارات التعليمية</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.name_ar ?? d.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={schoolId} onValueChange={(v) => { resetPage(); setSchoolId(v === 'all' ? '' : v); }}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="كل المدارس" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المدارس</SelectItem>
              {visibleSchools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name_ar ?? s.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {(search || departmentId || schoolId) && (
            <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setDepartmentId(''); setSchoolId(''); resetPage(); }}>
              مسح الفلاتر
            </Button>
          )}
        </div>

        {/* Table */}
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الاسم</TableHead>
                <TableHead className="text-right">البريد الإلكتروني</TableHead>
                <TableHead className="text-right">الإدارة التعليمية</TableHead>
                <TableHead className="text-right">المدرسة</TableHead>
                <TableHead className="text-right">الطلاب</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7}><Skeleton className="h-6 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا يوجد ميسرون</TableCell>
                </TableRow>
              ) : (
                items.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-right font-medium">{t.name}</TableCell>
                    <TableCell className="text-right">{t.email}</TableCell>
                    <TableCell className="text-right">{t.school?.department?.name_ar ?? t.school?.department?.name_en ?? '—'}</TableCell>
                    <TableCell className="text-right">{t.school?.name_ar ?? t.school?.name_en ?? '—'}</TableCell>
                    <TableCell className="text-right">{t.students_count ?? 0}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={t.is_active ? 'default' : 'secondary'}>
                        {t.is_active ? 'نشط' : 'غير نشط'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-left">
                      <div className="flex flex-wrap gap-1 justify-end">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(t)} title="التفاصيل">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={t.invite_code ? 'نسخ رابط التسجيل' : 'إنشاء ونسخ رابط التسجيل'}
                          onClick={() => void copyInviteForTeacher(t)}
                        >
                          <Link2 className="h-4 w-4 text-primary" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/manager/students?teacher_id=${t.id}&teacher_name=${encodeURIComponent(t.name)}`)}
                        >
                          عرض الطلاب
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={creating} onOpenChange={(o) => !o && setCreating(false)}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>إضافة ميسر</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2 mb-2">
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
                <Label>البريد الإلكتروني</Label>
                <Input
                  type="email"
                  className={cn(fieldErrors.email && 'border-destructive')}
                  value={form.email}
                  onChange={(e) => { clearFieldError('email'); setForm({ ...form, email: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.email} />
              </div>
              <div className="space-y-2">
                <Label>كلمة المرور</Label>
                <Input
                  type="password"
                  className={cn(fieldErrors.password && 'border-destructive')}
                  value={form.password}
                  onChange={(e) => { clearFieldError('password'); setForm({ ...form, password: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.password} />
              </div>
              <div className="space-y-2">
                <Label>المدرسة</Label>
                <Select
                  value={form.school_id}
                  onValueChange={(v) => { clearFieldError('school_id'); setForm({ ...form, school_id: v }); }}
                >
                  <SelectTrigger><SelectValue placeholder="اختر المدرسة" /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name_ar ?? s.name_en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError msg={fieldErrors.school_id} />
              </div>
              <div className="space-y-2">
                <Label>العنوان</Label>
                <Input
                  className={cn(fieldErrors.address && 'border-destructive')}
                  value={form.address}
                  onChange={(e) => { clearFieldError('address'); setForm({ ...form, address: e.target.value }); }}
                  placeholder="العنوان"
                />
                <FieldError msg={fieldErrors.address} />
              </div>
              <div className="space-y-2">
                <Label>الهاتف <span className="text-muted-foreground text-xs">(اختياري)</span></Label>
                <Input
                  className={cn(fieldErrors.phone && 'border-destructive')}
                  value={form.phone}
                  onChange={(e) => { clearFieldError('phone'); setForm({ ...form, phone: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.phone} />
              </div>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : null}
                حفظ
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!createdInvite} onOpenChange={(o) => { if (!o) setCreatedInvite(null); }}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>رابط تسجيل طلاب الميسر</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <p className="text-sm text-muted-foreground">
                تم إنشاء الميسر <span className="font-medium text-foreground">{createdInvite?.name}</span>.
                شارك معه رابط تسجيل الطلاب:
              </p>
              <code dir="ltr" className="block truncate rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                {createdInvite ? teacherInviteUrl(createdInvite.code) : ''}
              </code>
              <Button
                className="w-full"
                onClick={async () => {
                  if (!createdInvite) return;
                  try {
                    await copyTeacherInviteLink(createdInvite.code);
                    toast.success('تم نسخ الرابط');
                  } catch {
                    toast.error('تعذّر النسخ');
                  }
                }}
              >
                <Copy className="ml-2 h-4 w-4" /> نسخ الرابط
              </Button>
              <Button variant="outline" className="w-full" onClick={() => setCreatedInvite(null)}>تم</Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!viewItem} onOpenChange={(o) => !o && setViewItem(null)}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>{viewItem?.name}</DialogTitle></DialogHeader>
            <Tabs defaultValue="profile" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="profile" className="flex-1">الملف الشخصي</TabsTrigger>
                <TabsTrigger value="assignment" className="flex-1">التعيين</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['الاسم', viewItem?.name],
                    ['البريد الإلكتروني', viewItem?.email],
                    ['الحالة', viewItem?.is_active ? 'نشط' : 'غير نشط'],
                    ['عدد الطلاب', viewItem?.students_count ?? 0],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
                {viewItem && (
                  <div className="mt-3 pt-3 border-t space-y-2">
                    <p className="text-muted-foreground text-sm">رابط تسجيل الطلاب</p>
                    {viewItem.invite_code ? (
                      <code dir="ltr" className="block truncate rounded-md border bg-muted/40 px-3 py-2 text-xs">
                        {teacherInviteUrl(viewItem.invite_code)}
                      </code>
                    ) : (
                      <p className="text-xs text-muted-foreground">لا يوجد رابط بعد — اضغط لإنشائه.</p>
                    )}
                    <Button size="sm" variant="outline" onClick={() => void copyInviteForTeacher(viewItem)}>
                      <Copy className="ml-2 h-4 w-4" />
                      {viewItem.invite_code ? 'نسخ الرابط' : 'إنشاء ونسخ الرابط'}
                    </Button>
                  </div>
                )}
              </TabsContent>
              <TabsContent value="assignment">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['الإدارة التعليمية', viewItem?.school?.department?.name_ar ?? viewItem?.school?.department?.name_en],
                    ['المدرسة', viewItem?.school?.name_ar ?? viewItem?.school?.name_en],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>
    </ManagerLayout>
  );
}
