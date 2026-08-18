import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, Info, Gauge } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { LevelBandsSheet } from '@/components/admin/LevelBandsSheet';

export interface SkillDomain {
  id: number;
  name_ar: string;
  name_en: string;
  description_ar?: string | null;
  description_en?: string | null;
  color?: string | null;
  weight: number;
  order: number;
  questions_count?: number;
  career_paths_count?: number;
  levels_count?: number;
}

interface FormState {
  name_ar: string; name_en: string;
  description_ar: string; description_en: string;
  color: string; weight: string; order: string;
}
const emptyForm: FormState = {
  name_ar: '', name_en: '', description_ar: '', description_en: '',
  color: '#6366f1', weight: '1', order: '0',
};

/** Unwraps `[...]` or `{ data: [...] }` — the client unwraps one envelope, not always both. */
function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const d = (payload as { data?: T[] })?.data;
  return Array.isArray(d) ? d : [];
}

/**
 * The global skill domains (المهارات الذهنية / الرقمية / الشخصية / الاجتماعية).
 *
 * One shared set, used by every assessment (via المجالات linking), by career
 * paths, passport designs and the compass — so they are edited here once rather
 * than per assessment.
 */
export default function CategoriesPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const [items, setItems] = useState<SkillDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SkillDomain | null>(null);
  const [deleteItem, setDeleteItem] = useState<SkillDomain | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const [levelsFor, setLevelsFor] = useState<SkillDomain | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.categories.list();
      setItems(unwrapList<SkillDomain>(res.data));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المجالات');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (c: SkillDomain) => {
    setForm({
      name_ar: c.name_ar, name_en: c.name_en,
      description_ar: c.description_ar ?? '', description_en: c.description_en ?? '',
      color: c.color ?? '#6366f1', weight: String(c.weight), order: String(c.order),
    });
    setFieldErrors({});
    setEditing(c);
  };

  const buildPayload = () => {
    if (!form.name_ar.trim()) {
      toast.error('الاسم مطلوب');
      return null;
    }
    return {
      name_ar: form.name_ar, name_en: form.name_en || null,
      description_ar: form.description_ar || null,
      description_en: form.description_en || null,
      color: form.color || null,
      weight: Number(form.weight), order: Number(form.order),
    };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.categories.create(payload);
      toast.success('تمت إضافة المجال');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة المجال');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.categories.update(editing.id, payload);
      toast.success('تم تحديث المجال');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث المجال');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await adminApi.categories.remove(deleteItem.id);
      toast.success('تم حذف المجال');
      setDeleteItem(null); await load();
    } catch (err) {
      console.error(err);
      // The API refuses (422) while questions or attempt scores still reference it.
      toast.error(err instanceof Error ? err.message : 'فشل حذف المجال');
    } finally { setDeleting(false); }
  };

  const ActionMenu = ({ item }: { item: SkillDomain }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}><Pencil className="ml-2 h-4 w-4" /> تعديل</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setLevelsFor(item)}><Gauge className="ml-2 h-4 w-4" /> المستويات</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteItem(item)}>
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
          <Input value={form.name_ar} onChange={(e) => { setForm({ ...form, name_ar: e.target.value }); clearFieldError('name_ar'); }} className={cn(fieldErrors.name_ar && 'border-destructive')} />
          <FieldError msg={fieldErrors.name_ar} />
        </div>
        {enFields && (
          <div className="space-y-2">
            <Label>الاسم (إنجليزي)</Label>
            <Input value={form.name_en} onChange={(e) => { setForm({ ...form, name_en: e.target.value }); clearFieldError('name_en'); }} className={cn(fieldErrors.name_en && 'border-destructive')} />
            <FieldError msg={fieldErrors.name_en} />
          </div>
        )}
      </div>
      <div className="space-y-2"><Label>{arLabel('الوصف')}</Label><Textarea value={form.description_ar} onChange={(e) => setForm({ ...form, description_ar: e.target.value })} rows={2} /></div>
      {enFields && <div className="space-y-2"><Label>الوصف (إنجليزي)</Label><Textarea value={form.description_en} onChange={(e) => setForm({ ...form, description_en: e.target.value })} rows={2} /></div>}
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label>اللون</Label>
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(form.color) ? form.color : '#6366f1'}
              onChange={(e) => { setForm({ ...form, color: e.target.value }); clearFieldError('color'); }}
              className="w-10 h-10 rounded cursor-pointer border border-input p-0.5 bg-background flex-shrink-0"
            />
            <Input value={form.color} onChange={(e) => { setForm({ ...form, color: e.target.value }); clearFieldError('color'); }} className="font-mono" dir="ltr" />
          </div>
          <FieldError msg={fieldErrors.color} />
        </div>
        <div className="space-y-2">
          <Label>الوزن (1–255)</Label>
          <Input type="number" min={1} max={255} value={form.weight} onChange={(e) => { setForm({ ...form, weight: e.target.value }); clearFieldError('weight'); }} className={cn(fieldErrors.weight && 'border-destructive')} />
          <FieldError msg={fieldErrors.weight} />
        </div>
        <div className="space-y-2">
          <Label>الترتيب</Label>
          <Input type="number" min={0} value={form.order} onChange={(e) => { setForm({ ...form, order: e.target.value }); clearFieldError('order'); }} className={cn(fieldErrors.order && 'border-destructive')} />
          <FieldError msg={fieldErrors.order} />
        </div>
      </div>
    </div>
  );

  return (
    <AdminLayout title="مجالات المهارات">
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>مجالات المهارات مشتركة بين جميع قياس المهارات والمسارات المهنية وتصاميم الجواز. لربط مجال بقياس معيّن، افتح القياس ثم «ربط المجالات».</p>
        </div>

        <div className="flex items-center justify-end">
          <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة مجال</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الترتيب</TableHead>
                <TableHead className="text-right">المجال</TableHead>
                <TableHead className="text-right">اللون</TableHead>
                <TableHead className="text-right">الوزن</TableHead>
                <TableHead className="text-right">الأسئلة</TableHead>
                <TableHead className="text-right">المستويات</TableHead>
                <TableHead className="text-right">المسارات والأدوار</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={8} rows={4} />
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">لا توجد مجالات</TableCell>
                </TableRow>
              ) : (
                [...items].sort((a, b) => a.order - b.order).map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right"><span dir="ltr">{item.order}</span></TableCell>
                    <TableCell className="text-right font-medium">
                      {item.name_ar}
                      <span className="block text-xs text-muted-foreground pt-2" dir="ltr">{item.name_en}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {item.color ? (
                        <div className="flex items-center gap-2 justify-start">
                          <div className="w-5 h-5 rounded-full border flex-shrink-0" style={{ background: item.color }} />
                          <span className="font-mono text-xs" dir="ltr">{item.color}</span>
                        </div>
                      ) : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.weight}</span></Badge></TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.questions_count ?? 0}</span></Badge></TableCell>
                    <TableCell className="text-right">
                      <Badge variant={item.levels_count ? 'outline' : 'destructive'}>
                        <span dir="ltr">{item.levels_count ?? 0}</span>
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.career_paths_count ?? 0}</span></Badge></TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>إضافة مجال</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitCreate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>تعديل مجال</DialogTitle></DialogHeader>
            {FormBody()}
            <DialogFooter>
              <Button onClick={submitUpdate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!deleteItem} onOpenChange={(o) => !o && setDeleteItem(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف المجال؟</AlertDialogTitle>
              <AlertDialogDescription>
                المجال مشترك بين جميع قياس المهارات. حذفه يحذف أسئلة كل قياس المهارات في هذا المجال
                ونتائج الطلاب المرتبطة به. سيُرفض الحذف إذا كان مرتبطاً بأي أسئلة أو نتائج.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>{deleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <LevelBandsSheet
          owner={levelsFor ? { id: levelsFor.id, name: levelsFor.name_ar } : null}
          type="category"
          onClose={() => setLevelsFor(null)}
          onGenerated={load}
        />
      </div>
    </AdminLayout>
  );
}
