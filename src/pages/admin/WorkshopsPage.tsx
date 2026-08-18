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
import { AudioUpload } from '@/components/ui/audio-upload';
import { ImageDropzone, type ImageItem, type ExistingImage } from '@/components/ui/image-dropzone';
import {
  RESOURCE_TYPE_LABELS,
  type PodcastSource, type ResourceType, type SupportingResource, type UploadedAudio,
} from '@/types/resource';
import type { SkillDomain } from '@/pages/admin/CategoriesPage';
import { useEnglishFields } from '@/hooks/useEnglishFields';

/** Sentinel for the optional المجال select — shadcn Select forbids an empty-string value. */
const NO_CATEGORY = 'none';
/** Sentinel for the "كل المجالات" filter option, for the same reason. */
const ALL_CATEGORIES = 'all';

interface FormState {
  id: number | null;
  title_ar: string;
  title_en: string;
  type: ResourceType;
  /** Category id as a string, or NO_CATEGORY. */
  category_id: string;
  description_ar: string;
  url: string;
  body_markdown: string;
  is_published: boolean;
  visible_to_students: boolean;
  visible_to_teachers: boolean;
  order: number;
  file: File | null;
  existing_file_name?: string | null;
  existing_file_url?: string | null;
  podcast_source: PodcastSource;
  /** Audio already staged on the server by AudioUpload; null until one is uploaded. */
  audio: UploadedAudio | null;
  images: ImageItem[];
  existing_images: ExistingImage[];
  removed_image_ids: Array<number | string>;
}

const emptyForm: FormState = {
  id: null,
  title_ar: '',
  title_en: '',
  type: 'video_youtube',
  category_id: NO_CATEGORY,
  description_ar: '',
  url: '',
  body_markdown: '',
  is_published: true,
  visible_to_students: true,
  visible_to_teachers: false,
  order: 0,
  file: null,
  existing_file_name: null,
  existing_file_url: null,
  podcast_source: 'link',
  audio: null,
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
  const [categories, setCategories] = useState<SkillDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string>(ALL_CATEGORIES);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<SupportingResource | null>(null);
  const [saving, setSaving] = useState(false);
  // Byte-level progress of the multipart save, so a 100MB PDF shows movement
  // instead of a button that sits on "جارٍ الحفظ…" for a minute.
  const [saveProgress, setSaveProgress] = useState<number | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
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
      toast.error('فشل تحميل المادة الإثرائية');
    } finally {
      setLoading(false);
    }
  }, []);

  // The domains that populate both the filter and the form's المجال select.
  const loadCategories = useCallback(async () => {
    try {
      const res = await adminApi.categories.list();
      const payload = res.data as unknown as SkillDomain[] | { data: SkillDomain[] };
      setCategories(Array.isArray(payload) ? payload : payload.data ?? []);
    } catch {
      toast.error('فشل تحميل المجالات');
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  // Both filters run client-side: the page already pulls the whole list (per_page 100)
  // and filters titles here, so narrowing by domain needs no extra request.
  const filtered = useMemo(
    () => items.filter(i => {
      if (search && !i.title_ar.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterCategoryId === ALL_CATEGORIES) return true;
      if (filterCategoryId === NO_CATEGORY) return !i.category_id;
      return i.category_id === Number(filterCategoryId);
    }),
    [items, search, filterCategoryId],
  );

  const openCreate = () => {
    // Pre-select the filtered domain so adding inside a filtered view is one less click.
    setForm({
      ...emptyForm,
      category_id: filterCategoryId === ALL_CATEGORIES ? NO_CATEGORY : filterCategoryId,
    });
    setFieldErrors({});
    setUploadingAudio(false);
    setArticleDir('rtl');
    setDialogOpen(true);
  };

  const openEdit = (r: SupportingResource) => {
    setForm({
      id: r.id,
      title_ar: r.title_ar,
      title_en: r.title_en ?? '',
      type: r.type,
      category_id: r.category_id ? String(r.category_id) : NO_CATEGORY,
      description_ar: r.description_ar ?? '',
      url: r.url ?? '',
      body_markdown: r.body_markdown ?? '',
      is_published: r.is_published,
      visible_to_students: r.visible_to_students ?? true,
      visible_to_teachers: r.visible_to_teachers ?? false,
      order: r.order,
      file: null,
      existing_file_name: r.file_url ? r.file_url.split('/').pop() ?? null : null,
      existing_file_url: r.file_url ?? null,
      // A stored file wins: dual-source types keep exactly one of link/file.
      podcast_source: (r.type === 'podcast' || r.type === 'journey_workshop') && r.file_url ? 'file' : 'link',
      audio: null,
      images: [],
      existing_images: r.files.map(f => ({
        id: f.id,
        url: f.file_url,
        caption: f.caption_ar,
      })),
      removed_image_ids: [],
    });
    setFieldErrors({});
    setUploadingAudio(false);
    setArticleDir(detectDir(r.body_markdown));
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSaveProgress(form.file || form.images.length > 0 ? 0 : null);
    const fd = new FormData();
    fd.append('title_ar', form.title_ar);
    if (form.title_en) fd.append('title_en', form.title_en);
    fd.append('type', form.type);
    // Empty string, not omitted: an edit that clears the domain must reach the backend,
    // which collapses '' back to null.
    fd.append('category_id', form.category_id === NO_CATEGORY ? '' : form.category_id);
    if (form.description_ar) fd.append('description_ar', form.description_ar);
    if (form.type === 'podcast' || form.type === 'journey_workshop') {
      fd.append('podcast_source', form.podcast_source);
      // Only send audio_path when a new file was staged — omitting it on edit tells the
      // backend to keep the audio already attached.
      if (form.type === 'podcast' && form.podcast_source === 'file' && form.audio) {
        fd.append('audio_path', form.audio.path);
      }
    }
    if (form.url && !((form.type === 'podcast' || form.type === 'journey_workshop') && form.podcast_source === 'file')) {
      fd.append('url', form.url);
    }
    if (form.body_markdown) fd.append('body_markdown', form.body_markdown);
    fd.append('is_published', form.is_published ? '1' : '0');
    fd.append('visible_to_students', form.visible_to_students ? '1' : '0');
    fd.append('visible_to_teachers', form.visible_to_teachers ? '1' : '0');
    fd.append('order', String(form.order));
    if (form.file) fd.append('file', form.file);
    form.images.forEach(img => fd.append('images[]', img.file));
    if (form.removed_image_ids.length > 0) {
      form.removed_image_ids.forEach(id => fd.append('removed_image_ids[]', String(id)));
    }

    const onProgress = (percent: number) => setSaveProgress(percent);

    try {
      if (form.id) {
        await adminApi.supportingResources.update(form.id, fd, { onProgress });
        toast.success('تم تحديث المادة الإثرائية');
      } else {
        await adminApi.supportingResources.create(fd, { onProgress });
        toast.success('تمت إضافة المادة الإثرائية');
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      handleFormError(err, setFieldErrors, 'فشل حفظ المادة الإثرائية');
    } finally {
      setSaving(false);
      setSaveProgress(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.supportingResources.remove(deleteTarget.id);
      toast.success('تم حذف المادة الإثرائية');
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

  const isPodcast = form.type === 'podcast';
  const isJourneyWorkshop = form.type === 'journey_workshop';
  const isDualSource = isPodcast || isJourneyWorkshop;
  const dualFromFile = isDualSource && form.podcast_source === 'file';
  const podcastFromFile = isPodcast && dualFromFile;
  const needsUrl = form.type === 'video_youtube' || form.type === 'link' || (isDualSource && !dualFromFile);
  const needsFile = form.type === 'pdf' || form.type === 'study' || (isJourneyWorkshop && dualFromFile);
  const needsBody = form.type === 'article';
  const needsImages = form.type === 'image';

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">المادة الإثرائية</h1>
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
          <Select value={filterCategoryId} onValueChange={setFilterCategoryId}>
            <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>كل المجالات</SelectItem>
              <SelectItem value={NO_CATEGORY}>بدون مجال</SelectItem>
              {categories.map(c => (
                <SelectItem key={c.id} value={String(c.id)}>{c.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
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
                  <TableHead className="text-right">المجال</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الترتيب</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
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
                      {r.category ? (
                        <Badge
                          variant="outline"
                          style={r.category.color
                            ? { borderColor: r.category.color, color: r.category.color }
                            : undefined}
                        >
                          {r.category.name_ar}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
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
            <DialogTitle>{form.id ? 'تعديل المادة الإثرائية' : 'إضافة ورشة'}</DialogTitle>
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
              <Label>المجال (اختياري)</Label>
              <Select
                value={form.category_id}
                onValueChange={(v) => { clearFieldError('category_id'); setForm({ ...form, category_id: v }); }}
              >
                <SelectTrigger className={cn(fieldErrors.category_id && 'border-destructive')}>
                  <SelectValue placeholder="اختر المجال" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CATEGORY}>بدون مجال (عام)</SelectItem>
                  {categories.map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full border shrink-0"
                          style={{ background: c.color ?? 'transparent' }}
                        />
                        {c.name_ar}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError msg={fieldErrors.category_id} />
            </div>

            <div className="space-y-1">
              <Label>الوصف</Label>
              <Textarea
                rows={3}
                value={form.description_ar}
                onChange={e => setForm({ ...form, description_ar: e.target.value })}
              />
            </div>

            {isDualSource && (
              <div className="space-y-2">
                <Label>{isJourneyWorkshop ? 'مصدر محتوى الورشة *' : 'مصدر البودكاست *'}</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(isJourneyWorkshop
                    ? ([
                        { value: 'link', label: 'رابط خارجي', hint: 'يفتح في تبويب جديد للطالب' },
                        { value: 'file', label: 'ملف PDF', hint: 'ارفع ملف الورشة من جهازك' },
                      ] as const)
                    : ([
                        { value: 'link', label: 'رابط خارجي', hint: 'سبوتيفاي · ساوندكلاود · رابط MP3' },
                        { value: 'file', label: 'ملف صوتي', hint: 'ارفع الحلقة من جهازك' },
                      ] as const)
                  ).map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        clearFieldError('url');
                        clearFieldError('audio_path');
                        clearFieldError('file');
                        setForm(prev => ({ ...prev, podcast_source: opt.value, file: null }));
                      }}
                      className={cn(
                        'rounded-lg border p-3 text-right transition-all',
                        form.podcast_source === opt.value
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'hover:border-primary/50 hover:bg-muted/50',
                      )}
                    >
                      <div className="text-sm font-medium">{opt.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{opt.hint}</div>
                    </button>
                  ))}
                </div>
                <FieldError msg={fieldErrors.podcast_source} />
              </div>
            )}

            {podcastFromFile && (
              <div className="space-y-2">
                <Label>الملف الصوتي *</Label>
                <AudioUpload
                  value={form.audio}
                  existing={
                    form.existing_file_url
                      ? { name: form.existing_file_name ?? 'الملف الحالي', url: form.existing_file_url }
                      : null
                  }
                  onChange={(audio) => {
                    clearFieldError('audio_path');
                    setForm(prev => ({ ...prev, audio }));
                  }}
                  onUploadingChange={setUploadingAudio}
                  maxSizeMB={50}
                  error={fieldErrors.audio_path}
                />
              </div>
            )}

            {needsUrl && (
              <div className="space-y-1">
                <Label>الرابط (URL) *</Label>
                <Input
                  dir="ltr"
                  className={cn(fieldErrors.url && 'border-destructive')}
                  value={form.url}
                  onChange={e => { clearFieldError('url'); setForm({ ...form, url: e.target.value }); }}
                  placeholder={
                    form.type === 'video_youtube' ? 'https://www.youtube.com/watch?v=...'
                      : isPodcast ? 'https://open.spotify.com/episode/... أو https://.../episode.mp3'
                      : 'https://...'
                  }
                />
                {isPodcast && (
                  <p className="text-xs text-muted-foreground">
                    روابط سبوتيفاي وساوندكلاود وآبل بودكاست ويوتيوب تُعرض داخل الصفحة، وروابط MP3 المباشرة تُشغَّل في المشغّل. أي رابط آخر يظهر كزر فتح.
                  </p>
                )}
                <FieldError msg={fieldErrors.url} />
              </div>
            )}

            {needsFile && (
              <div className="space-y-2">
                <Label>
                  ملف {form.type === 'study' ? 'الدراسة' : 'PDF'}
                  {(form.type === 'pdf' || form.type === 'journey_workshop') ? ' *' : ''}
                </Label>
                <FileDropzone
                  value={form.file}
                  existingFile={
                    form.existing_file_url
                      ? { name: form.existing_file_name ?? 'الملف الحالي', url: form.existing_file_url }
                      : null
                  }
                  onChange={f => { clearFieldError('file'); setForm({ ...form, file: f }); }}
                  accept={form.type === 'study'
                    ? '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                    : '.pdf,application/pdf'}
                  maxSizeMB={100}
                  label={form.type === 'study'
                    ? 'اسحب ملف الدراسة هنا أو انقر للاختيار'
                    : 'اسحب ملف PDF هنا أو انقر للاختيار'}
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

            <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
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
                  <div className="text-sm font-medium">منشورة</div>
                  <div className="text-xs text-muted-foreground pt-2">
                    عند التفعيل، تظهر المادة للأدوار المحددة أدناه
                  </div>
                </div>
                <Badge variant={form.is_published ? 'default' : 'secondary'}>
                  {form.is_published ? 'منشور' : 'مسودة'}
                </Badge>
              </label>

              <div className="border-t pt-3 space-y-2">
                <div className="text-xs font-medium text-muted-foreground">تظهر لـ</div>
                <label
                  htmlFor="visible_to_students"
                  className="flex items-center gap-3 cursor-pointer select-none"
                >
                  <Checkbox
                    id="visible_to_students"
                    checked={form.visible_to_students}
                    onCheckedChange={(c) => setForm({ ...form, visible_to_students: !!c })}
                  />
                  <span className="text-sm">طلاب</span>
                </label>
                <label
                  htmlFor="visible_to_teachers"
                  className="flex items-center gap-3 cursor-pointer select-none"
                >
                  <Checkbox
                    id="visible_to_teachers"
                    checked={form.visible_to_teachers}
                    onCheckedChange={(c) => setForm({ ...form, visible_to_teachers: !!c })}
                  />
                  <span className="text-sm">ميسرون</span>
                </label>
              </div>
            </div>

          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
            {/* The audio is referenced by the path the upload returns, so saving before it
                lands would store a reference to nothing. */}
            <Button onClick={save} disabled={saving || uploadingAudio}>
              {saving
                ? (saveProgress !== null && saveProgress < 100
                    ? `جارٍ الرفع… ${saveProgress}%`
                    : 'جارٍ الحفظ…')
                : uploadingAudio ? 'جارٍ رفع الملف…' : 'حفظ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف المادة الإثرائية</AlertDialogTitle>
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