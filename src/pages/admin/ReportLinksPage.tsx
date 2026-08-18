import { useCallback, useEffect, useState } from 'react';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Plus, MoreVertical, Pencil, Trash2, Bell, Mail, ExternalLink } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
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
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';

interface ReportLink {
  id: number;
  title: string;
  link: string;
  description?: string;
  is_active: boolean;
}

interface FormState {
  title: string;
  link: string;
  description: string;
  is_active: boolean;
}

const emptyForm: FormState = { title: '', link: '', description: '', is_active: true };

type NotifyKind = 'notify' | 'email';

export default function ReportLinksPage() {
  const [items, setItems] = useState<ReportLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ReportLink | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [notifyTarget, setNotifyTarget] = useState<{ item: ReportLink; kind: NotifyKind } | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.reportLinks.list(search ? { search } : undefined);
      const payload = res.data as unknown as ReportLink[] | { data: ReportLink[] };
      setItems(Array.isArray(payload) ? payload : (payload as { data: ReportLink[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل روابط التقارير');
    } finally { setLoading(false); }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (r: ReportLink) => {
    setForm({ title: r.title, link: r.link, description: r.description ?? '', is_active: r.is_active });
    setFieldErrors({});
    setEditing(r);
  };

  const buildPayload = () => ({
    title: form.title,
    link: form.link,
    description: form.description || null,
    is_active: form.is_active,
  });

  const submitCreate = async () => {
    setSaving(true);
    try {
      await adminApi.reportLinks.create(buildPayload());
      toast.success('تمت إضافة الرابط');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الرابط');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.reportLinks.update(editing.id, buildPayload());
      toast.success('تم تحديث الرابط');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الرابط');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.reportLinks.remove(deleteId);
      toast.success('تم حذف الرابط');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الرابط');
    } finally { setDeleting(false); }
  };

  const submitNotify = async () => {
    if (!notifyTarget) return;
    const { item, kind } = notifyTarget;
    setNotifying(true);
    try {
      if (kind === 'notify') {
        await adminApi.reportLinks.notify(item.id);
        toast.success('تم إرسال الإشعار إلى المنسقين');
      } else {
        await adminApi.reportLinks.notifyEmail(item.id);
        toast.success('تم إرسال البريد إلى المنسقين');
      }
      setNotifyTarget(null);
    } catch (err) {
      console.error(err);
      toast.error(kind === 'notify' ? 'فشل إرسال الإشعار' : 'فشل إرسال البريد');
    } finally { setNotifying(false); }
  };

  const ActionMenu = ({ item }: { item: ReportLink }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setNotifyTarget({ item, kind: 'notify' })}>
          <Bell className="ml-2 h-4 w-4" /> إرسال إشعار
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setNotifyTarget({ item, kind: 'email' })}>
          <Mail className="ml-2 h-4 w-4" /> إرسال بريد إلكتروني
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
        <Label>العنوان</Label>
        <Input
          className={cn(fieldErrors.title && 'border-destructive')}
          value={form.title}
          onChange={(e) => { clearFieldError('title'); setForm({ ...form, title: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.title} />
      </div>
      <div className="space-y-2">
        <Label>الرابط</Label>
        <Input
          dir="ltr"
          type="url"
          placeholder="https://example.com/report"
          className={cn(fieldErrors.link && 'border-destructive')}
          value={form.link}
          onChange={(e) => { clearFieldError('link'); setForm({ ...form, link: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.link} />
      </div>
      <div className="space-y-2">
        <Label>الوصف</Label>
        <Textarea
          className={cn(fieldErrors.description && 'border-destructive')}
          value={form.description}
          onChange={(e) => { clearFieldError('description'); setForm({ ...form, description: e.target.value }); }}
          rows={3}
        />
        <FieldError msg={fieldErrors.description} />
      </div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <div className="space-y-0.5">
          <Label>مُفعّل</Label>
          <p className="text-xs text-muted-foreground pt-2">الروابط المفعّلة فقط تظهر للمنسقين</p>
        </div>
        <Switch
          checked={form.is_active}
          onCheckedChange={(v) => { clearFieldError('is_active'); setForm({ ...form, is_active: v }); }}
        />
      </div>
      <FieldError msg={fieldErrors.is_active} />
    </div>
  );

  return (
    <AdminLayout title="روابط التقارير">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Input
            placeholder="بحث في روابط التقارير..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة رابط</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">العنوان</TableHead>
                <TableHead className="text-right">الرابط</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={4} rows={4} />
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">لا توجد روابط تقارير</TableCell>
                </TableRow>
              ) : (
                items.map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right font-medium">
                      <div className="flex flex-col gap-0.5">
                        <span>{item.title}</span>
                        {item.description && (
                          <span className="text-xs text-muted-foreground pt-2font-normal truncate max-w-[18rem]">{item.description}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        dir="ltr"
                        className="inline-flex items-center gap-1 text-primary hover:underline text-xs font-mono truncate max-w-[16rem]"
                      >
                        <ExternalLink className="h-3 w-3 flex-shrink-0" />
                        <span className="truncate">{item.link}</span>
                      </a>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={item.is_active ? 'default' : 'secondary'}>
                        {item.is_active ? 'مُفعّل' : 'معطّل'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl">
            <DialogHeader><DialogTitle>إضافة رابط تقرير</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="mmmax-w-2xl">
            <DialogHeader><DialogTitle>تعديل رابط تقرير</DialogTitle></DialogHeader>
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
              <AlertDialogTitle>حذف الرابط؟</AlertDialogTitle>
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

        <AlertDialog open={notifyTarget !== null} onOpenChange={(o) => !o && setNotifyTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {notifyTarget?.kind === 'notify' ? 'إرسال إشعار إلى المنسقين؟' : 'إرسال بريد إلكتروني إلى المنسقين؟'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {notifyTarget?.kind === 'notify'
                  ? `سيتم إرسال إشعار بـ «${notifyTarget?.item.title}» إلى جميع المنسقين النشطين.`
                  : `سيتم إرسال بريد إلكتروني بـ «${notifyTarget?.item.title}» إلى جميع المنسقين النشطين.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={notifying}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitNotify} disabled={notifying}>
                {notifying ? 'جارٍ الإرسال...' : 'إرسال'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
