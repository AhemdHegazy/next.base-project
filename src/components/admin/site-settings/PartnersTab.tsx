import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, Loader2, ImageIcon, ExternalLink } from 'lucide-react';
import { adminApi } from '@/services/adminApiService';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { useEnglishFields } from '@/hooks/useEnglishFields';

export interface Partner {
  id: number;
  name_ar: string;
  name_en: string | null;
  logo_path: string;
  logo_url: string | null;
  url: string | null;
  order: number;
  is_active: boolean;
}

interface FormState {
  name_ar: string;
  name_en: string;
  url: string;
  order: string;
  is_active: boolean;
}

const emptyForm: FormState = { name_ar: '', name_en: '', url: '', order: '', is_active: true };

const ACCEPT = 'image/png,image/jpeg,image/webp';

export function PartnersTab() {
  const { enabled: enFields, arLabel } = useEnglishFields();
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Partner | null>(null);
  const [deleting, setDeleting] = useState<Partner | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.partners.list({ per_page: 100 });
      setPartners((r.data as unknown as { data?: Partner[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الشركاء');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Object URLs are per-selection; release the old one whenever it changes.
  useEffect(() => {
    if (!logo) return;
    const url = URL.createObjectURL(logo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const resetForm = () => {
    setForm(emptyForm);
    setLogo(null);
    setPreview(null);
    setFieldErrors({});
    if (fileRef.current) fileRef.current.value = '';
  };

  const openCreate = () => { resetForm(); setEditing(null); setCreating(true); };

  const openEdit = (p: Partner) => {
    setForm({
      name_ar: p.name_ar,
      name_en: p.name_en ?? '',
      url: p.url ?? '',
      order: String(p.order ?? ''),
      is_active: p.is_active,
    });
    setLogo(null);
    setPreview(p.logo_url);
    setFieldErrors({});
    if (fileRef.current) fileRef.current.value = '';
    setEditing(p);
    setCreating(true);
  };

  const submit = async () => {
    if (!editing && !logo) {
      setFieldErrors(p => ({ ...p, logo: 'الشعار مطلوب' }));
      return;
    }

    const fd = new FormData();
    fd.append('name_ar', form.name_ar);
    fd.append('name_en', form.name_en);
    fd.append('url', form.url);
    if (form.order !== '') fd.append('order', form.order);
    fd.append('is_active', form.is_active ? '1' : '0');
    if (logo) fd.append('logo', logo);

    setSaving(true);
    try {
      if (editing) {
        await adminApi.partners.update(editing.id, fd);
        toast.success('تم تحديث الشريك');
      } else {
        await adminApi.partners.create(fd);
        toast.success('تمت إضافة الشريك');
      }
      setCreating(false);
      setEditing(null);
      resetForm();
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ الشريك');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await adminApi.partners.remove(deleting.id);
      toast.success('تم الحذف');
      setDeleting(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الشريك');
    }
  };

  const toggleActive = async (p: Partner, value: boolean) => {
    // Optimistic: the switch should feel instant on a logo wall.
    setPartners(prev => prev.map(x => (x.id === p.id ? { ...x, is_active: value } : x)));
    try {
      const fd = new FormData();
      fd.append('is_active', value ? '1' : '0');
      await adminApi.partners.update(p.id, fd);
    } catch (err) {
      console.error(err);
      setPartners(prev => prev.map(x => (x.id === p.id ? { ...x, is_active: !value } : x)));
      toast.error('فشل تحديث حالة الشريك');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          شعارات قسم «شركاء النجاح». الصيغ المسموحة: PNG، JPG، WEBP — بحد أقصى ٢ ميجابايت.
        </p>
        <Button onClick={openCreate}>
          <Plus className="ml-1 h-4 w-4" />
          إضافة شريك
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-xl" />)}
        </div>
      ) : partners.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
            <ImageIcon className="h-10 w-10" />
            <p className="text-sm">لا يوجد شركاء بعد</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {partners.map(p => (
            <Card key={p.id} className={cn(!p.is_active && 'opacity-60')}>
              <CardContent className="space-y-3 pt-6">
                <div className="flex h-20 items-center justify-center rounded-lg bg-muted/40 p-3">
                  {p.logo_url ? (
                    <img
                      src={p.logo_url}
                      alt={p.name_ar}
                      className="max-h-full w-auto object-contain"
                      onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
                    />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name_ar}</p>
                    {p.url && (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        dir="ltr"
                        className="flex items-center gap-1 truncate text-xs text-muted-foreground pt-2hover:text-primary"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{p.url}</span>
                      </a>
                    )}
                  </div>
                  <Badge variant="outline" className="shrink-0">#{p.order}</Badge>
                </div>

                <div className="flex items-center justify-between border-t pt-3">
                  <div className="flex items-center gap-2">
                    <Switch checked={p.is_active} onCheckedChange={v => toggleActive(p, v)} />
                    <span className="text-xs text-muted-foreground pt-2">
                      {p.is_active ? 'ظاهر' : 'مخفي'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(p)} aria-label="تعديل">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(p)}
                      aria-label="حذف"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={creating} onOpenChange={o => { setCreating(o); if (!o) { setEditing(null); resetForm(); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? 'تعديل شريك' : 'إضافة شريك'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1">
              <Label>{arLabel('اسم الشريك')}</Label>
              <Input
                className={cn(fieldErrors.name_ar && 'border-destructive')}
                value={form.name_ar}
                onChange={e => { clearFieldError('name_ar'); setForm({ ...form, name_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.name_ar} />
            </div>

            {enFields && (
              <div className="space-y-1">
                <Label>اسم الشريك (إنجليزي)</Label>
                <Input
                  dir="ltr"
                  className={cn(fieldErrors.name_en && 'border-destructive')}
                  value={form.name_en}
                  onChange={e => { clearFieldError('name_en'); setForm({ ...form, name_en: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.name_en} />
              </div>
            )}

            <div className="space-y-1">
              <Label>الشعار {editing && <span className="text-xs text-muted-foreground pt-2">(اتركه فارغاً للإبقاء على الحالي)</span>}</Label>
              {preview && (
                <div className="mb-2 flex h-20 items-center justify-center rounded-lg bg-muted/40 p-3">
                  <img src={preview} alt="معاينة الشعار" className="max-h-full w-auto object-contain" />
                </div>
              )}
              <Input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                className={cn(fieldErrors.logo && 'border-destructive')}
                onChange={e => { clearFieldError('logo'); setLogo(e.target.files?.[0] ?? null); }}
              />
              <FieldError msg={fieldErrors.logo} />
            </div>

            <div className="space-y-1">
              <Label>رابط الشريك (اختياري)</Label>
              <Input
                dir="ltr"
                placeholder="https://example.com"
                className={cn(fieldErrors.url && 'border-destructive')}
                value={form.url}
                onChange={e => { clearFieldError('url'); setForm({ ...form, url: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.url} />
            </div>

            <div className="space-y-1">
              <Label>الترتيب</Label>
              <Input
                type="number"
                min={0}
                dir="ltr"
                placeholder="تلقائي"
                className={cn(fieldErrors.order && 'border-destructive')}
                value={form.order}
                onChange={e => { clearFieldError('order'); setForm({ ...form, order: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.order} />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <Label>ظاهر في الصفحة الرئيسية</Label>
              <Switch
                checked={form.is_active}
                onCheckedChange={v => setForm({ ...form, is_active: v })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setCreating(false); setEditing(null); resetForm(); }}>
              إلغاء
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving && <Loader2 className="ml-1 h-4 w-4 animate-spin" />}
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">حذف الشريك</AlertDialogTitle>
            <AlertDialogDescription className="text-right">
              سيتم حذف «{deleting?.name_ar}» نهائياً. لا يمكن التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
