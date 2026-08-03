import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, GripVertical } from 'lucide-react';
import { toast } from 'sonner';
import MDEditor from '@uiw/react-md-editor';
import '@uiw/react-md-editor/markdown-editor.css';
import '@uiw/react-markdown-preview/markdown.css';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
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
import { FileDropzone } from '@/components/ui/file-dropzone';
import { ImageDropzone, type ImageItem, type ExistingImage } from '@/components/ui/image-dropzone';
import { RESOURCE_TYPE_LABELS, type ResourceType, type SupportingResource } from '@/types/resource';
import { useEnglishFields } from '@/hooks/useEnglishFields';

interface FormState {
  id: number | null;
  title_ar: string;
  title_en: string;
  type: ResourceType;
  description_ar: string;
  url: string;
  body_markdown: string;
  is_published: boolean;
  order: number;
  file: File | null;
  existing_file_name?: string | null;
  existing_file_url?: string | null;
  images: ImageItem[];
  existing_images: ExistingImage[];
  removed_image_ids: Array<number | string>;
}

const emptyForm: FormState = {
  id: null,
  title_ar: '',
  title_en: '',
  type: 'video_youtube',
  description_ar: '',
  url: '',
  body_markdown: '',
  is_published: true,
  order: 0,
  file: null,
  existing_file_name: null,
  existing_file_url: null,
  images: [],
  existing_images: [],
  removed_image_ids: [],
};

/** First strong-directional letter decides the article's direction; Arabic-first by default. */
const detectDir = (text?: string | null): 'rtl' | 'ltr' => {
  for (const ch of (text ?? '').trim()) {
    if (/[؀-ۿݐ-ݿ]/.test(ch)) return 'rtl';
    if (/[A-Za-z]/.test(ch)) return 'ltr';
  }
  return 'rtl';
};

export default function WorkshopsPage() {
  const { enabled: enFields } = useEnglishFields();
  const [items, setItems] = useState<SupportingResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<SupportingResource | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const [articleDir, setArticleDir] = useState<'rtl' | 'ltr'>('rtl');

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.supportingResources.list({ per_page: 100 });
      const data = (res.data as { data: SupportingResource[] }).data ?? (res.data as unknown as SupportingResource[]);
      setItems(Array.isArray(data) ? data : []);
    } catch {
      toast.error('فشل تحميل الورش');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(
    () => items.filter(i =>
      !search || i.title_ar.toLowerCase().includes(search.toLowerCase()),
    ),
    [items, search],
  );

  const openCreate = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setArticleDir('rtl');
    setDialogOpen(true);
  };

  const openEdit = (r: SupportingResource) => {
    setForm({
      id: r.id,
      title_ar: r.title_ar,
      title_en: r.title_en ?? '',
      type: r.type,
      description_ar: r.description_ar ?? '',
      url: r.url ?? '',
      body_markdown: r.body_markdown ?? '',
      is_published: r.is_published,
      order: r.order,
      file: null,
      existing_file_name: r.file_url ? r.file_url.split('/').pop() ?? null : null,
      existing_file_url: r.file_url ?? null,
      images: [],
      existing_images: r.files.map(f => ({
        id: f.id,
        url: f.file_url,
        caption: f.caption_ar,
      })),
      removed_image_ids: [],
    });
    setFieldErrors({});
    setArticleDir(detectDir(r.body_markdown));
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    const fd = new FormData();
    fd.append('title_ar', form.title_ar);
    if (form.title_en) fd.append('title_en', form.title_en);
    fd.append('type', form.type);
    if (form.description_ar) fd.append('description_ar', form.description_ar);
    if (form.url) fd.append('url', form.url);
    if (form.body_markdown) fd.append('body_markdown', form.body_markdown);
    fd.append('is_published', form.is_published ? '1' : '0');
    fd.append('order', String(form.order));
    if (form.file) fd.append('file', form.file);
    form.images.forEach(img => fd.append('images[]', img.file));
    if (form.removed_image_ids.length > 0) {
      form.removed_image_ids.forEach(id => fd.append('removed_image_ids[]', String(id)));
    }

    try {
      if (form.id) {
        await adminApi.supportingResources.update(form.id, fd);
        toast.success('تم تحديث الورشة');
      } else {
        await adminApi.supportingResources.create(fd);
        toast.success('تمت إضافة الورشة');
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      handleFormError(err, setFieldErrors, 'فشل حفظ الورشة');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.supportingResources.remove(deleteTarget.id);
      toast.success('تم حذف الورشة');
      setDeleteTarget(null);
      load();
    } catch {
      toast.error('فشل الحذف');
    }
  };

  const handleDragStart = (id: number) => setDraggingId(id);

  const handleDragOver = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    if (draggingId === null || draggingId === targetId) return;
    setItems(prev => {
      const from = prev.findIndex(i => i.id === draggingId);
      const to = prev.findIndex(i => i.id === targetId);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next.map((it, idx) => ({ ...it, order: idx + 1 }));
    });
  };

  const handleDragEnd = async () => {
    const id = draggingId;
    setDraggingId(null);
    if (id === null) return;
    setReordering(true);
    try {
      await adminApi.supportingResources.reorder(
        items.map((it, idx) => ({ id: it.id, order: idx + 1 })),
      );
      toast.success('تم حفظ الترتيب');
    } catch {
      toast.error('فشل حفظ الترتيب');
      load();
    } finally {
      setReordering(false);
    }
  };

  const needsUrl = form.type === 'video_youtube' || form.type === 'podcast' || form.type === 'link';
  const needsFile = form.type === 'pdf' || form.type === 'study';
  const needsBody = form.type === 'article';
  const needsImages = form.type === 'image';

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">الورش</h1>
            <p className="text-muted-foreground text-sm mt-1">المرفقات المساندة للطلاب (فيديو · بودكاست · صور · مقالات · دراسات)</p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 ml-2" />
            إضافة ورشة
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="relative max-w-md flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="بحث بالعنوان…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pr-9"
            />
          </div>
          <p className="text-xs text-muted-foreground pt-2flex items-center gap-1">
            <GripVertical className="h-3 w-3" />
            اسحب الصفوف لإعادة الترتيب
            {reordering && <span className="text-primary">• جارٍ الحفظ…</span>}
          </p>
        </div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>
        ) : (
          <div className="rounded-md border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right w-10"></TableHead>
                  <TableHead className="text-right">العنوان</TableHead>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الترتيب</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                      لا توجد ورش بعد
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map(r => (
                  <TableRow
                    key={r.id}
                    draggable
                    onDragStart={() => handleDragStart(r.id)}
                    onDragOver={e => handleDragOver(e, r.id)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      'cursor-grab active:cursor-grabbing transition-opacity',
                      draggingId === r.id && 'opacity-50',
                    )}
                  >
                    <TableCell className="w-10">
                      <GripVertical className="h-4 w-4 text-muted-foreground" />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{r.title_ar}</div>
                      {r.title_en && <div className="text-xs text-muted-foreground pt-2">{r.title_en}</div>}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{RESOURCE_TYPE_LABELS[r.type] ?? r.type}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.is_published ? 'default' : 'secondary'}>
                        {r.is_published ? 'منشورة' : 'مسودة'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted text-xs font-bold">
                        {r.order}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDeleteTarget(r)}>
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="mmmax-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'تعديل الورشة' : 'إضافة ورشة'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>العنوان *</Label>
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
                  value={form.title_en}
                  onChange={e => setForm({ ...form, title_en: e.target.value })}
                />
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>النوع *</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => {
                    clearFieldError('type');
                    setForm({ ...form, type: v as ResourceType });
                  }}
                >
                  <SelectTrigger className={cn(fieldErrors.type && 'border-destructive')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(RESOURCE_TYPE_LABELS) as ResourceType[]).map(t => (
                      <SelectItem key={t} value={t}>{RESOURCE_TYPE_LABELS[t]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError msg={fieldErrors.type} />
              </div>
              <div className="space-y-1">
                <Label>الترتيب</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.order}
                  onChange={e => setForm({ ...form, order: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>الوصف</Label>
              <Textarea
                rows={3}
                value={form.description_ar}
                onChange={e => setForm({ ...form, description_ar: e.target.value })}
              />
            </div>

            {needsUrl && (
              <div className="space-y-1">
                <Label>الرابط (URL) *</Label>
                <Input
                  dir="ltr"
                  className={cn(fieldErrors.url && 'border-destructive')}
                  value={form.url}
                  onChange={e => { clearFieldError('url'); setForm({ ...form, url: e.target.value }); }}
                  placeholder={form.type === 'video_youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://...'}
                />
                <FieldError msg={fieldErrors.url} />
              </div>
            )}

            {needsFile && (
              <div className="space-y-2">
                <Label>ملف {form.type === 'pdf' ? 'PDF' : 'الدراسة'}</Label>
                <FileDropzone
                  value={form.file}
                  existingFile={
                    form.existing_file_url
                      ? { name: form.existing_file_name ?? 'الملف الحالي', url: form.existing_file_url }
                      : null
                  }
                  onChange={f => { clearFieldError('file'); setForm({ ...form, file: f }); }}
                  accept={form.type === 'pdf' ? '.pdf,application/pdf' : '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'}
                  maxSizeMB={20}
                  label={form.type === 'pdf' ? 'اسحب ملف PDF هنا أو انقر للاختيار' : 'اسحب ملف الدراسة هنا أو انقر للاختيار'}
                  error={fieldErrors.file}
                />
                <FieldError msg={fieldErrors.file} />
              </div>
            )}

            {needsBody && (
              <div className="space-y-1" data-color-mode="light">
                <div className="flex items-center justify-between gap-2">
                  <Label>المقال *</Label>
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-muted-foreground pt-2">الاتجاه:</span>
                    <Button
                      type="button" size="sm"
                      variant={articleDir === 'rtl' ? 'default' : 'outline'}
                      className="h-7 px-2 text-xs"
                      onClick={() => setArticleDir('rtl')}
                    >عربي</Button>
                    <Button
                      type="button" size="sm"
                      variant={articleDir === 'ltr' ? 'default' : 'outline'}
                      className="h-7 px-2 text-xs"
                      onClick={() => setArticleDir('ltr')}
                    >EN</Button>
                  </div>
                </div>
                <div dir={articleDir} className={cn('rounded-md border bg-background overflow-hidden', fieldErrors.body_markdown && 'border-destructive')}>
                  <MDEditor
                    value={form.body_markdown}
                    onChange={(v) => {
                      clearFieldError('body_markdown');
                      setForm({ ...form, body_markdown: v ?? '' });
                    }}
                    height={350}
                    preview="live"
                    textareaProps={{
                      placeholder: '# عنوان…\n\nنص المقال…',
                      dir: articleDir,
                      style: { textAlign: articleDir === 'rtl' ? 'right' : 'left' },
                    }}
                  />
                </div>
                <FieldError msg={fieldErrors.body_markdown} />
              </div>
            )}

            {needsImages && (
              <div className="space-y-2">
                <Label>الصور (معرض)</Label>
                <ImageDropzone
                  value={form.images}
                  existingImages={form.existing_images}
                  removedIds={form.removed_image_ids}
                  onChange={(items) => { clearFieldError('images'); setForm(prev => ({ ...prev, images: items })); }}
                  onToggleExisting={(id) => {
                    setForm(prev => ({
                      ...prev,
                      removed_image_ids: prev.removed_image_ids.includes(id)
                        ? prev.removed_image_ids.filter(x => x !== id)
                        : [...prev.removed_image_ids, id],
                    }));
                  }}
                  maxImages={20}
                  maxSizeMB={10}
                  error={fieldErrors.images}
                />
                <FieldError msg={fieldErrors.images} />
              </div>
            )}

            <div className="rounded-lg border bg-muted/30 p-3">
              <label
                htmlFor="is_published"
                className="flex items-center gap-3 cursor-pointer select-none"
              >
                <Checkbox
                  id="is_published"
                  checked={form.is_published}
                  onCheckedChange={(c) => setForm({ ...form, is_published: !!c })}
                />
                <div className="flex-1">
                  <div className="text-sm font-medium">منشورة (تظهر للطلاب)</div>
                  <div className="text-xs text-muted-foreground pt-2">
                    عند التفعيل، ستظهر هذه الورشة في صفحة الطالب فور الحفظ
                  </div>
                </div>
                <Badge variant={form.is_published ? 'default' : 'secondary'}>
                  {form.is_published ? 'منشور' : 'مسودة'}
                </Badge>
              </label>
            </div>

          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الورشة</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{deleteTarget?.title_ar}"؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse">
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90">حذف</AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}