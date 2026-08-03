import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Power, PowerOff, FolderOpen } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { useEnglishFields } from '@/hooks/useEnglishFields';

interface Journey {
  id: number;
  title_ar: string;
  title_en: string;
  description_ar?: string;
  description_en?: string;
  is_active: boolean;
  passport_threshold?: number | null;
  badge_threshold?: number | null;
  phases_count?: number;
}

interface JourneyForm {
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  passport_threshold: string;
  badge_threshold: string;
}

const emptyForm: JourneyForm = {
  title_ar: '',
  title_en: '',
  description_ar: '',
  description_en: '',
  passport_threshold: '',
  badge_threshold: '',
};

export default function JourneysPage() {
  const { enabled: enFields } = useEnglishFields();
  const navigate = useNavigate();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Journey | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Journey | null>(null);
  const [form, setForm] = useState<JourneyForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.journeys.list();
      setJourneys((res.data as { data: Journey[] }).data ?? res.data as Journey[]);
    } catch {
      toast.error('فشل تحميل الرحلات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (j: Journey) => {
    setEditing(j);
    setForm({
      title_ar: j.title_ar,
      title_en: j.title_en,
      description_ar: j.description_ar ?? '',
      description_en: j.description_en ?? '',
      passport_threshold: j.passport_threshold != null ? String(j.passport_threshold) : '',
      badge_threshold: j.badge_threshold != null ? String(j.badge_threshold) : '',
    });
    setFieldErrors({});
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    const payload: Record<string, unknown> = {
      title_ar: form.title_ar,
      title_en: form.title_en,
      description_ar: form.description_ar,
      description_en: form.description_en,
    };
    if (form.passport_threshold !== '') payload.passport_threshold = Number(form.passport_threshold);
    if (form.badge_threshold !== '') payload.badge_threshold = Number(form.badge_threshold);

    try {
      if (editing) {
        await adminApi.journeys.update(editing.id, payload);
        toast.success('تم تحديث الرحلة');
      } else {
        await adminApi.journeys.create(payload);
        toast.success('تمت إضافة الرحلة');
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      handleFormError(err, setFieldErrors, 'فشل حفظ الرحلة');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (j: Journey) => {
    try {
      if (j.is_active) {
        await adminApi.journeys.deactivate(j.id);
      } else {
        await adminApi.journeys.activate(j.id);
      }
      toast.success(j.is_active ? 'تم إيقاف الرحلة' : 'تم تفعيل الرحلة');
      load();
    } catch {
      toast.error('فشل تغيير حالة الرحلة');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.journeys.remove(deleteTarget.id);
      toast.success('تم حذف الرحلة');
      setDeleteTarget(null);
      load();
    } catch {
      toast.error('فشل حذف الرحلة');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">الرحلات التعليمية</h1>
            <p className="text-muted-foreground text-sm mt-1">إدارة رحلات المعرفة بمهارات المستقبل</p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 ml-2" />
            إضافة رحلة
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">العنوان</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">المراحل</TableHead>
                  <TableHead className="text-right">عتبات الجواز/البادج</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {journeys.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                      لا توجد رحلات بعد
                    </TableCell>
                  </TableRow>
                )}
                {journeys.map(j => (
                  <TableRow key={j.id}>
                    <TableCell>
                      <div className="font-medium">{j.title_ar}</div>
                      <div className="text-xs text-muted-foreground pt-2">{j.title_en}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={j.is_active ? 'default' : 'secondary'}>
                        {j.is_active ? 'نشطة' : 'غير نشطة'}
                      </Badge>
                    </TableCell>
                    <TableCell>{j.phases_count ?? '—'} مراحل</TableCell>
                    <TableCell>
                      <div className="text-xs">
                        <div>جواز: {j.passport_threshold ?? '—'}</div>
                        <div>بادج: {j.badge_threshold ?? '—'}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => navigate(`/admin/journeys/${j.id}`)}>
                          <FolderOpen className="h-4 w-4 ml-1" />
                          فتح
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openEdit(j)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => toggleActive(j)}>
                          {j.is_active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(j)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'تعديل الرحلة' : 'إضافة رحلة جديدة'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>العنوان بالعربية *</Label>
              <Input
                className={cn(fieldErrors.title_ar && 'border-destructive')}
                value={form.title_ar}
                onChange={e => { clearFieldError('title_ar'); setForm({ ...form, title_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.title_ar} />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label>العنوان بالإنجليزية</Label>
                <Input
                  className={cn(fieldErrors.title_en && 'border-destructive')}
                  value={form.title_en}
                  onChange={e => { clearFieldError('title_en'); setForm({ ...form, title_en: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.title_en} />
              </div>
            )}
            <div className="space-y-1">
              <Label>الوصف بالعربية</Label>
              <Textarea
                rows={3}
                value={form.description_ar}
                onChange={e => setForm({ ...form, description_ar: e.target.value })}
              />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label>الوصف بالإنجليزية</Label>
                <Textarea
                  rows={3}
                  value={form.description_en}
                  onChange={e => setForm({ ...form, description_en: e.target.value })}
                />
              </div>
            )}

            <div className="rounded-md border bg-muted/30 p-3 space-y-3">
              <p className="text-xs text-muted-foreground pt-2">
                عتبات إصدار الجواز والبادج محسوبة كنقاط مطلقة (مجموع درجات التسليمات المعتمَدة).
              </p>
              <div className="space-y-1">
                <Label>عتبة جواز المعرفة (مجموع النقاط)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="اتركه فارغًا لتعطيل الإصدار"
                  className={cn(fieldErrors.passport_threshold && 'border-destructive')}
                  value={form.passport_threshold}
                  onChange={e => { clearFieldError('passport_threshold'); setForm({ ...form, passport_threshold: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.passport_threshold} />
              </div>
              <div className="space-y-1">
                <Label>عتبة بادج المؤثر (مجموع النقاط)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="يجب أن تكون ≥ عتبة الجواز"
                  className={cn(fieldErrors.badge_threshold && 'border-destructive')}
                  value={form.badge_threshold}
                  onChange={e => { clearFieldError('badge_threshold'); setForm({ ...form, badge_threshold: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.badge_threshold} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
              <Button onClick={save} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الرحلة</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{deleteTarget?.title_ar}"؟ سيتم حذف جميع المراحل والمحطات والأنشطة المرتبطة بها.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse">
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90">
              حذف
            </AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}