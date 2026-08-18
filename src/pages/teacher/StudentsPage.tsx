import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Eye, Plus, Loader2, Copy, Check, FileDown, Upload, MessageCircle } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import type { PaginatedMeta } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';
import { PassportBadge, type PassportSummary } from '@/components/shared/PassportBadge';

interface Student {
  id: number;
  name: string;
  email: string;
  school?: { name_ar?: string; name_en?: string };
  area?: { name_ar?: string; name_en?: string };
  completion_percent?: number;
  passport?: (PassportSummary & { future_path?: string | null; role?: string | null }) | null;
}

interface FormState {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  phone: string;
}

const emptyForm: FormState = {
  name: '', email: '', password: '', password_confirmation: '', phone: '',
};

export default function TeacherStudentsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Student[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [viewItem, setViewItem] = useState<Student | null>(null);

  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [importResult, setImportResult] = useState<{
    imported: number;
    errors: { row: number; message: string }[];
  } | null>(null);

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await teacherApi.students.list({ page, search, per_page: perPage });
      const payload = res.data as unknown as { data: Student[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الطلاب');
    } finally { setLoading(false); }
  }, [page, search, perPage]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setCreating(true);
  };

  const submitCreate = async () => {
    setSaving(true);
    try {
      await teacherApi.students.create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        password_confirmation: form.password_confirmation,
        phone: form.phone.trim() || null,
      });
      setCreatedCreds({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      setCreating(false);
      toast.success('تم إنشاء حساب الطالب');
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الطالب');
    } finally {
      setSaving(false);
    }
  };

  const copyCreds = async () => {
    if (!createdCreds) return;
    const text = `الاسم: ${createdCreds.name}\nالبريد: ${createdCreds.email}\nكلمة المرور: ${createdCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('تم نسخ بيانات الدخول');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('تعذر النسخ');
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTpl(true);
    try {
      const { blob, filename } = await teacherApi.students.importTemplate();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || 'نموذج-الطلاب.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل النموذج');
    } finally {
      setDownloadingTpl(false);
    }
  };

  const openImport = () => {
    setImportOpen(true);
    setImportResult(null);
    setImportFile(null);
  };

  const handleImport = async () => {
    if (!importFile) {
      toast.error('الرجاء اختيار ملف');
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const result = await teacherApi.students.importUpload(fd);
      setImportResult(result);
      if (result.imported > 0) {
        toast.success(`تم استيراد ${result.imported} طالب بنجاح`);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'فشل الاستيراد');
    } finally {
      setImporting(false);
    }
  };

  return (
    <TeacherLayout title="طلابي">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <Input
            placeholder="بحث عن طالب..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            className="w-full sm:max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handleDownloadTemplate} disabled={downloadingTpl}>
              <FileDown className="h-4 w-4 ml-2" />
              {downloadingTpl ? 'جارٍ التحميل...' : 'تحميل النموذج'}
            </Button>
            <Button variant="outline" onClick={openImport}>
              <Upload className="h-4 w-4 ml-2" /> استيراد Excel
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4 ml-2" /> إضافة طالب
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الاسم</TableHead>
                <TableHead>البريد الإلكتروني</TableHead>
                <TableHead>المدرسة</TableHead>
                <TableHead>المنطقة</TableHead>
                <TableHead>المسار</TableHead>
                <TableHead>الدور</TableHead>
                <TableHead>الإنجازات</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">لا يوجد طلاب</TableCell></TableRow>
              ) : (
                items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <button
                        onClick={() => navigate(`/teacher/students/${s.id}`)}
                        className="font-medium text-primary hover:underline text-right"
                      >
                        {s.name}
                      </button>
                    </TableCell>
                    <TableCell>{s.email}</TableCell>
                    <TableCell>{s.school?.name_ar ?? s.school?.name_en ?? '—'}</TableCell>
                    <TableCell>{s.area?.name_ar ?? s.area?.name_en ?? '—'}</TableCell>
                    <TableCell>{s.passport?.future_path ?? '—'}</TableCell>
                    <TableCell>{s.passport?.role ?? '—'}</TableCell>
                    <TableCell><PassportBadge passport={s.passport} size="sm" studentName={s.name} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(s)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline"
                          onClick={() => navigate(`/teacher/messages?student=${s.id}`)}>
                          <MessageCircle className="h-4 w-4 mr-1" /> مراسلة
                        </Button>
                        <Button size="sm" variant="outline"
                          onClick={() => navigate(`/teacher/journey?student=${s.id}`)}>
                          <ClipboardList className="h-4 w-4 mr-1" /> الرحلة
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
            <DialogHeader><DialogTitle>إضافة طالب</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2 mb-2">
              <p className="text-xs text-muted-foreground leading-relaxed">
                أنشئ حساب الطالب بكلمة مرور، ثم أرسل له البريد وكلمة المرور ليدخل إلى المنصة.
                المدرسة والمنطقة تُؤخذان من حسابك تلقائياً.
              </p>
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
                <Label>تأكيد كلمة المرور</Label>
                <Input
                  type="password"
                  className={cn(fieldErrors.password_confirmation && 'border-destructive')}
                  value={form.password_confirmation}
                  onChange={(e) => { clearFieldError('password_confirmation'); setForm({ ...form, password_confirmation: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.password_confirmation} />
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
                إنشاء الحساب
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!createdCreds} onOpenChange={(o) => { if (!o) { setCreatedCreds(null); setCopied(false); } }}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>بيانات دخول الطالب</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <p className="text-sm text-muted-foreground leading-relaxed">
                انسخ هذه البيانات وأرسلها للطالب. لن تظهر كلمة المرور مرة أخرى.
              </p>
              <div className="rounded-lg border bg-muted/40 p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">الاسم</span>
                  <span className="font-medium">{createdCreds?.name}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">البريد</span>
                  <span className="font-medium font-mono" dir="ltr">{createdCreds?.email}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">كلمة المرور</span>
                  <span className="font-medium font-mono" dir="ltr">{createdCreds?.password}</span>
                </div>
              </div>
              <Button onClick={copyCreds} variant="outline" className="w-full">
                {copied ? <Check className="h-4 w-4 ml-2" /> : <Copy className="h-4 w-4 ml-2" />}
                {copied ? 'تم النسخ' : 'نسخ بيانات الدخول'}
              </Button>
              <Button onClick={() => { setCreatedCreds(null); setCopied(false); }} className="w-full">
                تم
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!viewItem} onOpenChange={(o) => !o && setViewItem(null)}>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>{viewItem?.name}</DialogTitle></DialogHeader>
            <div className="mt-3 divide-y text-sm">
              {([
                ['الاسم', viewItem?.name],
                ['البريد الإلكتروني', viewItem?.email],
                ['المدرسة', viewItem?.school?.name_ar ?? viewItem?.school?.name_en ?? '—'],
                ['المنطقة', viewItem?.area?.name_ar ?? viewItem?.area?.name_en ?? '—'],
                ...(viewItem?.passport?.future_path ? [['المسار المستقبلي', viewItem.passport.future_path]] : []),
                ...(viewItem?.passport?.role ? [['الدور', viewItem.passport.role]] : []),
              ] as [string, string | undefined][]).map(([label, value]) => (
                <div key={String(label)} dir="rtl" className="flex justify-between items-center py-2">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium">{value ?? '—'}</span>
                </div>
              ))}
            </div>
            {viewItem?.passport?.has_passport && (
              <div className="mt-3 pt-3 border-t">
                <p className="text-muted-foreground text-sm mb-2">الإنجازات</p>
                <PassportBadge passport={viewItem.passport} size="lg" studentName={viewItem.name} />
              </div>
            )}
          </DialogContent>
        </Dialog>

        <Dialog
          open={importOpen}
          onOpenChange={(o) => {
            if (!o) {
              setImportOpen(false);
              if (importResult?.imported) void load();
            }
          }}
        >
          <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>استيراد الطلاب من Excel</DialogTitle></DialogHeader>
            {importResult ? (
              <div className="space-y-4 mt-4 mb-4">
                <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-green-800 text-sm font-medium">
                  تم استيراد {importResult.imported} طالب بنجاح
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
                            <tr key={`${e.row}-${e.message}`} className="border-t">
                              <td className="px-3 py-2">{e.row}</td>
                              <td className="px-3 py-2 text-destructive">{e.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <Button
                  className="w-full"
                  onClick={() => {
                    setImportOpen(false);
                    if (importResult.imported) void load();
                  }}
                >
                  إغلاق وتحديث
                </Button>
              </div>
            ) : (
              <div className="space-y-4 mt-4 mb-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  حمّل النموذج، املأ الاسم والبريد وكلمة المرور (اختياري — الافتراضي Welcome@2025)،
                  ثم ارفع الملف. الطلاب ينضمون لمجموعتك وتُؤخذ المدرسة من حسابك تلقائياً.
                </p>
                <Button variant="outline" onClick={handleDownloadTemplate} disabled={downloadingTpl} className="w-full">
                  <FileDown className="h-4 w-4 ml-2" />
                  {downloadingTpl ? 'جارٍ التحميل...' : 'تحميل نموذج Excel'}
                </Button>
                <div className="space-y-2">
                  <Label>ملف Excel</Label>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="block w-full text-sm file:ml-3 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground cursor-pointer"
                    onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                  />
                  <p className="text-xs text-muted-foreground pt-2">يُقبل: xlsx, xls</p>
                </div>
                <Button onClick={handleImport} disabled={importing || !importFile} className="w-full">
                  {importing ? 'جارٍ الاستيراد...' : 'استيراد'}
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TeacherLayout>
  );
}
