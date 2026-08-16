import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import MDEditor from '@uiw/react-md-editor';
import '@uiw/react-md-editor/markdown-editor.css';
import '@uiw/react-markdown-preview/markdown.css';
import {
  ArrowRight, Copy, GripVertical, Image as ImageIcon, ImageOff, Info, Loader2, Plus, Save, Trash2,
  Type, Upload, Video, X,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { DocBlocksRenderer } from '@/components/docs/DocBlocksRenderer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { adminApi } from '@/services/adminApiService';
import type { DocBlock } from '@/services/docsApiService';

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const inner = (payload as { data?: T[] })?.data;
  return Array.isArray(inner) ? inner : [];
}

function unwrapOne<T>(payload: unknown): T {
  const inner = (payload as { data?: T })?.data;
  return (inner ?? payload) as T;
}

const AUDIENCES = [
  { key: 'visible_to_public', label: 'عام (زوّار)' },
  { key: 'visible_to_students', label: 'طلاب' },
  { key: 'visible_to_teachers', label: 'ميسّرون' },
  { key: 'visible_to_managers', label: 'منسّقون' },
] as const;

const NO_SECTION = 'none';

/**
 * Mirrors App\Domain\Docs\DocBlocksValidator::resolveEmbed so the live preview
 * can show a video before the save round-trip. The server stays the authority —
 * it recomputes this on save and rejects anything it cannot resolve.
 */
function resolveEmbed(url: string): { provider: 'youtube' | 'vimeo'; embed_id: string } | null {
  const youtube = [
    /youtube\.com\/watch\?(?:.*&)?v=([\w-]+)/i,
    /youtu\.be\/([\w-]+)/i,
    /youtube\.com\/embed\/([\w-]+)/i,
    /youtube\.com\/shorts\/([\w-]+)/i,
  ];
  for (const pattern of youtube) {
    const match = url.match(pattern);
    if (match) return { provider: 'youtube', embed_id: match[1] };
  }
  for (const pattern of [/vimeo\.com\/video\/(\d+)/i, /vimeo\.com\/(\d+)/i]) {
    const match = url.match(pattern);
    if (match) return { provider: 'vimeo', embed_id: match[1] };
  }
  return null;
}

const newId = () => `blk-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Thumbnail + drop target for an image block.
 *
 * Without it the block is a bare path field, so a typo or a moved file looks
 * identical to a working image until someone scrolls the preview column. The
 * `broken` state exists for exactly that: a URL that is set but does not
 * resolve should say so here, where the path is being edited.
 */
function ImageDropZone({
  url,
  alt,
  uploading,
  onPick,
  onDropFile,
  onClear,
}: {
  url: string;
  alt: string | null;
  uploading: boolean;
  onPick: () => void;
  onDropFile: (file: File) => void;
  onClear: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [broken, setBroken] = useState(false);

  // A fresh URL deserves a fresh verdict — otherwise a fixed path stays marked
  // broken until the page reloads.
  useEffect(() => setBroken(false), [url]);

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file?.type.startsWith('image/')) onDropFile(file);
  };

  if (!url) {
    return (
      <button
        type="button"
        onClick={onPick}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          'flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-colors',
          dragOver ? 'border-[#38a093] bg-[#38a093]/[0.06]' : 'border-border hover:border-[#38a093]/50',
        )}
      >
        {uploading ? (
          <Loader2 className="h-6 w-6 animate-spin text-[#38a093]" />
        ) : (
          <ImageIcon className="h-6 w-6 text-muted-foreground" />
        )}
        <span className="text-sm text-muted-foreground">
          {uploading ? 'جارٍ الرفع…' : 'اسحب صورة هنا أو اضغط للاختيار'}
        </span>
        <span className="text-[11px] text-muted-foreground/70">PNG أو JPG أو WEBP أو GIF — حتى ٨ ميجابايت</span>
      </button>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        'group relative overflow-hidden rounded-xl border bg-muted/30',
        dragOver ? 'border-[#38a093]' : 'border-border',
      )}
    >
      {broken ? (
        <div className="flex h-40 flex-col items-center justify-center gap-2 text-center">
          <ImageOff className="h-6 w-6 text-destructive" />
          <span className="text-sm text-destructive">تعذّر تحميل الصورة من هذا المسار</span>
          <span dir="ltr" className="max-w-full truncate px-4 text-[11px] text-muted-foreground">{url}</span>
        </div>
      ) : (
        <img
          src={url}
          alt={alt ?? ''}
          className="mx-auto max-h-56 w-auto object-contain"
          onError={() => setBroken(true)}
        />
      )}

      <div className="absolute left-2 top-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <Button type="button" size="icon" variant="secondary" className="h-7 w-7" onClick={onPick} aria-label="استبدال الصورة">
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        </Button>
        <Button type="button" size="icon" variant="secondary" className="h-7 w-7" onClick={onClear} aria-label="إزالة الصورة">
          <X className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </div>
    </div>
  );
}

function blankBlock(type: DocBlock['type']): DocBlock {
  const id = newId();
  if (type === 'image') return { id, type, url: '', alt: null, caption: null, size: 'full' };
  if (type === 'video') return { id, type, provider: 'youtube', url: '', embed_id: '', caption: null };
  if (type === 'callout') return { id, type, variant: 'info', markdown: '' };
  return { id, type: 'rich_text', markdown: '' };
}

const BLOCK_KINDS = [
  { type: 'rich_text' as const, label: 'نص', Icon: Type },
  { type: 'image' as const, label: 'صورة', Icon: ImageIcon },
  { type: 'video' as const, label: 'فيديو', Icon: Video },
  { type: 'callout' as const, label: 'تنبيه', Icon: Info },
];

interface Meta {
  title_ar: string;
  summary_ar: string;
  section_id: number | null;
  is_published: boolean;
  visible_to_public: boolean;
  visible_to_students: boolean;
  visible_to_teachers: boolean;
  visible_to_managers: boolean;
}

export default function DocEditorPage() {
  const { id } = useParams<{ id: string }>();
  const docId = Number(id);
  const navigate = useNavigate();

  const [meta, setMeta] = useState<Meta>({
    title_ar: '', summary_ar: '', section_id: null, is_published: true,
    visible_to_public: false, visible_to_students: true, visible_to_teachers: false, visible_to_managers: false,
  });
  const [blocks, setBlocks] = useState<DocBlock[]>([]);
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [sections, setSections] = useState<{ id: number; title_ar: string | null }[]>([]);
  const [allTags, setAllTags] = useState<{ id: number; name_ar: string | null; color: string | null }[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const clearFieldError = (f: string) =>
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[f];
      return next;
    });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [docRes, sectionsRes, tagsRes] = await Promise.all([
        adminApi.docs.get(docId),
        adminApi.docSections.list(),
        adminApi.docTags.list(),
      ]);
      const doc = unwrapOne<{
        title_ar: string | null; summary_ar: string | null; section_id: number | null;
        is_published: boolean; visible_to_public: boolean; visible_to_students: boolean;
        visible_to_teachers: boolean; visible_to_managers: boolean;
        blocks: DocBlock[]; tags?: { id: number }[];
      }>(docRes.data);

      setMeta({
        title_ar: doc.title_ar ?? '',
        summary_ar: doc.summary_ar ?? '',
        section_id: doc.section_id,
        is_published: doc.is_published,
        visible_to_public: doc.visible_to_public,
        visible_to_students: doc.visible_to_students,
        visible_to_teachers: doc.visible_to_teachers,
        visible_to_managers: doc.visible_to_managers,
      });
      setBlocks(Array.isArray(doc.blocks) ? doc.blocks : []);
      setTagIds((doc.tags ?? []).map((t) => t.id));
      setSections(unwrapList(sectionsRes.data));
      setAllTags(unwrapList(tagsRes.data));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المستند');
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    if (Number.isFinite(docId)) load();
  }, [docId, load]);

  /* ── Block operations ──────────────────────────────────────────────── */

  const patchBlock = (blockId: string, patch: Partial<DocBlock>) =>
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? ({ ...b, ...patch } as DocBlock) : b)));

  const addBlock = (type: DocBlock['type']) => setBlocks((prev) => [...prev, blankBlock(type)]);

  const duplicateBlock = (blockId: string) =>
    setBlocks((prev) => {
      const index = prev.findIndex((b) => b.id === blockId);
      if (index === -1) return prev;
      const copy = { ...prev[index], id: newId() } as DocBlock;
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });

  const removeBlock = (blockId: string) => setBlocks((prev) => prev.filter((b) => b.id !== blockId));

  const handleDragOver = (event: React.DragEvent, targetId: string) => {
    event.preventDefault();
    if (draggingId === null || draggingId === targetId) return;
    setBlocks((prev) => {
      const from = prev.findIndex((b) => b.id === draggingId);
      const to = prev.findIndex((b) => b.id === targetId);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const uploadBlockImage = async (blockId: string, file: File) => {
    setUploadingId(blockId);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await adminApi.docs.uploadImage(docId, formData);
      const { url } = unwrapOne<{ url: string }>(res.data);
      patchBlock(blockId, { url } as Partial<DocBlock>);
      toast.success('تم رفع الصورة');
    } catch (err) {
      console.error(err);
      toast.error('فشل رفع الصورة');
    } finally {
      setUploadingId(null);
      const input = fileInputs.current[blockId];
      if (input) input.value = '';
    }
  };

  const save = async () => {
    setSaving(true);
    setFieldErrors({});
    try {
      await adminApi.docs.update(docId, { ...meta, blocks, tag_ids: tagIds });
      toast.success('تم حفظ المستند');
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ المستند');
    } finally {
      setSaving(false);
    }
  };

  /** Blocks that are still blank would fail server validation, so keep them out of the preview. */
  const previewBlocks = blocks.filter((b) => {
    if (b.type === 'image') return Boolean(b.url);
    if (b.type === 'video') return Boolean(b.embed_id);
    return true;
  });

  if (loading) {
    return (
      <AdminLayout title="تحرير المستند">
        <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-[#38a093]" /></div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="تحرير المستند">
      <div dir="rtl" className="space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin/docs')} aria-label="رجوع">
              <ArrowRight className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">{meta.title_ar || 'مستند بلا عنوان'}</h1>
              <p className="text-xs text-muted-foreground">{blocks.length} بلوك</p>
            </div>
          </div>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span className="mr-2">حفظ</span>
          </Button>
        </div>

        <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
          {/* ── Editor column ───────────────────────────────────────── */}
          <div className="space-y-4">
            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <div className="space-y-2">
                <Label>العنوان</Label>
                <Input
                  className={cn(fieldErrors.title_ar && 'border-destructive')}
                  value={meta.title_ar}
                  onChange={(e) => { clearFieldError('title_ar'); setMeta({ ...meta, title_ar: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.title_ar} />
              </div>
              <div className="space-y-2">
                <Label>الملخص</Label>
                <Textarea
                  rows={2}
                  className={cn(fieldErrors.summary_ar && 'border-destructive')}
                  value={meta.summary_ar}
                  onChange={(e) => { clearFieldError('summary_ar'); setMeta({ ...meta, summary_ar: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.summary_ar} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>القسم</Label>
                  <Select
                    value={meta.section_id ? String(meta.section_id) : NO_SECTION}
                    onValueChange={(v) => setMeta({ ...meta, section_id: v === NO_SECTION ? null : Number(v) })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SECTION}>بدون قسم</SelectItem>
                      {sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.title_ar}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-end gap-2 pb-2 text-sm">
                  <Switch checked={meta.is_published} onCheckedChange={(v) => setMeta({ ...meta, is_published: v })} />
                  منشور
                </label>
              </div>

              <div className="space-y-2">
                <Label>الجمهور</Label>
                <div className="grid grid-cols-2 gap-2">
                  {AUDIENCES.map((a) => (
                    <label key={a.key} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                      <Switch checked={meta[a.key]} onCheckedChange={(v) => setMeta({ ...meta, [a.key]: v })} />
                      {a.label}
                    </label>
                  ))}
                </div>
              </div>

              {allTags.length > 0 ? (
                <div className="space-y-2">
                  <Label>الوسوم</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.map((tag) => {
                      const active = tagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setTagIds((prev) => (active ? prev.filter((t) => t !== tag.id) : [...prev, tag.id]))
                          }
                          className={cn(
                            'rounded-full border px-2.5 py-1 text-xs transition-colors',
                            active ? 'border-transparent bg-[#38a093] text-white' : 'border-border text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {tag.name_ar}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>

            {/* ── Blocks ───────────────────────────────────────────── */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">المحتوى</span>
                <span className="text-xs text-muted-foreground">— اسحب البلوكات لإعادة الترتيب</span>
                <div className="mr-auto flex flex-wrap gap-1.5">
                  {BLOCK_KINDS.map(({ type, label, Icon }) => (
                    <Button key={type} type="button" variant="outline" size="sm" onClick={() => addBlock(type)}>
                      <Icon className="ml-1 h-3.5 w-3.5" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              {blocks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                  أضف أول بلوك من الأزرار بالأعلى.
                </div>
              ) : (
                blocks.map((block, index) => (
                  <div
                    key={block.id}
                    draggable
                    onDragStart={() => setDraggingId(block.id)}
                    onDragOver={(e) => handleDragOver(e, block.id)}
                    onDragEnd={() => setDraggingId(null)}
                    className={cn(
                      'space-y-3 rounded-xl border border-border bg-card p-4 transition-opacity',
                      draggingId === block.id && 'opacity-50',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground active:cursor-grabbing" />
                      <span className="text-xs font-semibold text-muted-foreground">
                        {index + 1}. {BLOCK_KINDS.find((k) => k.type === block.type)?.label}
                      </span>
                      <div className="mr-auto flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => duplicateBlock(block.id)} aria-label="نسخ">
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => removeBlock(block.id)} aria-label="حذف">
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>

                    {block.type === 'callout' ? (
                      <Select
                        value={block.variant}
                        onValueChange={(v) => patchBlock(block.id, { variant: v as 'info' | 'tip' | 'warning' } as Partial<DocBlock>)}
                      >
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="info">معلومة</SelectItem>
                          <SelectItem value="tip">نصيحة</SelectItem>
                          <SelectItem value="warning">تحذير</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : null}

                    {block.type === 'rich_text' || block.type === 'callout' ? (
                      <div data-color-mode="light" dir="rtl" className="overflow-hidden rounded-md border border-border">
                        <MDEditor
                          value={block.markdown}
                          onChange={(v) => patchBlock(block.id, { markdown: v ?? '' } as Partial<DocBlock>)}
                          height={220}
                          preview="edit"
                          textareaProps={{ placeholder: 'اكتب النص… يدعم **عريض** و- قوائم و[روابط](/journey)', dir: 'rtl' }}
                        />
                      </div>
                    ) : null}

                    {block.type === 'image' ? (
                      <div className="space-y-3">
                        <input
                          ref={(el) => { fileInputs.current[block.id] = el; }}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) uploadBlockImage(block.id, file);
                          }}
                        />

                        {/* The thumbnail is the point of this panel: an admin
                            pasting a path needs to see whether it resolves
                            without hunting for it in the preview column. */}
                        <ImageDropZone
                          url={block.url}
                          alt={block.alt}
                          uploading={uploadingId === block.id}
                          onPick={() => fileInputs.current[block.id]?.click()}
                          onDropFile={(file) => uploadBlockImage(block.id, file)}
                          onClear={() => patchBlock(block.id, { url: '' } as Partial<DocBlock>)}
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={uploadingId === block.id}
                            onClick={() => fileInputs.current[block.id]?.click()}
                          >
                            {uploadingId === block.id ? (
                              <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="ml-1 h-3.5 w-3.5" />
                            )}
                            {block.url ? 'استبدال الصورة' : 'رفع صورة'}
                          </Button>
                          <Select
                            value={block.size}
                            onValueChange={(v) => patchBlock(block.id, { size: v as 'full' | 'wide' | 'narrow' } as Partial<DocBlock>)}
                          >
                            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="full">عرض كامل</SelectItem>
                              <SelectItem value="wide">متوسط</SelectItem>
                              <SelectItem value="narrow">ضيق</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Input
                          dir="ltr"
                          placeholder="/docs-media/student/home.png"
                          value={block.url}
                          onChange={(e) => patchBlock(block.id, { url: e.target.value } as Partial<DocBlock>)}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Input
                            placeholder="نص بديل (alt)"
                            value={block.alt ?? ''}
                            onChange={(e) => patchBlock(block.id, { alt: e.target.value || null } as Partial<DocBlock>)}
                          />
                          <Input
                            placeholder="تعليق أسفل الصورة"
                            value={block.caption ?? ''}
                            onChange={(e) => patchBlock(block.id, { caption: e.target.value || null } as Partial<DocBlock>)}
                          />
                        </div>
                      </div>
                    ) : null}

                    {block.type === 'video' ? (
                      <div className="space-y-2">
                        <Input
                          dir="ltr"
                          placeholder="https://youtu.be/…  أو  https://vimeo.com/…"
                          value={block.url}
                          onChange={(e) => {
                            const url = e.target.value;
                            const embed = resolveEmbed(url);
                            patchBlock(block.id, {
                              url,
                              provider: embed?.provider ?? 'youtube',
                              embed_id: embed?.embed_id ?? '',
                            } as Partial<DocBlock>);
                          }}
                        />
                        {block.url && !block.embed_id ? (
                          <p className="text-xs text-destructive">لم يتم التعرّف على الرابط — يجب أن يكون من يوتيوب أو Vimeo.</p>
                        ) : null}
                        <Input
                          placeholder="تعليق أسفل الفيديو"
                          value={block.caption ?? ''}
                          onChange={(e) => patchBlock(block.id, { caption: e.target.value || null } as Partial<DocBlock>)}
                        />
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>
          </div>

          {/* ── Live preview ────────────────────────────────────────── */}
          <div className="space-y-2 xl:sticky xl:top-4">
            <Label>معاينة مباشرة</Label>
            <div className="max-h-[calc(100vh-9rem)] overflow-y-auto rounded-xl border border-border bg-card p-6">
              <header className="mb-5 border-b border-border pb-4">
                <h2 className="text-2xl font-bold">{meta.title_ar || 'عنوان المستند'}</h2>
                {meta.summary_ar ? <p className="mt-1.5 text-muted-foreground">{meta.summary_ar}</p> : null}
              </header>
              <DocBlocksRenderer blocks={previewBlocks} />
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
