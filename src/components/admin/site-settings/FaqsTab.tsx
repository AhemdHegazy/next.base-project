import { useCallback, useEffect, useState, useMemo } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, Download, Eye, HelpCircle } from 'lucide-react';
import { adminApi, type PaginatedMeta } from '@/services/adminApiService';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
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
import { useEnglishFields } from '@/hooks/useEnglishFields';
import { ColumnToggle } from '@/components/admin/TableControls';
import { useColumnVisibility, type ColumnConfig } from '@/hooks/useAdminTable';
import { exportToExcel } from '@/utils/exportExcel';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminPagination } from '@/components/admin/ui/AdminPagination';

interface Faq {
  id: number;
  question_ar: string;
  question_en?: string | null;
  answer_ar: string;
  answer_en?: string | null;
  order: number;
  is_active: boolean;
  created_at?: string;
}

interface FormState {
  question_ar: string;
  question_en: string;
  answer_ar: string;
  answer_en: string;
  order: string;
  is_active: boolean;
}

const emptyForm: FormState = {
  question_ar: '', question_en: '', answer_ar: '', answer_en: '', order: '', is_active: true,
};

type FaqsCol = 'order' | 'question_ar' | 'question_en' | 'answer_ar' | 'status' | 'actions';
const FAQS_COLS: ColumnConfig<FaqsCol>[] = [
  { key: 'order',       label: 'الترتيب',           fixed: false, defaultVisible: true },
  { key: 'question_ar', label: 'السؤال (عربي)',      fixed: true,  defaultVisible: true },
  { key: 'question_en', label: 'السؤال (إنجليزي)',   fixed: false, defaultVisible: false },
  { key: 'answer_ar',   label: 'الإجابة (عربي)',     fixed: false, defaultVisible: true },
  { key: 'status',      label: 'الحالة',             fixed: false, defaultVisible: true },
  { key: 'actions',     label: 'الإجراءات',          fixed: true,  defaultVisible: true },
];

/** FAQ management. Lives as a tab under إعدادات الموقع since FAQs are landing-page
 *  content like the stats/partners/contact blocks beside it. */
export function FaqsTab() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  // Dropped from the config so the English column also leaves the column-toggle menu.
  const columns = useMemo(
    () => (enFields ? FAQS_COLS : FAQS_COLS.filter(c => !c.key.endsWith('_en'))),
    [enFields],
  );
  const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(columns, 'admin-faqs-cols');
  const [items, setItems] = useState<Faq[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Faq | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [viewItem, setViewItem] = useState<Faq | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.faqs.list({ page, search, per_page: perPage });
      const payload = res.data as unknown as { data: Faq[]; meta?: PaginatedMeta };
      setItems(payload.data ?? []);
      setMeta(payload.meta);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الأسئلة الشائعة');
    } finally {
      setLoading(false);
    }
  }, [page, search, perPage]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
  const openEdit = (faq: Faq) => {
    setForm({
      question_ar: faq.question_ar,
      question_en: faq.question_en ?? '',
      answer_ar: faq.answer_ar,
      answer_en: faq.answer_en ?? '',
      order: String(faq.order ?? ''),
      is_active: faq.is_active,
    });
    setFieldErrors({});
    setEditing(faq);
  };

  // Empty optional text goes up as null so the API stores an absent translation
  // rather than an empty string the landing page would render as a blank answer.
  const payload = () => ({
    question_ar: form.question_ar,
    question_en: form.question_en.trim() || null,
    answer_ar: form.answer_ar,
    answer_en: form.answer_en.trim() || null,
    ...(form.order.trim() === '' ? {} : { order: Number(form.order) }),
    is_active: form.is_active,
  });

  const submitCreate = async () => {
    setSaving(true);
    try {
      await adminApi.faqs.create(payload());
      toast.success('تمت إضافة السؤال');
      setCreating(false); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إضافة السؤال');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.faqs.update(editing.id, payload());
      toast.success('تم تحديث السؤال');
      setEditing(null); await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث السؤال');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.faqs.remove(deleteId);
      toast.success('تم حذف السؤال');
      setDeleteId(null); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف السؤال');
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    exportToExcel(
      items as unknown as Record<string, unknown>[],
      [
        { key: 'order', header: 'الترتيب' },
        { key: 'question_ar', header: 'السؤال (عربي)' },
        { key: 'answer_ar', header: 'الإجابة (عربي)' },
        { key: 'question_en', header: 'السؤال (إنجليزي)' },
        { key: 'answer_en', header: 'الإجابة (إنجليزي)' },
      ],
      'الأسئلة الشائعة',
    );
  };

  const ActionMenu = ({ faq }: { faq: Faq }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => setViewItem(faq)}>
          <Eye className="ml-2 h-4 w-4" /> عرض التفاصيل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openEdit(faq)}>
          <Pencil className="ml-2 h-4 w-4" /> تعديل
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteId(faq.id)}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Called as {FormBody()} rather than <FormBody /> so React keeps the same element
  // identity between renders — as a child component every keystroke would remount it
  // and drop input focus.
  const FormBody = () => (
    <div className="space-y-4 mt-4 mb-4 max-h-[65vh] overflow-y-auto pl-1">
      <div className="space-y-2">
        <Label>{arLabel('السؤال')}</Label>
        <Input
          className={cn(fieldErrors.question_ar && 'border-destructive')}
          value={form.question_ar}
          onChange={(e) => { clearFieldError('question_ar'); setForm({ ...form, question_ar: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.question_ar} />
      </div>
      <div className="space-y-2">
        <Label>{arLabel('الإجابة')}</Label>
        <Textarea
          rows={4}
          className={cn(fieldErrors.answer_ar && 'border-destructive')}
          value={form.answer_ar}
          onChange={(e) => { clearFieldError('answer_ar'); setForm({ ...form, answer_ar: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.answer_ar} />
      </div>
      {enFields && (
        <div className="space-y-2">
          <Label>السؤال (إنجليزي) <span className="text-xs text-muted-foreground pt-2">(اختياري)</span></Label>
          <Input
            dir="ltr"
            className={cn(fieldErrors.question_en && 'border-destructive')}
            value={form.question_en}
            onChange={(e) => { clearFieldError('question_en'); setForm({ ...form, question_en: e.target.value }); }}
          />
          <FieldError msg={fieldErrors.question_en} />
        </div>
      )}
      {enFields && (
        <div className="space-y-2">
          <Label>الإجابة (إنجليزي) <span className="text-xs text-muted-foreground pt-2">(اختياري)</span></Label>
          <Textarea
            dir="ltr"
            rows={4}
            className={cn(fieldErrors.answer_en && 'border-destructive')}
            value={form.answer_en}
            onChange={(e) => { clearFieldError('answer_en'); setForm({ ...form, answer_en: e.target.value }); }}
          />
          <FieldError msg={fieldErrors.answer_en} />
        </div>
      )}
      <div className="space-y-2">
        <Label>الترتيب <span className="text-xs text-muted-foreground pt-2">(يُضاف في النهاية إن تُرك فارغاً)</span></Label>
        <Input
          type="number"
          min={0}
          dir="ltr"
          className={cn(fieldErrors.order && 'border-destructive')}
          value={form.order}
          onChange={(e) => { clearFieldError('order'); setForm({ ...form, order: e.target.value }); }}
        />
        <FieldError msg={fieldErrors.order} />
      </div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <div className="space-y-0.5">
          <Label>مُفعّل</Label>
          <p className="text-xs text-muted-foreground pt-2">الأسئلة المفعّلة فقط تظهر في الصفحة الرئيسية</p>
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
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        الأسئلة الشائعة المعروضة في الصفحة الرئيسية. الأسئلة المفعّلة فقط تظهر للزوار، بالترتيب المحدد أدناه.
      </p>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Input
          placeholder="بحث في الأسئلة الشائعة..."
          value={search}
          onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          className="w-full sm:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="ml-2 h-4 w-4" /> تصدير Excel
          </Button>
          <ColumnToggle columns={columns} visibleColumns={visibleColumns} onToggle={toggleColumn} />
          <Button onClick={openCreate}><Plus className="h-4 w-4 ml-2" /> إضافة سؤال</Button>
        </div>
      </div>

      <AdminTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={cn('text-right', !isVisible('order') && 'hidden')}>الترتيب</TableHead>
              <TableHead className="text-right">{arLabel('السؤال')}</TableHead>
              <TableHead className={cn('text-right', !(enFields && isVisible('question_en')) && 'hidden')}>السؤال (إنجليزي)</TableHead>
              <TableHead className={cn('text-right', !isVisible('answer_ar') && 'hidden')}>{arLabel('الإجابة')}</TableHead>
              <TableHead className={cn('text-right', !isVisible('status') && 'hidden')}>الحالة</TableHead>
              <TableHead className="text-right">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <AdminShimmer cols={6} rows={4} />
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  لا توجد أسئلة شائعة
                </TableCell>
              </TableRow>
            ) : (
              items.map((faq, idx) => (
                <TableRow key={faq.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                  <TableCell className={cn('text-right', !isVisible('order') && 'hidden')} dir="ltr">
                    <span className="text-xs text-muted-foreground font-mono">{faq.order}</span>
                  </TableCell>
                  <TableCell className="text-right font-medium">{faq.question_ar}</TableCell>
                  <TableCell className={cn('text-right', !(enFields && isVisible('question_en')) && 'hidden')} dir="ltr">
                    <span className="text-sm text-muted-foreground">{faq.question_en || '—'}</span>
                  </TableCell>
                  <TableCell className={cn('text-right', !isVisible('answer_ar') && 'hidden')}>
                    <span className="text-xs text-muted-foreground line-clamp-2 max-w-[24rem] inline-block align-middle">
                      {faq.answer_ar}
                    </span>
                  </TableCell>
                  <TableCell className={cn('text-right', !isVisible('status') && 'hidden')}>
                    <Badge variant={faq.is_active ? 'default' : 'secondary'}>
                      {faq.is_active ? 'مُفعّل' : 'معطّل'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right"><ActionMenu faq={faq} /></TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </AdminTableShell>

      <AdminPagination meta={meta} page={page} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} />

      <Dialog open={creating} onOpenChange={(o) => { if (!o) { setCreating(false); setFieldErrors({}); } }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>إضافة سؤال شائع</DialogTitle></DialogHeader>
          {FormBody()}
          <DialogFooter>
            <Button onClick={submitCreate} disabled={saving} className="w-full">
              {saving ? 'جارٍ الحفظ...' : 'حفظ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setFieldErrors({}); } }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>تعديل سؤال شائع</DialogTitle></DialogHeader>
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
            <AlertDialogTitle>حذف السؤال؟</AlertDialogTitle>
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
        <DialogContent dir="rtl" className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-right">
              <HelpCircle className="h-5 w-5 text-primary flex-shrink-0" />
              <span>{viewItem?.question_ar}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2 space-y-4 text-sm max-h-[65vh] overflow-y-auto">
            <div className="space-y-1">
              <p className="text-muted-foreground text-xs">الإجابة (عربي)</p>
              <p className="leading-relaxed">{viewItem?.answer_ar}</p>
            </div>
            {viewItem?.question_en && (
              <div className="space-y-1" dir="ltr">
                <p className="text-muted-foreground text-xs">Question (English)</p>
                <p className="font-medium">{viewItem.question_en}</p>
              </div>
            )}
            {viewItem?.answer_en && (
              <div className="space-y-1" dir="ltr">
                <p className="text-muted-foreground text-xs">Answer (English)</p>
                <p className="leading-relaxed">{viewItem.answer_en}</p>
              </div>
            )}
            <div className="flex items-center justify-between border-t pt-3">
              <span className="text-muted-foreground">الترتيب</span>
              <span className="font-medium" dir="ltr">{viewItem?.order}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">الحالة</span>
              <Badge variant={viewItem?.is_active ? 'default' : 'secondary'}>
                {viewItem?.is_active ? 'مُفعّل' : 'معطّل'}
              </Badge>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
