import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, Power, Download, Eye, Upload, FileDown, UserPlus, Mail, KeyRound, Link2, Copy } from 'lucide-react';
import { copyTeacherInviteLink, teacherInviteUrl } from '@/lib/teacher-invite';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { ColumnToggle } from '@/components/admin/TableControls';
import { useColumnVisibility, type ColumnConfig } from '@/hooks/useAdminTable';
import { exportToExcel } from '@/utils/exportExcel';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';

type UserRole = 'manager' | 'teacher' | 'student';

interface Area { id: number; name_ar: string; name_en?: string }
interface Department { id: number; name_ar: string; name_en?: string }
interface School { id: number; name_ar: string; name_en?: string }

interface User {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  role: UserRole;
  invite_code?: string | null;
  area?: Area;
  department?: Department;
  school?: School;
  students_count?: number;
  teachers_count?: number;
  created_at?: string;
  passport?: PassportSummary | null;
}

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
};

interface FormState {
  name: string;
  email: string;
  password: string;
  address: string;
  area_id: number | null;
  department_id: number | null;
  school_id: number | null;
}

const emptyForm: FormState = {
  name: '', email: '', password: '', address: '',
  area_id: null, department_id: null, school_id: null,
};

interface Props { role: UserRole }

type UsersCol = 'name' | 'area' | 'department' | 'school' | 'teachers' | 'students' | 'passport' | 'status' | 'created_at' | 'actions';
const USERS_COLS: Record<UserRole, ColumnConfig<UsersCol>[]> = {
  manager: [
    { key: 'name',       label: 'الاسم',         fixed: true,  defaultVisible: true },
    { key: 'area',       label: 'المنطقة',       fixed: false, defaultVisible: true },
    { key: 'teachers',   label: 'الميسرون',      fixed: false, defaultVisible: true },
    { key: 'students',   label: 'الطلاب',        fixed: false, defaultVisible: true },
    { key: 'status',     label: 'الحالة',        fixed: false, defaultVisible: true },
    { key: 'created_at', label: 'تاريخ الإنشاء', fixed: false, defaultVisible: false },
    { key: 'actions',    label: 'الإجراءات',     fixed: true,  defaultVisible: true },
  ],
  teacher: [
    { key: 'name',       label: 'الاسم',              fixed: true,  defaultVisible: true },
    { key: 'department', label: 'الإدارة التعليمية',  fixed: false, defaultVisible: true },
    { key: 'school',     label: 'المدرسة',            fixed: false, defaultVisible: true },
    { key: 'students',   label: 'الطلاب',             fixed: false, defaultVisible: true },
    { key: 'status',     label: 'الحالة',             fixed: false, defaultVisible: true },
    { key: 'created_at', label: 'تاريخ الإنشاء',      fixed: false, defaultVisible: false },
    { key: 'actions',    label: 'الإجراءات',          fixed: true,  defaultVisible: true },
  ],
  student: [
    { key: 'name',       label: 'الاسم',         fixed: true,  defaultVisible: true },
    { key: 'school',     label: 'المدرسة',       fixed: false, defaultVisible: true },
    { key: 'passport',   label: 'الإنجازات',     fixed: false, defaultVisible: true },
    { key: 'status',     label: 'الحالة',        fixed: false, defaultVisible: true },
    { key: 'created_at', label: 'تاريخ الإنشاء', fixed: false, defaultVisible: false },
    { key: 'actions',    label: 'الإجراءات',     fixed: true,  defaultVisible: true },
  ],
};

const roleLabel = (role: UserRole) => {
  switch (role) {
    case 'manager': return 'المنسقون';
    case 'teacher': return 'الميسرون';
    case 'student': return 'الطلاب';
  }
};

const roleSingular = (role: UserRole) => {
  switch (role) {
    case 'manager': return 'منسق';
    case 'teacher': return 'ميسر';
    case 'student': return 'طالب';
  }
};

const initials = (name: string | null | undefined) =>
  (name ?? '?').split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

export default function AdminUsersPage({ role }: Props) {
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(USERS_COLS[role], `admin-users-${role}-cols`);
  const [items, setItems] = useState<User[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterAreaId, setFilterAreaId] = useState<number | null>(null);
  const [filterSchoolId, setFilterSchoolId] = useState<number | null>(null);
  const [filterActive, setFilterActive] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [view, setView] = useState<'table' | 'grid'>('table');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sendingEmail, setSendingEmail] = useState(false);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [viewItem, setViewItem] = useState<User | null>(null);

  const [pwTarget, setPwTarget] = useState<User | null>(null);
  const [pwForm, setPwForm] = useState({ password: '', password_confirmation: '', notify: false });
  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const [pwSaving, setPwSaving] = useState(false);

  const [importOpen,      setImportOpen]      = useState(false);
  const [importDeptId,    setImportDeptId]    = useState<number | null>(null);
  const [importSchoolId,  setImportSchoolId]  = useState<number | null>(null);
  const [importFile,      setImportFile]      = useState<File | null>(null);
  const [importing,       setImporting]       = useState(false);
  const [importResult,    setImportResult]    = useState<{ imported: number; errors: { row: number; message: string }[] } | null>(null);
  const [allDepartments,  setAllDepartments]  = useState<Department[]>([]);
  const [importSchools,   setImportSchools]   = useState<School[]>([]);
  const [downloadingTpl,  setDownloadingTpl]  = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{ name: string; code: string } | null>(null);

  const label = roleLabel(role);
  const singular = roleSingular(role);

  const load = useCallback(async () => {
    setLoading(true);
    // Rows are about to change (page / search / filter / role / perPage) —
    // a selection of ids that are no longer on screen would be invisible.
    setSelected(new Set());
    try {
      const params: Record<string, unknown> = { role, page, search, per_page: perPage };
      if (filterAreaId) params.area_id = filterAreaId;
      if (filterSchoolId) params.school_id = filterSchoolId;
      if (filterActive !== 'all') params.is_active = filterActive === 'active' ? 1 : 0;
      const res = await adminApi.users.list(params);
      const payload = res.data as unknown as { data: User[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error(`فشل تحميل ${label}`);
    } finally { setLoading(false); }
  }, [role, page, search, perPage, filterAreaId, filterSchoolId, filterActive, label]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    // areas needed for all roles (area_id is required by backend for everyone)
    adminApi.areas.list({ per_page: 100 })
      .then((r) => setAreas(((r.data as unknown as { data: Area[] }).data) ?? []))
      .catch((e) => console.error(e));
    if (role === 'teacher' || role === 'student') {
      adminApi.schools.list({ per_page: 500 })
        .then((r) => setSchools(((r.data as unknown as { data: School[] }).data) ?? []))
        .catch((e) => console.error(e));
    }
  }, [role]);

  useEffect(() => {
    // departments needed for teacher + student when area is selected
    if ((role !== 'teacher' && role !== 'student') || !form.area_id) { setDepartments([]); return; }
    adminApi.departments.list({ area_id: form.area_id, per_page: 100 })
      .then((r) => setDepartments(((r.data as unknown as { data: Department[] }).data) ?? []))
      .catch((e) => console.error(e));
  }, [role, form.area_id]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (u: User) => {
    setForm({
      name: u.name, email: u.email, password: '',
      address: (u as User & { address?: string }).address ?? '',
      area_id: u.area?.id ?? null,
      department_id: u.department?.id ?? null,
      school_id: u.school?.id ?? null,
    });
    setFieldErrors({});
    setEditing(u);
  };

  const copyInviteForUser = async (u: User) => {
    try {
      let code = u.invite_code ?? null;
      if (!code) {
        const res = await adminApi.users.ensureInviteLink(u.id);
        code = (res.data as { code: string }).code;
        setItems((prev) => prev.map((row) => (row.id === u.id ? { ...row, invite_code: code } : row)));
        if (viewItem?.id === u.id) setViewItem({ ...viewItem, invite_code: code });
      }
      if (!code) throw new Error('no code');
      await copyTeacherInviteLink(code);
      toast.success(u.invite_code ? 'تم نسخ رابط التسجيل' : 'تم إنشاء الرابط ونسخه');
    } catch (err) {
      console.error(err);
      toast.error('تعذّر نسخ رابط التسجيل');
    }
  };

  const submitCreate = async () => {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name, email: form.email, password: form.password, role,
      };
      if (form.address) payload.address = form.address;
      if (form.area_id) payload.area_id = form.area_id;
      if (form.department_id) payload.department_id = form.department_id;
      if (form.school_id) payload.school_id = form.school_id;
      const res = await adminApi.users.create(payload);
      const created = res.data as unknown as User;
      toast.success(`تمت إضافة ${singular}`);
      setCreating(false);
      if (role === 'teacher' && created.invite_code) {
        setCreatedInvite({ name: created.name, code: created.invite_code });
      }
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, `فشل إضافة ${singular}`);
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { name: form.name, email: form.email };
      if (form.password) payload.password = form.password;
      if (form.address) payload.address = form.address;
      if (form.area_id) payload.area_id = form.area_id;
      if (form.department_id) payload.department_id = form.department_id;
      if (form.school_id) payload.school_id = form.school_id;
      await adminApi.users.update(editing.id, payload);
      toast.success(`تم تحديث ${singular}`);
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, `فشل تحديث ${singular}`);
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.users.remove(deleteId);
      toast.success(`تم حذف ${singular}`);
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    } finally { setDeleting(false); }
  };

  const toggleActive = async (u: User) => {
    try {
      if (u.is_active) {
        await adminApi.users.deactivate(u.id);
      } else {
        await adminApi.users.activate(u.id);
      }
      toast.success('تم تحديث الحالة');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل تحديث الحالة');
    }
  };

  useEffect(() => {
    if (!importOpen || role === 'manager') return;
    adminApi.departments.list({ per_page: 500 })
      .then((r) => setAllDepartments(((r.data as unknown as { data: Department[] }).data) ?? []))
      .catch(() => {});
  }, [importOpen, role]);

  useEffect(() => {
    if (!importDeptId) { setImportSchools([]); return; }
    adminApi.schools.list({ department_id: importDeptId, per_page: 500 })
      .then((r) => setImportSchools(((r.data as unknown as { data: School[] }).data) ?? []))
      .catch(() => {});
  }, [importDeptId]);

  const handleDownloadTemplate = async () => {
    setDownloadingTpl(true);
    try {
      const { blob, filename } = await adminApi.importUsers.template(role);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('فشل تحميل النموذج');
    } finally {
      setDownloadingTpl(false);
    }
  };

  const handleImport = async () => {
    if (!importFile) { toast.error('الرجاء اختيار ملف'); return; }
    if ((role === 'teacher' || role === 'student') && !importDeptId) {
      toast.error('الرجاء اختيار الإدارة التعليمية'); return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('role', role);
      if (importDeptId) fd.append('department_id', String(importDeptId));
      if (importSchoolId) fd.append('school_id', String(importSchoolId));
      const result = await adminApi.importUsers.upload(fd);
      setImportResult(result);
      if (result.imported > 0) toast.success(`تم استيراد ${result.imported} سجل بنجاح`);
    } catch {
      toast.error('فشل الاستيراد');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      items.map((u) => ({
        ...u,
        area_name: u.area?.name_ar ?? '',
        dept_name: u.department?.name_ar ?? '',
        school_name: u.school?.name_ar ?? '',
        status: u.is_active ? 'نشط' : 'غير نشط',
      })) as unknown as Record<string, unknown>[],
      [
        { key: 'name', header: 'الاسم' },
        { key: 'email', header: 'البريد الإلكتروني' },
        { key: 'area_name', header: 'المنطقة' },
        { key: 'dept_name', header: 'الإدارة التعليمية' },
        { key: 'school_name', header: 'المدرسة' },
        { key: 'status', header: 'الحالة' },
      ],
      label,
    );
  };

  const autoAssign = async (u: User) => {
    try {
      const res = await adminApi.users.autoAssignStudents(u.id);
      const { assigned, total } = res.data as unknown as { assigned: number; total: number };
      if (assigned === 0) {
        toast.error('لا يوجد طلاب غير معيّنين في نفس الإدارة أو وصل الميسر للحد الأقصى');
      } else {
        toast.success(`تم تعيين ${assigned} طالب — الإجمالي: ${total}`);
        await load();
      }
    } catch (err) {
      console.error(err);
      handleFormError(err, () => {}, 'فشل تعيين الطلاب');
    }
  };

  const toggleSelect = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const selectableItems = items.filter((u) => !!u.email);
  const allSelected = selectableItems.length > 0 && selectableItems.every((u) => selected.has(u.id));
  const someSelected = selected.size > 0 && !allSelected;
  const toggleSelectAll = () =>
    setSelected((prev) => (prev.size === selectableItems.length ? new Set() : new Set(selectableItems.map((u) => u.id))));

  const headerState = useMemo<boolean | 'indeterminate'>(
    () => (allSelected ? true : someSelected ? 'indeterminate' : false),
    [allSelected, someSelected],
  );

  const sendWelcome = async (u: User) => {
    try {
      const res = await adminApi.users.sendEmail(u.id);
      const { sent } = res.data as unknown as { sent: boolean };
      if (sent) toast.success('تم إرسال البريد');
      else toast.error('تعذر إرسال البريد');
    } catch (err) {
      console.error(err);
      handleFormError(err, () => {}, 'تعذر إرسال البريد');
    }
  };

  const sendBulk = async () => {
    if (selected.size === 0) return;
    setSendingEmail(true);
    try {
      const res = await adminApi.users.sendEmailsBulk(Array.from(selected));
      const { sent } = res.data as unknown as { sent: number };
      toast.success(`تم إرسال ${sent} بريد`);
      setSelected(new Set());
    } catch (err) {
      console.error(err);
      handleFormError(err, () => {}, 'تعذر إرسال البريد');
    } finally { setSendingEmail(false); }
  };

  const clearPwFieldError = (field: string) =>
    setPwFieldErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const openPw = (u: User) => {
    setPwForm({ password: '', password_confirmation: '', notify: false });
    setPwFieldErrors({});
    setPwTarget(u);
  };

  const submitPw = async () => {
    if (!pwTarget) return;
    if (pwForm.password !== pwForm.password_confirmation) {
      setPwFieldErrors({ password_confirmation: 'كلمتا المرور غير متطابقتين' });
      return;
    }
    setPwSaving(true);
    try {
      await adminApi.users.setPassword(pwTarget.id, pwForm);
      toast.success('تم تغيير كلمة المرور');
      setPwTarget(null);
    } catch (err) {
      console.error(err);
      handleFormError(err, setPwFieldErrors, 'فشل تغيير كلمة المرور');
    } finally { setPwSaving(false); }
  };

  const ActionMenu = ({ u }: { u: User }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => setViewItem(u)}>
          <Eye className="ml-2 h-4 w-4" /> عرض التفاصيل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => toggleActive(u)}>
          <Power className={`ml-2 h-4 w-4 ${u.is_active ? 'text-destructive' : 'text-green-600'}`} />
          {u.is_active ? 'تعطيل' : 'تفعيل'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openEdit(u)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openPw(u)}>
          <KeyRound className="ml-2 h-4 w-4" /> تغيير كلمة المرور
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!u.email} onClick={() => sendWelcome(u)}>
          <Mail className="ml-2 h-4 w-4" /> إرسال بريد ترحيبي
        </DropdownMenuItem>
        {role === 'teacher' && (
          <>
            <DropdownMenuItem onClick={() => void copyInviteForUser(u)}>
              <Link2 className="ml-2 h-4 w-4 text-primary" />
              {u.invite_code ? 'نسخ رابط تسجيل الطلاب' : 'إنشاء ونسخ رابط التسجيل'}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => autoAssign(u)}>
              <UserPlus className="ml-2 h-4 w-4 text-blue-600" /> تعيين طلاب تلقائياً
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(u.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const clearFieldError = (field: string) =>
    setFieldErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const FormBody = ({ isEdit = false }: { isEdit?: boolean }) => (
    <div className="space-y-4 mt-4 mb-4">
      <div className="space-y-2">
        <Label>الاسم</Label>
        <Input className={cn(fieldErrors.name && 'border-destructive')} value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); clearFieldError('name'); }} />
        <FieldError msg={fieldErrors.name} />
      </div>
      <div className="space-y-2">
        <Label>البريد الإلكتروني</Label>
        <Input type="email" className={cn(fieldErrors.email && 'border-destructive')} value={form.email}
          onChange={(e) => { setForm({ ...form, email: e.target.value }); clearFieldError('email'); }} />
        <FieldError msg={fieldErrors.email} />
      </div>
      <div className="space-y-2">
        <Label>{isEdit ? 'كلمة المرور (اتركها فارغة للإبقاء على الحالية)' : 'كلمة المرور'}</Label>
        <Input type="password" className={cn(fieldErrors.password && 'border-destructive')} value={form.password}
          onChange={(e) => { setForm({ ...form, password: e.target.value }); clearFieldError('password'); }}
          placeholder={isEdit ? 'اتركها فارغة للإبقاء على الحالية' : ''} />
        <FieldError msg={fieldErrors.password} />
      </div>

      {/* المنطقة — required for all roles */}
      <div className="space-y-2">
        <Label>المنطقة</Label>
        <Select
          value={form.area_id ? String(form.area_id) : ''}
          onValueChange={(v) => { setForm({ ...form, area_id: Number(v), department_id: null }); clearFieldError('area_id'); }}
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

      {/* الإدارة التعليمية — teachers + students */}
      {(role === 'teacher' || role === 'student') && (
        <div className="space-y-2">
          <Label>الإدارة التعليمية</Label>
          <Select
            value={form.department_id ? String(form.department_id) : ''}
            onValueChange={(v) => { setForm({ ...form, department_id: Number(v) }); clearFieldError('department_id'); }}
            disabled={!form.area_id}
          >
            <SelectTrigger>
              <SelectValue placeholder={form.area_id ? 'اختر الإدارة التعليمية' : 'اختر المنطقة أولاً'} />
            </SelectTrigger>
            <SelectContent>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>{d.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.department_id} />
        </div>
      )}

      {/* المدرسة — teachers + students */}
      {(role === 'teacher' || role === 'student') && (
        <div className="space-y-2">
          <Label>المدرسة</Label>
          <Select
            value={form.school_id ? String(form.school_id) : ''}
            onValueChange={(v) => { setForm({ ...form, school_id: Number(v) }); clearFieldError('school_id'); }}
          >
            <SelectTrigger><SelectValue placeholder="اختر المدرسة" /></SelectTrigger>
            <SelectContent>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError msg={fieldErrors.school_id} />
        </div>
      )}

      {/* العنوان — teachers + students */}
      {(role === 'teacher' || role === 'student') && (
        <div className="space-y-2">
          <Label>العنوان</Label>
          <Input value={form.address}
            onChange={(e) => { setForm({ ...form, address: e.target.value }); clearFieldError('address'); }}
            placeholder="العنوان" />
          <FieldError msg={fieldErrors.address} />
        </div>
      )}
    </div>
  );

  return (
    <AdminLayout title={label}>
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input placeholder={`بحث في ${label}...`} value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              className="w-full sm:w-72" />
            {(role === 'manager' || role === 'teacher') && (
              <Select
                value={filterAreaId ? String(filterAreaId) : 'all'}
                onValueChange={(v) => { setPage(1); setFilterAreaId(v === 'all' ? null : Number(v)); }}
              >
                <SelectTrigger className="flex-1 sm:flex-none sm:w-36"><SelectValue placeholder="كل المناطق" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل المناطق</SelectItem>
                  {areas.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>{a.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {role === 'student' && (
              <Select
                value={filterSchoolId ? String(filterSchoolId) : 'all'}
                onValueChange={(v) => { setPage(1); setFilterSchoolId(v === 'all' ? null : Number(v)); }}
              >
                <SelectTrigger className="flex-1 sm:flex-none sm:w-36"><SelectValue placeholder="كل المدارس" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل المدارس</SelectItem>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select
              value={filterActive}
              onValueChange={(v) => { setPage(1); setFilterActive(v); }}
            >
              <SelectTrigger className="flex-1 sm:flex-none sm:w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="inactive">غير نشط</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Wraps rather than `shrink-0`: six actions cannot fit one row on a
              tablet, and the page's own `overflow-x-hidden` would have clipped the
              overflow away instead of scrolling it. */}
          <div className="flex flex-wrap items-center gap-2">
            {view === 'table' && selected.size > 0 && (
              <Button variant="outline" onClick={sendBulk} disabled={sendingEmail}>
                <Mail className="ml-2 h-4 w-4" />
                {sendingEmail ? 'جارٍ الإرسال...' : `إرسال بريد للمحددين (${selected.size})`}
              </Button>
            )}
            <Button variant="outline" onClick={handleExport}>
              <Download className="ml-2 h-4 w-4" /> تصدير Excel
            </Button>
            <Button variant="outline" onClick={handleDownloadTemplate} disabled={downloadingTpl}>
              <FileDown className="ml-2 h-4 w-4" /> {downloadingTpl ? 'جارٍ التحميل...' : 'تحميل النموذج'}
            </Button>
            <Button variant="outline" onClick={() => { setImportOpen(true); setImportResult(null); setImportFile(null); setImportDeptId(null); setImportSchoolId(null); }}>
              <Upload className="ml-2 h-4 w-4" /> استيراد Excel
            </Button>
            {view === 'table' && <ColumnToggle columns={USERS_COLS[role]} visibleColumns={visibleColumns} onToggle={toggleColumn} />}
            <ViewToggle view={view} onChange={setView} />
            <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة</Button>
          </div>
        </div>

        {/* Grid view */}
        {view === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <Card key={i}><CardContent className="pt-6"><Skeleton className="h-24 w-full" /></CardContent></Card>
              ))
            ) : items.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">لا يوجد {label}</p>
            ) : (
              items.map((u) => (
                <Card key={u.id}>
                  <CardHeader className="flex flex-row-reverse items-center justify-between pb-2">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {initials(u.name)}
                      </AvatarFallback>
                    </Avatar>
                    <ActionMenu u={u} />
                  </CardHeader>
                  <CardContent className="text-right">
                    <p className="font-semibold">{u.name}</p>
                    <p className="text-xs text-muted-foreground pt-2mt-0.5" dir="ltr">{u.email}</p>
                    <div className="flex gap-2 mt-3 justify-end flex-wrap">
                      <Badge variant={u.is_active ? 'default' : 'secondary'}>
                        {u.is_active ? 'نشط' : 'غير نشط'}
                      </Badge>
                      {u.area && <Badge variant="outline">{u.area.name_ar}</Badge>}
                      {u.school && <Badge variant="outline">{u.school.name_ar}</Badge>}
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
                  {/* Always visible — deliberately outside the USERS_COLS/ColumnToggle system */}
                  <TableHead className="w-10 pr-4">
                    <Checkbox
                      checked={headerState}
                      onCheckedChange={toggleSelectAll}
                      aria-label="تحديد الكل"
                    />
                  </TableHead>
                  <TableHead className="text-right">الاسم</TableHead>
                  {role === 'manager' && <TableHead className={cn(!isVisible('area') ? 'hidden' : 'hidden sm:table-cell text-right')}>المنطقة</TableHead>}
                  {role === 'manager' && <TableHead className={cn(!isVisible('teachers') ? 'hidden' : 'hidden sm:table-cell text-right')}>الميسرون</TableHead>}
                  {role === 'manager' && <TableHead className={cn(!isVisible('students') ? 'hidden' : 'hidden sm:table-cell text-right')}>الطلاب</TableHead>}
                  {role === 'teacher' && <TableHead className={cn(!isVisible('department') ? 'hidden' : 'hidden sm:table-cell text-right')}>الإدارة التعليمية</TableHead>}
                  {(role === 'teacher' || role === 'student') && <TableHead className={cn(!isVisible('school') ? 'hidden' : 'hidden sm:table-cell text-right')}>المدرسة</TableHead>}
                  {role === 'teacher' && <TableHead className={cn(!isVisible('students') ? 'hidden' : 'hidden sm:table-cell text-right')}>الطلاب</TableHead>}
                  {role === 'student' && <TableHead className={cn('text-right', !isVisible('passport') && 'hidden')}>الإنجازات</TableHead>}
                  <TableHead className={cn('text-right', !isVisible('status') && 'hidden')}>الحالة</TableHead>
                  <TableHead className={cn('text-right', !isVisible('created_at') && 'hidden')}>تاريخ الإنشاء</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <AdminShimmer cols={role === 'student' ? 6 : 7} rows={4} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={role === 'student' ? 6 : 7} className="text-center text-muted-foreground py-8">
                      لا يوجد {label}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((u, idx) => (
                    <TableRow key={u.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                      <TableCell className="pr-4">
                        <Checkbox
                          checked={selected.has(u.id)}
                          disabled={!u.email}
                          onCheckedChange={() => toggleSelect(u.id)}
                          aria-label={`تحديد ${u.name}`}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <div dir="rtl" className="flex items-center gap-2">
                          <Avatar className="h-7 w-7">
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {initials(u.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium">{u.name}</p>
                            <p className="text-xs text-muted-foreground pt-2" dir="ltr">{u.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      {role === 'manager' && (
                        <TableCell className={cn(!isVisible('area') ? 'hidden' : 'hidden sm:table-cell text-right')}>{u.area?.name_ar ?? '—'}</TableCell>
                      )}
                      {role === 'manager' && (
                        <TableCell className={cn(!isVisible('teachers') ? 'hidden' : 'hidden sm:table-cell text-right')}>
                          <Badge variant={Number(u.teachers_count) > 0 ? 'default' : 'secondary'}>
                            <span dir="ltr">{u.teachers_count ?? 0}</span>
                          </Badge>
                        </TableCell>
                      )}
                      {role === 'manager' && (
                        <TableCell className={cn(!isVisible('students') ? 'hidden' : 'hidden sm:table-cell text-right')}>
                          <Badge variant={Number(u.students_count) > 0 ? 'default' : 'secondary'}>
                            <span dir="ltr">{u.students_count ?? 0}</span>
                          </Badge>
                        </TableCell>
                      )}
                      {role === 'teacher' && (
                        <TableCell className={cn(!isVisible('department') ? 'hidden' : 'hidden sm:table-cell text-right')}>{u.department?.name_ar ?? '—'}</TableCell>
                      )}
                      {(role === 'teacher' || role === 'student') && (
                        <TableCell className={cn(!isVisible('school') ? 'hidden' : 'hidden sm:table-cell text-right')}>{u.school?.name_ar ?? '—'}</TableCell>
                      )}
                      {role === 'teacher' && (
                        <TableCell className={cn(!isVisible('students') ? 'hidden' : 'hidden sm:table-cell text-right')}>
                          <Badge variant={Number(u.students_count) > 0 ? 'default' : 'secondary'}>
                            <span dir="ltr">{u.students_count ?? 0}</span>
                          </Badge>
                        </TableCell>
                      )}
                      {role === 'student' && (
                        <TableCell className={cn('text-right', !isVisible('passport') && 'hidden')}>
                          <PassportBadge passport={u.passport} size="sm" studentName={u.name} />
                        </TableCell>
                      )}
                      <TableCell className={cn('text-right', !isVisible('status') && 'hidden')}>
                        <Badge variant={u.is_active ? 'default' : 'secondary'}>
                          {u.is_active ? 'نشط' : 'غير نشط'}
                        </Badge>
                      </TableCell>
                      <TableCell className={cn('text-right text-xs text-muted-foreground', !isVisible('created_at') && 'hidden')} dir="ltr">{fmtDate(u.created_at)}</TableCell>
                      <TableCell className="text-right"><ActionMenu u={u} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </AdminTableShell>
        )}

        <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>إضافة {singular}</DialogTitle></DialogHeader>
            {FormBody({})}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>تعديل {singular}</DialogTitle></DialogHeader>
            {FormBody({ isEdit: true })}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!pwTarget} onOpenChange={(o) => { if (!o) { setPwTarget(null); setPwFieldErrors({}); } }}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>تغيير كلمة المرور — {pwTarget?.name}</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-4 mb-4">
              <div className="space-y-2">
                <Label>كلمة المرور الجديدة</Label>
                <Input type="password" autoComplete="new-password"
                  className={cn(pwFieldErrors.password && 'border-destructive')}
                  value={pwForm.password}
                  onChange={(e) => { clearPwFieldError('password'); setPwForm({ ...pwForm, password: e.target.value }); }} />
                <FieldError msg={pwFieldErrors.password} />
              </div>
              <div className="space-y-2">
                <Label>تأكيد كلمة المرور</Label>
                <Input type="password" autoComplete="new-password"
                  className={cn(pwFieldErrors.password_confirmation && 'border-destructive')}
                  value={pwForm.password_confirmation}
                  onChange={(e) => { clearPwFieldError('password_confirmation'); setPwForm({ ...pwForm, password_confirmation: e.target.value }); }} />
                <FieldError msg={pwFieldErrors.password_confirmation} />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="pw-notify"
                  checked={pwForm.notify}
                  disabled={!pwTarget?.email}
                  onCheckedChange={(v) => setPwForm({ ...pwForm, notify: !!v })}
                />
                <Label htmlFor="pw-notify" className="cursor-pointer font-normal">
                  إرسال كلمة المرور بالبريد للمستخدم
                </Label>
              </div>
              <Button onClick={submitPw} disabled={pwSaving} className="w-full mt-2">
                {pwSaving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف {singular}؟</AlertDialogTitle>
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
                    ['الدور', roleSingular(viewItem?.role ?? role)],
                    ['الحالة', viewItem?.is_active ? 'نشط' : 'غير نشط'],
                  ].map(([label, value]) => (
                    <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium">{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
                {role === 'teacher' && viewItem && (
                  <div className="mt-3 pt-3 border-t space-y-2">
                    <p className="text-muted-foreground text-sm">رابط تسجيل الطلاب</p>
                    {viewItem.invite_code ? (
                      <code dir="ltr" className="block truncate rounded-md border bg-muted/40 px-3 py-2 text-xs">
                        {teacherInviteUrl(viewItem.invite_code)}
                      </code>
                    ) : (
                      <p className="text-xs text-muted-foreground">لا يوجد رابط بعد — أنشئه من القائمة.</p>
                    )}
                    <Button size="sm" variant="outline" onClick={() => void copyInviteForUser(viewItem)}>
                      <Copy className="ml-2 h-4 w-4" />
                      {viewItem.invite_code ? 'نسخ الرابط' : 'إنشاء ونسخ الرابط'}
                    </Button>
                  </div>
                )}
                {viewItem?.passport?.has_passport && (
                  <div className="mt-3 pt-3 border-t">
                    <p className="text-muted-foreground text-sm mb-2">الإنجازات</p>
                    <PassportBadge passport={viewItem.passport} size="lg" studentName={viewItem.name} />
                  </div>
                )}
              </TabsContent>
              <TabsContent value="assignment">
                <div className="divide-y text-sm mt-2">
                  {[
                    ['المنطقة', viewItem?.area?.name_ar],
                    ['الإدارة التعليمية', viewItem?.department?.name_ar],
                    ['المدرسة', viewItem?.school?.name_ar],
                  ].filter(([, v]) => v != null).map(([label, value]) => (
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

        {/* Import Dialog */}
        <Dialog open={importOpen} onOpenChange={(o) => { if (!o) { setImportOpen(false); if (importResult?.imported) load(); } }}>
          <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>استيراد {label} من Excel</DialogTitle></DialogHeader>
            {importResult ? (
              <div className="space-y-4 mt-4 mb-4">
                <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-green-800 text-sm font-medium">
                  تم استيراد {importResult.imported} سجل بنجاح
                </div>
                {importResult.errors.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-destructive">أخطاء ({importResult.errors.length})</p>
                    <div className="rounded-lg border overflow-hidden max-h-60 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50">
                          <tr>
                            <th className="px-3 py-2 text-right font-medium">الصف</th>
                            <th className="px-3 py-2 text-right font-medium">السبب</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importResult.errors.map((e) => (
                            <tr key={e.row} className="border-t">
                              <td className="px-3 py-2">{e.row}</td>
                              <td className="px-3 py-2 text-destructive">{e.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <Button className="w-full" onClick={() => { setImportOpen(false); if (importResult.imported) load(); }}>
                  إغلاق وتحديث
                </Button>
              </div>
            ) : (
              <div className="space-y-4 mt-4 mb-4">
                {(role === 'teacher' || role === 'student') && (
                  <>
                    <div className="space-y-2">
                      <Label>الإدارة التعليمية <span className="text-destructive">*</span></Label>
                      <Select
                        value={importDeptId ? String(importDeptId) : ''}
                        onValueChange={(v) => { setImportDeptId(Number(v)); setImportSchoolId(null); }}
                      >
                        <SelectTrigger><SelectValue placeholder="اختر الإدارة التعليمية" /></SelectTrigger>
                        <SelectContent>
                          {allDepartments.map((d) => (
                            <SelectItem key={d.id} value={String(d.id)}>{d.name_ar}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>المدرسة (اختياري)</Label>
                      <Select
                        value={importSchoolId ? String(importSchoolId) : ''}
                        onValueChange={(v) => setImportSchoolId(Number(v))}
                        disabled={!importDeptId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={importDeptId ? 'اختر المدرسة' : 'اختر الإدارة أولاً'} />
                        </SelectTrigger>
                        <SelectContent>
                          {importSchools.map((s) => (
                            <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
                <div className="space-y-2">
                  <Label>ملف Excel</Label>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="block w-full text-sm file:ml-3 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground cursor-pointer"
                    onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                  />
                  <p className="text-xs text-muted-foreground pt-2">يُقبل: xlsx, xls — كلمة المرور الافتراضية: Welcome@2025</p>
                </div>
                <Button onClick={handleImport} disabled={importing || !importFile} className="w-full">
                  {importing ? 'جارٍ الاستيراد...' : 'استيراد'}
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
