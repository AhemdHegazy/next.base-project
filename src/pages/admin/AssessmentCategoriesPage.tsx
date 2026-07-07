import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Plus, MoreVertical, Pencil, Trash2, HelpCircle, ChevronRight,
  SlidersHorizontal, PlusCircle, Info,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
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
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';

interface Assessment { id: number; title_ar: string; title_en: string }
interface Category {
  id: number;
  assessment_id: number;
  name_ar: string;
  name_en: string;
  description_ar?: string;
  description_en?: string;
  weight: number;
  order: number;
  questions_count?: number;
}
interface FormState {
  name_ar: string; name_en: string;
  description_ar: string; description_en: string;
  weight: string; order: string;
}
const emptyForm: FormState = { name_ar: '', name_en: '', description_ar: '', description_en: '', weight: '1', order: '0' };

interface CatOption { id: number; text_ar: string; text_en?: string; weight: number; type: 'positive' | 'negative'; order: number }
interface CatOptForm { text_ar: string; text_en: string; weight: string; type: 'positive' | 'negative' }
const emptyCatOptForm: CatOptForm = { text_ar: '', text_en: '', weight: '1', type: 'positive' };

export default function AssessmentCategoriesPage() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  // Category options sheet state
  const [optCategory, setOptCategory] = useState<Category | null>(null);
  const [optItems, setOptItems] = useState<CatOption[]>([]);
  const [optLoading, setOptLoading] = useState(false);
  const [asmHasOptions, setAsmHasOptions] = useState(false);
  const [optCreatingType, setOptCreatingType] = useState<'positive' | 'negative' | null>(null);
  const [optEditing, setOptEditing] = useState<CatOption | null>(null);
  const [optDeleteId, setOptDeleteId] = useState<number | null>(null);
  const [optForm, setOptForm] = useState<CatOptForm>(emptyCatOptForm);
  const [optSaving, setOptSaving] = useState(false);
  const [optDeleting, setOptDeleting] = useState(false);

  const id = Number(assessmentId);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const catRes = await adminApi.categories.list(id);
      const cats = catRes.data as unknown as Category[] | { data: Category[] };
      setItems(Array.isArray(cats) ? cats : (cats as { data: Category[] }).data ?? []);

      const fullRes = await fetch(`/api/admin/assessments/${id}`, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token') ?? ''}` } });
      if (fullRes.ok) {
        const json = await fullRes.json();
        setAssessment(json.data ?? null);
      }
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الفئات');
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (c: Category) => {
    setForm({ name_ar: c.name_ar, name_en: c.name_en, description_ar: c.description_ar ?? '', description_en: c.description_en ?? '', weight: String(c.weight), order: String(c.order) });
    setFieldErrors({});
    setEditing(c);
  };

  const buildPayload = () => {
    if (!form.name_ar.trim() || !form.name_en.trim()) {
      toast.error('الاسم مطلوب');
      return null;
    }
    return { name_ar: form.name_ar, name_en: form.name_en, description_ar: form.description_ar || null, description_en: form.description_en || null, weight: Number(form.weight), order: Number(form.order) };
  };

  const submitCreate = async () => {
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.categories.create(id, payload);
      toast.success('تمت إضافة الفئة');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة الفئة');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    const payload = buildPayload(); if (!payload) return;
    setSaving(true);
    try {
      await adminApi.categories.update(id, editing.id, payload);
      toast.success('تم تحديث الفئة');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الفئة');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.categories.remove(id, deleteId);
      toast.success('تم حذف الفئة');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الفئة');
    } finally { setDeleting(false); }
  };

  const reloadCatOpts = async (catId: number) => {
    const res = await adminApi.categoryOptions.list(catId);
    const data = res.data as unknown as CatOption[];
    setOptItems(Array.isArray(data) ? data : (data as unknown as { data: CatOption[] }).data ?? []);
  };

  const openOptionsSheet = async (cat: Category) => {
    setOptCategory(cat);
    setOptLoading(true);
    try {
      const [catRes, asmRes] = await Promise.all([
        adminApi.categoryOptions.list(cat.id),
        adminApi.assessmentOptions.list(id),
      ]);
      const catData = catRes.data as unknown as CatOption[];
      setOptItems(Array.isArray(catData) ? catData : (catData as unknown as { data: CatOption[] }).data ?? []);
      const asmData = asmRes.data as unknown as CatOption[];
      const asmOpts = Array.isArray(asmData) ? asmData : (asmData as unknown as { data: CatOption[] }).data ?? [];
      setAsmHasOptions(asmOpts.length > 0);
    } catch { setOptItems([]); setAsmHasOptions(false); }
    finally { setOptLoading(false); }
  };

  const openOptCreate = (type: 'positive' | 'negative') => {
    setOptForm({ ...emptyCatOptForm, type });
    setOptCreatingType(type);
  };

  const openOptEdit = (opt: CatOption) => {
    setOptForm({ text_ar: opt.text_ar, text_en: opt.text_en ?? '', weight: String(opt.weight), type: opt.type });
    setOptEditing(opt);
  };

  const submitOptCreate = async () => {
    if (!optCategory || !optCreatingType) return;
    if (!optForm.text_ar.trim()) return;
    setOptSaving(true);
    try {
      await adminApi.categoryOptions.create(optCategory.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptCreatingType(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل إضافة الخيار');
    } finally { setOptSaving(false); }
  };

  const submitOptUpdate = async () => {
    if (!optCategory || !optEditing) return;
    setOptSaving(true);
    try {
      await adminApi.categoryOptions.update(optCategory.id, optEditing.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptEditing(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل تحديث الخيار');
    } finally { setOptSaving(false); }
  };

  const submitOptDelete = async () => {
    if (!optCategory || optDeleteId === null) return;
    setOptDeleting(true);
    try {
      await adminApi.categoryOptions.remove(optCategory.id, optDeleteId);
      setOptDeleteId(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل حذف الخيار');
    } finally { setOptDeleting(false); }
  };

  const ActionMenu = ({ item }: { item: Category }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => openEdit(item)}><Pencil className="ml-2 h-4 w-4" /> تعديل</DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/admin/categories/${item.id}/questions`)}>
          <HelpCircle className="ml-2 h-4 w-4" /> إدارة الأسئلة
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openOptionsSheet(item)}>
          <SlidersHorizontal className="ml-2 h-4 w-4" /> خيارات الفئة
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(item.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const FormBody = () => (
    <div className="space-y-4 mt-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>الاسم (عربي)</Label><Input value={form.name_ar} onChange={(e) => { setForm({ ...form, name_ar: e.target.value }); clearFieldError('name_ar'); }} className={cn(fieldErrors.name_ar && 'border-destructive')} /><FieldError msg={fieldErrors.name_ar} /></div>
        <div className="space-y-2"><Label>الاسم (إنجليزي)</Label><Input value={form.name_en} onChange={(e) => { setForm({ ...form, name_en: e.target.value }); clearFieldError('name_en'); }} className={cn(fieldErrors.name_en && 'border-destructive')} /><FieldError msg={fieldErrors.name_en} /></div>
      </div>
      <div className="space-y-2"><Label>الوصف (عربي)</Label><Textarea value={form.description_ar} onChange={(e) => setForm({ ...form, description_ar: e.target.value })} rows={2} /></div>
      <div className="space-y-2"><Label>الوصف (إنجليزي)</Label><Textarea value={form.description_en} onChange={(e) => setForm({ ...form, description_en: e.target.value })} rows={2} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>الوزن (1–255)</Label><Input type="number" min={1} max={255} value={form.weight} onChange={(e) => { setForm({ ...form, weight: e.target.value }); clearFieldError('weight'); }} className={cn(fieldErrors.weight && 'border-destructive')} /><FieldError msg={fieldErrors.weight} /></div>
        <div className="space-y-2"><Label>الترتيب</Label><Input type="number" min={0} value={form.order} onChange={(e) => { setForm({ ...form, order: e.target.value }); clearFieldError('order'); }} className={cn(fieldErrors.order && 'border-destructive')} /><FieldError msg={fieldErrors.order} /></div>
      </div>
    </div>
  );

  return (
    <AdminLayout title="فئات الاختبار">
      <div className="space-y-4">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1 text-sm text-muted-foreground flex-row-reverse">
          <Link to="/admin/assessments" className="hover:text-foreground">الاختبارات</Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-foreground font-medium">{assessment?.title_ar ?? '...'}</span>
          <ChevronRight className="h-4 w-4" />
          <span>الفئات</span>
        </nav>

        <div className="flex items-center justify-end">
          <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة فئة</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الترتيب</TableHead>
                <TableHead className="text-right">الاسم (عربي)</TableHead>
                <TableHead className="text-right">الوزن</TableHead>
                <TableHead className="text-right">الأسئلة</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={5} rows={4} />
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">لا توجد فئات</TableCell>
                </TableRow>
              ) : (
                [...items].sort((a, b) => a.order - b.order).map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right"><span dir="ltr">{item.order}</span></TableCell>
                    <TableCell className="text-right font-medium">{item.name_ar}</TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.weight}</span></Badge></TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.questions_count ?? 0}</span></Badge></TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        {/* Category CRUD Dialogs */}
        <Dialog open={creating} onOpenChange={(o) => !o && setCreating(false)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>إضافة فئة</DialogTitle></DialogHeader>
            {FormBody()}
            <Button onClick={submitCreate} disabled={saving} className="w-full mt-2">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>تعديل فئة</DialogTitle></DialogHeader>
            {FormBody()}
            <Button onClick={submitUpdate} disabled={saving} className="w-full mt-2">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف الفئة؟</AlertDialogTitle>
              <AlertDialogDescription>سيُحذف مع جميع الأسئلة والخيارات المرتبطة بها.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDelete} disabled={deleting}>{deleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Category Options Sheet */}
        <Sheet open={!!optCategory} onOpenChange={(o) => !o && setOptCategory(null)}>
          <SheetContent side="left" className="w-full sm:max-w-lg overflow-y-auto" style={{ direction: 'rtl' }}>
            <SheetHeader className="text-right">
              <SheetTitle>خيارات الفئة — {optCategory?.name_ar}</SheetTitle>
            </SheetHeader>

            {asmHasOptions && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <p>هذا الاختبار يحتوي على خيارات عامة — خيارات الفئة ستأخذ الأولوية عليها عند وجودها.</p>
              </div>
            )}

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
                        <p className="text-xs text-muted-foreground text-center py-3">لا توجد خيارات</p>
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
              <div className="space-y-1"><Label>النص (عربي)</Label><Input value={optForm.text_ar} onChange={(e) => setOptForm({ ...optForm, text_ar: e.target.value })} /></div>
              <div className="space-y-1"><Label>النص (إنجليزي)</Label><Input value={optForm.text_en} onChange={(e) => setOptForm({ ...optForm, text_en: e.target.value })} /></div>
              <div className="space-y-1"><Label>الوزن (1–10)</Label><Input type="number" min={0} max={10} value={optForm.weight} onChange={(e) => setOptForm({ ...optForm, weight: e.target.value })} /></div>
            </div>
            <Button onClick={optEditing ? submitOptUpdate : submitOptCreate} disabled={optSaving} className="w-full mt-3">
              {optSaving ? 'جارٍ الحفظ...' : 'حفظ'}
            </Button>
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
              <AlertDialogAction onClick={submitOptDelete} disabled={optDeleting}>{optDeleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
