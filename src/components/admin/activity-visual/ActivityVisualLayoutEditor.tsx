import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Image,
  Lock,
  Plus,
  Save,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteActivityVisualLayout,
  getActivityVisualLayout,
  removeActivityVisualLayoutBackground,
  updateActivityVisualLayout,
  uploadActivityVisualLayoutBackground,
} from '@/services/adminApiService';
import { extractFieldErrors } from '@/lib/field-errors';
import { cn } from '@/lib/utils';
import {
  assessmentButtonLabel,
  attendanceStatusText,
  bindingOptionsForActivity,
  bindingToValue,
  clamp,
  clampRect,
  defaultElement,
  defaultLayout,
  duplicateElement,
  elementStyle,
  isBindingAllowed,
  isTooSmallForWidth,
  normalizeElement,
  normalizeLayout,
  pageBackgroundUrl,
  primaryVisualPageKey,
  previewImageFilter,
  serializeLayout,
  SUPPORTED_VISUAL_ELEMENT_TYPES,
  validateLayoutForSave,
  visualLayoutPages,
  VISUAL_ELEMENT_LABELS,
  VISUAL_STATE_LABELS,
} from '@/lib/activity-visual-layout';
import type {
  ActivityVisualLayout,
  VisualBinding,
  VisualElementType,
  VisualLayoutElement,
  VisualLayoutState,
} from '@/types/activityVisualLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { FieldError } from '@/components/ui/field-error';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { STEP_TYPE_LABELS } from '@/types/journey';

interface ActivityVisualLayoutEditorProps {
  activity: {
    id: number;
    title_ar: string;
    title_en?: string;
    type: string;
    config_json?: Record<string, unknown> | null;
  };
}

type DragMode = 'move' | 'resize';

interface DragSession {
  mode: DragMode;
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  original: VisualLayoutElement;
}

const MAX_FILE_SIZE = 6 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/webp', 'image/png', 'image/jpeg'];
const PREVIEW_WIDTHS = {
  desktop: 920,
  tablet: 720,
  mobile: 390,
} as const;

const styleKeys = ['color', 'background_color', 'border_color', 'opacity', 'font_weight', 'radius'] as const;

function bindingFromValue(value: string, activityType: string, config?: Record<string, unknown> | null): VisualBinding | null {
  return bindingOptionsForActivity(activityType, config).find(option => option.value === value)?.binding ?? null;
}

async function imageDimensions(file: File): Promise<{ width: number; height: number; aspectRatio: number }> {
  return new Promise((resolve, reject) => {
    const img = document.createElement('img');
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight, aspectRatio: img.naturalWidth / img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر قراءة أبعاد الصورة'));
    };
    img.src = url;
  });
}

function elementPreviewText(element: VisualLayoutElement, previewState: VisualLayoutState): string {
  if (element.type === 'attendance_status') return attendanceStatusText(previewState);
  if (element.type === 'assessment_action') return assessmentButtonLabel(previewState);
  if (element.type === 'static_label') return element.label_ar || element.accessible_label_ar || 'نص ثابت';
  return element.placeholder_ar || VISUAL_ELEMENT_LABELS[element.type];
}

export function ActivityVisualLayoutEditor({ activity }: ActivityVisualLayoutEditorProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const [layout, setLayout] = useState<ActivityVisualLayout>(defaultLayout());
  const [original, setOriginal] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [previewState, setPreviewState] = useState<VisualLayoutState>('not_started');
  const [previewWidth, setPreviewWidth] = useState<keyof typeof PREVIEW_WIDTHS>('desktop');
  const [lastFile, setLastFile] = useState<{ name: string; width?: number; height?: number } | null>(null);
  const [activePageKey, setActivePageKey] = useState('default');

  const activityType = activity.type === 'assessment' && activity.config_json?.assessment_type === 'post' ? 'assessment_post' : activity.type;
  const bindings = useMemo(() => bindingOptionsForActivity(activityType, activity.config_json), [activityType, activity.config_json]);
  const pages = useMemo(() => visualLayoutPages(layout, activityType), [layout, activityType]);
  const activePage = pages.find(page => page.key === activePageKey) ?? pages[0];
  const activeBackgroundUrl = pageBackgroundUrl(layout, activityType, activePage?.key ?? 'default');
  const primaryPageKey = primaryVisualPageKey(activityType);
  const hasPagedCanvas = pages.length > 1;
  const visibleElements = layout.elements.filter(element => (element.page_key ?? primaryPageKey) === (activePage?.key ?? primaryPageKey));
  const selected = visibleElements.find(element => element.id === selectedId) ?? null;
  const dirty = original !== JSON.stringify(serializeLayout(layout));
  const tooSmall = visibleElements.some(element => isTooSmallForWidth(element, PREVIEW_WIDTHS[previewWidth]));

  const load = useCallback(async () => {
    setLoading(true);
    setFieldErrors({});
    try {
      const response = await getActivityVisualLayout(activity.id);
      const next = normalizeLayout(response.data);
      setLayout(next);
      setOriginal(JSON.stringify(serializeLayout(next)));
      setSelectedId(null);
      setLastFile(null);
    } catch {
      toast.error('فشل تحميل التصميم التفاعلي');
    } finally {
      setLoading(false);
    }
  }, [activity.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (activePageKey === 'default' && primaryPageKey !== 'default') {
      setActivePageKey(primaryPageKey);
      return;
    }
    if (!pages.some(page => page.key === activePageKey)) {
      setActivePageKey(pages.some(page => page.key === primaryPageKey) ? primaryPageKey : pages[0]?.key ?? 'default');
    }
  }, [activePageKey, pages, primaryPageKey]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const patchLayout = (patch: Partial<ActivityVisualLayout>) => {
    setLayout(prev => ({ ...prev, ...patch }));
  };

  const patchElement = (id: string, patch: Partial<VisualLayoutElement>) => {
    setLayout(prev => ({
      ...prev,
      elements: prev.elements.map(element => element.id === id ? normalizeElement({ ...element, ...patch }) : element),
    }));
  };

  const addElement = (type: VisualElementType) => {
    const element = { ...defaultElement(type, layout.elements.length, activityType, activity.config_json), page_key: activePage?.key ?? 'default' };
    setLayout(prev => ({ ...prev, elements: [...prev.elements, element] }));
    setSelectedId(element.id);
  };

  const removeElement = (id: string) => {
    setLayout(prev => ({ ...prev, elements: prev.elements.filter(element => element.id !== id) }));
    setSelectedId(prev => prev === id ? null : prev);
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const copy = { ...duplicateElement(selected, layout.elements.length), page_key: selected.page_key ?? activePage?.key ?? 'default' };
    setLayout(prev => ({ ...prev, elements: [...prev.elements, copy] }));
    setSelectedId(copy.id);
  };

  const startDrag = (event: ReactPointerEvent, element: VisualLayoutElement, mode: DragMode) => {
    if (element.locked) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(element.id);
    dragRef.current = {
      mode,
      id: element.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      original: element,
    };
    stageRef.current?.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const session = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!session || !rect) return;
    const dx = ((event.clientX - session.startX) / rect.width) * 100;
    const dy = ((event.clientY - session.startY) / rect.height) * 100;
    const next = session.mode === 'move'
      ? clampRect({ ...session.original, x: session.original.x + dx, y: session.original.y + dy })
      : clampRect({ ...session.original, width: session.original.width + dx, height: session.original.height + dy });
    patchElement(session.id, next);
  };

  const endDrag = (event: ReactPointerEvent) => {
    if (!dragRef.current) return;
    stageRef.current?.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  };

  const handleKeyMove = (event: React.KeyboardEvent, element: VisualLayoutElement) => {
    if (element.locked) return;
    const amount = event.shiftKey ? 1 : 0.25;
    const patch: Partial<VisualLayoutElement> = {};
    if (event.key === 'ArrowLeft') patch.x = element.x - amount;
    if (event.key === 'ArrowRight') patch.x = element.x + amount;
    if (event.key === 'ArrowUp') patch.y = element.y - amount;
    if (event.key === 'ArrowDown') patch.y = element.y + amount;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeElement(element.id);
      return;
    }
    if (Object.keys(patch).length === 0) return;
    event.preventDefault();
    patchElement(element.id, clampRect({ ...element, ...patch }));
  };

  const validateFile = async (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) return 'الملف يجب أن يكون WebP أو PNG أو JPEG';
    if (file.size > MAX_FILE_SIZE) return 'حجم الصورة يجب ألا يتجاوز 6MB';
    try {
      const dimensions = await imageDimensions(file);
      setLastFile({ name: file.name, width: dimensions.width, height: dimensions.height });
      if (dimensions.width < 800 || dimensions.height < 450) return 'أبعاد الصورة يجب ألا تقل عن 800×450';
      if (dimensions.width > 6000 || dimensions.height > 4000) return 'أبعاد الصورة يجب ألا تتجاوز 6000×4000';
      patchLayout({ aspect_ratio: dimensions.aspectRatio });
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'تعذر قراءة الصورة';
    }
  };

  const uploadFile = async (file: File | null) => {
    if (!file) return;
    const error = await validateFile(file);
    if (error) {
      toast.error(error);
      return;
    }
    setUploading(true);
    setFieldErrors({});
    try {
      const pageKey = hasPagedCanvas && activePage?.key !== primaryPageKey ? activePage?.key : null;
      const response = await uploadActivityVisualLayoutBackground(activity.id, file, pageKey);
      const next = normalizeLayout({ ...response.data, elements: layout.elements });
      setLayout(next);
      setOriginal(JSON.stringify(serializeLayout(next)));
      toast.success('تم رفع الصورة');
    } catch (error) {
      const errors = extractFieldErrors(error);
      setFieldErrors(errors);
      toast.error(Object.keys(errors).length ? 'تعذر رفع الصورة بسبب أخطاء في الملف' : 'فشل رفع الصورة');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    const clientErrors = validateLayoutForSave(layout, activityType, activity.config_json);
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      toast.error('راجع خصائص العناصر قبل الحفظ');
      return;
    }
    setSaving(true);
    setFieldErrors({});
    try {
      const response = await updateActivityVisualLayout(activity.id, serializeLayout(layout));
      const next = normalizeLayout(response.data);
      setLayout(next);
      setOriginal(JSON.stringify(serializeLayout(next)));
      toast.success('تم حفظ التصميم');
    } catch (error) {
      const errors = extractFieldErrors(error);
      setFieldErrors(errors);
      toast.error(Object.keys(errors).length ? 'يوجد أخطاء في التصميم' : 'فشل حفظ التصميم');
    } finally {
      setSaving(false);
    }
  };

  const removeBackground = async () => {
    if (!window.confirm('هل تريد إزالة صورة الخلفية؟ ستبقى العناصر كما هي.')) return;
    try {
      const pageKey = hasPagedCanvas && activePage?.key !== primaryPageKey ? activePage?.key : null;
      const response = await removeActivityVisualLayoutBackground(activity.id, pageKey);
      const next = normalizeLayout({ ...(response.data ?? layout), background_image_url: pageKey ? layout.background_image_url : null, elements: layout.elements });
      setLayout(next);
      setOriginal(JSON.stringify(serializeLayout(next)));
      setLastFile(null);
      toast.success('تمت إزالة الصورة');
    } catch {
      toast.error('فشل حذف الصورة');
    }
  };

  const deleteLayout = async () => {
    if (!window.confirm('هل تريد حذف التصميم التفاعلي بالكامل؟')) return;
    try {
      await deleteActivityVisualLayout(activity.id);
      const next = defaultLayout();
      setLayout(next);
      setOriginal(JSON.stringify(serializeLayout(next)));
      setSelectedId(null);
      setLastFile(null);
      toast.success('تم حذف التصميم');
    } catch {
      toast.error('فشل حذف التصميم');
    }
  };

  const discard = () => {
    if (dirty && !window.confirm('هل تريد إلغاء التغييرات غير المحفوظة؟')) return;
    load();
  };

  return (
    <TooltipProvider>
      <div className="space-y-5" dir="rtl">
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-muted/30 p-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{activity.title_ar}</h3>
              <Badge variant="outline">{STEP_TYPE_LABELS[activityType] ?? activityType}</Badge>
              <Badge variant={dirty ? 'default' : 'secondary'}>{dirty ? 'تغييرات غير محفوظة' : 'محفوظ'}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground pt-2">
              هذا التصميم مرتبط بهذا النشاط فقط، ويتم حفظه باستخدام رقم النشاط {activity.id}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={discard} disabled={loading}>
              <X className="h-4 w-4" />
              إلغاء التغييرات
            </Button>
            <Button size="sm" onClick={save} disabled={saving || loading}>
              <Save className="h-4 w-4" />
              {saving ? 'جار الحفظ' : 'حفظ التصميم'}
            </Button>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <section className="rounded-lg border bg-card p-4">
              {hasPagedCanvas && (
                <Tabs value={activePage?.key ?? primaryPageKey} onValueChange={value => { setActivePageKey(value); setSelectedId(null); }} className="mb-4">
                  <TabsList aria-label="صفحات التصميم" className="flex h-auto w-full flex-wrap justify-start gap-1">
                    {pages.map(page => (
                      <TabsTrigger key={page.key} value={page.key}>{page.title_ar}</TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-medium">صورة الخلفية</h4>
                  <p className="text-xs text-muted-foreground pt-2">WebP أو PNG أو JPEG، والحد الأقصى 6MB.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/webp,image/png,image/jpeg"
                    className="hidden"
                    onChange={event => uploadFile(event.target.files?.[0] ?? null)}
                  />
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    <Upload className="h-4 w-4" />
                    {activeBackgroundUrl ? 'استبدال الصورة' : 'رفع صورة'}
                  </Button>
                  {activeBackgroundUrl && (
                    <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={removeBackground}>
                      <Trash2 className="h-4 w-4" />
                      إزالة الصورة
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
                <div className="flex aspect-video items-center justify-center overflow-hidden rounded border bg-muted">
                  {activeBackgroundUrl ? (
                    <img src={activeBackgroundUrl} alt="صورة النشاط" className="h-full w-full object-cover" />
                  ) : (
                    <Image className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div className="space-y-1 text-sm">
                  <p>الحالة: {activeBackgroundUrl ? 'الصورة محفوظة' : 'لا توجد صورة'}</p>
                  {lastFile && <p className="text-muted-foreground">آخر ملف: {lastFile.name}</p>}
                  {lastFile?.width && <p className="text-muted-foreground">الأبعاد: {lastFile.width}×{lastFile.height}</p>}
                  {layout.aspect_ratio && <p className="text-muted-foreground">النسبة: {layout.aspect_ratio.toFixed(4)}</p>}
                  {uploading && <p className="text-primary">جار رفع الصورة...</p>}
                  <FieldError msg={fieldErrors.background_image ?? fieldErrors.visual_background} />
                </div>
              </div>
            </section>

            <section className="rounded-lg border bg-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-medium">المعاينة والتحريك</h4>
                  <p className="text-xs text-muted-foreground pt-2">الإحداثيات تحفظ كنسب مئوية من يسار وأعلى الصورة، ولا تنعكس مع RTL.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select value={previewState} onValueChange={value => setPreviewState(value as VisualLayoutState)}>
                    <SelectTrigger className="w-[190px]" aria-label="حالة المعاينة">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(VISUAL_STATE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Tabs value={previewWidth} onValueChange={value => setPreviewWidth(value as keyof typeof PREVIEW_WIDTHS)}>
                    <TabsList aria-label="عرض المعاينة">
                      <TabsTrigger value="desktop">سطح المكتب</TabsTrigger>
                      <TabsTrigger value="tablet">الجهاز اللوحي</TabsTrigger>
                      <TabsTrigger value="mobile">الجوال</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              </div>

              {tooSmall && (
                <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  بعض العناصر صغيرة في هذا العرض وقد يصعب استخدامها.
                </div>
              )}

              <div className="overflow-x-auto pb-2">
                <div
                  ref={stageRef}
                  tabIndex={-1}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={event => { if (event.target === stageRef.current) setSelectedId(null); }}
                  className="relative mx-auto overflow-hidden rounded-lg border bg-muted shadow-sm touch-none"
                  style={{
                    width: PREVIEW_WIDTHS[previewWidth],
                    maxWidth: '100%',
                    aspectRatio: String(activePage?.aspect_ratio || layout.aspect_ratio || 16 / 9),
                    direction: 'ltr',
                  }}
                >
                  {activeBackgroundUrl ? (
                    <img
                      src={activeBackgroundUrl}
                      alt="خلفية التصميم"
                      className={cn('absolute inset-0 h-full w-full select-none pointer-events-none', layout.image_fit === 'cover' ? 'object-cover' : 'object-contain')}
                      style={{ filter: previewImageFilter(layout, previewState) }}
                      draggable={false}
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground" dir="rtl">
                      ارفع صورة الخلفية أولا، ثم أضف العناصر فوقها.
                    </div>
                  )}

                  {layout.overlay_opacity > 0 && (
                    <div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: layout.overlay_opacity / 100 }} />
                  )}

                  {visibleElements.map(element => (
                    <button
                      key={element.id}
                      type="button"
                      aria-label={element.accessible_label_ar || VISUAL_ELEMENT_LABELS[element.type]}
                      onPointerDown={event => startDrag(event, element, 'move')}
                      onKeyDown={event => handleKeyMove(event, element)}
                      onClick={event => { event.stopPropagation(); setSelectedId(element.id); }}
                      className={cn(
                        'absolute flex items-center justify-center rounded border bg-background/85 p-1 text-xs shadow-sm outline-none ring-primary transition',
                        selectedId === element.id ? 'border-primary ring-2' : 'border-primary/40 hover:border-primary',
                        element.locked && 'cursor-not-allowed opacity-80',
                        !isBindingAllowed(element, activityType, activity.config_json) && 'border-destructive ring-destructive/30',
                      )}
                      style={{
                        ...elementStyle(element),
                        color: typeof element.style?.color === 'string' ? element.style.color : undefined,
                        backgroundColor: typeof element.style?.background_color === 'string' ? element.style.background_color : undefined,
                        borderColor: typeof element.style?.border_color === 'string' ? element.style.border_color : undefined,
                        opacity: element.style?.opacity != null ? Number(element.style.opacity) : undefined,
                        borderRadius: element.style?.radius != null ? Number(element.style.radius) : undefined,
                        fontWeight: element.style?.font_weight != null ? String(element.style.font_weight) : undefined,
                        fontSize: element.font_size,
                        textAlign: element.text_align,
                        direction: 'rtl',
                      }}
                    >
                      <span className="truncate">{elementPreviewText(element, previewState)}</span>
                      {selectedId === element.id && !element.locked && (
                        <span
                          role="presentation"
                          onPointerDown={event => startDrag(event, element, 'resize')}
                          className="absolute bottom-0 left-0 h-3 w-3 translate-x-1/2 translate-y-1/2 rounded-sm border bg-primary"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-lg border bg-card p-4">
              <h4 className="mb-3 font-medium">صندوق العناصر</h4>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORTED_VISUAL_ELEMENT_TYPES.map(type => (
                  <Button key={type} type="button" variant="outline" size="sm" className="justify-start text-xs" onClick={() => addElement(type)}>
                    <Plus className="h-3.5 w-3.5" />
                    {VISUAL_ELEMENT_LABELS[type]}
                  </Button>
                ))}
              </div>
              {bindings.length === 0 && (
                <p className="mt-3 rounded-md border border-dashed p-2 text-xs text-muted-foreground pt-2">
                  لا توجد روابط بيانات معتمدة لهذا النوع حاليا. استخدم النص الثابت فقط حتى يتوفر ربط لهذا النشاط.
                </p>
              )}
            </section>

            <section className="rounded-lg border bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className="font-medium">خصائص العنصر</h4>
                {selected && (
                  <div className="flex gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={duplicateSelected}>
                          <Copy className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>نسخ العنصر</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => patchElement(selected.id, { z_index: selected.z_index + 1 })}>
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>رفع للأمام</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => patchElement(selected.id, { z_index: selected.z_index - 1 })}>
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>إرسال للخلف</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>

              {!selected ? (
                <p className="text-sm text-muted-foreground">اختر عنصرا من اللوحة أو أضف عنصرا جديدا.</p>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="visual-id">id</Label>
                      <Input id="visual-id" value={selected.id} onChange={event => patchElement(selected.id, { id: event.target.value })} dir="ltr" />
                      <FieldError msg={fieldErrors[`elements.${layout.elements.indexOf(selected)}.id`]} />
                    </div>
                    <div className="space-y-1">
                      <Label>النوع</Label>
                      <Select value={selected.type} onValueChange={value => patchElement(selected.id, { type: value as VisualElementType, binding: null })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {SUPPORTED_VISUAL_ELEMENT_TYPES.map(type => (
                            <SelectItem key={type} value={type}>{VISUAL_ELEMENT_LABELS[type]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label>الربط</Label>
                    <Select
                      value={bindingToValue(selected.binding)}
                      onValueChange={value => patchElement(selected.id, { binding: value === 'none' ? null : bindingFromValue(value, activityType, activity.config_json) })}
                    >
                      <SelectTrigger className={cn(fieldErrors[`elements.${layout.elements.indexOf(selected)}.binding`] && 'border-destructive')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون ربط</SelectItem>
                        {bindings
                          .filter(option => !option.elementTypes || option.elementTypes.includes(selected.type))
                          .map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <FieldError msg={fieldErrors[`elements.${layout.elements.indexOf(selected)}.binding`]} />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {(['x', 'y', 'width', 'height'] as const).map(key => (
                      <div key={key} className="space-y-1">
                        <Label>{key}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={selected[key].toFixed(2)}
                          onChange={event => patchElement(selected.id, clampRect({ ...selected, [key]: Number(event.target.value) }))}
                          dir="ltr"
                        />
                      </div>
                    ))}
                    <div className="space-y-1">
                      <Label>z_index</Label>
                      <Input type="number" value={selected.z_index} onChange={event => patchElement(selected.id, { z_index: Number(event.target.value) })} dir="ltr" />
                    </div>
                    <div className="space-y-1">
                      <Label>حجم الخط</Label>
                      <Input type="number" min={8} max={72} value={selected.font_size ?? 16} onChange={event => patchElement(selected.id, { font_size: Number(event.target.value) })} />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>placeholder_ar</Label>
                      <Input value={selected.placeholder_ar ?? ''} onChange={event => patchElement(selected.id, { placeholder_ar: event.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label>accessible_label_ar</Label>
                      <Input value={selected.accessible_label_ar ?? ''} onChange={event => patchElement(selected.id, { accessible_label_ar: event.target.value })} />
                    </div>
                  </div>

                  {selected.type === 'static_label' && (
                    <div className="space-y-1">
                      <Label>النص</Label>
                      <Textarea rows={2} value={selected.label_ar ?? ''} onChange={event => patchElement(selected.id, { label_ar: event.target.value })} />
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>الحد الأدنى</Label>
                      <Input type="number" value={selected.min_length ?? ''} onChange={event => patchElement(selected.id, { min_length: event.target.value === '' ? null : Number(event.target.value) })} />
                    </div>
                    <div className="space-y-1">
                      <Label>الحد الأقصى</Label>
                      <Input type="number" value={selected.max_length ?? ''} onChange={event => patchElement(selected.id, { max_length: event.target.value === '' ? null : Number(event.target.value) })} />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>المحاذاة</Label>
                      <Select value={selected.text_align ?? 'right'} onValueChange={value => patchElement(selected.id, { text_align: value as 'right' | 'center' | 'left' })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="right">يمين</SelectItem>
                          <SelectItem value="center">وسط</SelectItem>
                          <SelectItem value="left">يسار</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2 pt-6">
                      <Switch checked={Boolean(selected.required)} onCheckedChange={value => patchElement(selected.id, { required: value })} />
                      <Label>مطلوب</Label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>النمط</Label>
                    {styleKeys.map(key => (
                      <div key={key} className="grid grid-cols-[120px_1fr] items-center gap-2">
                        <span className="text-xs text-muted-foreground pt-2">{key}</span>
                        <Input
                          value={String(selected.style?.[key] ?? '')}
                          onChange={event => patchElement(selected.id, { style: { ...selected.style, [key]: event.target.value } })}
                          dir="ltr"
                        />
                      </div>
                    ))}
                  </div>

                  {(selected.type === 'select' || selected.type === 'radio_group') && (
                    <div className="space-y-2">
                      <Label>الخيارات</Label>
                      {(selected.options ?? []).map((option, index) => (
                        <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                          <Input value={option.value} onChange={event => {
                            const options = [...(selected.options ?? [])];
                            options[index] = { ...option, value: event.target.value };
                            patchElement(selected.id, { options });
                          }} dir="ltr" />
                          <Input value={option.label_ar} onChange={event => {
                            const options = [...(selected.options ?? [])];
                            options[index] = { ...option, label_ar: event.target.value };
                            patchElement(selected.id, { options });
                          }} />
                          <Button variant="ghost" size="icon" onClick={() => patchElement(selected.id, { options: (selected.options ?? []).filter((_, i) => i !== index) })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={() => patchElement(selected.id, { options: [...(selected.options ?? []), { value: `option_${(selected.options?.length ?? 0) + 1}`, label_ar: 'خيار' }] })}>
                        <Plus className="h-4 w-4" />
                        إضافة خيار
                      </Button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <Button variant="outline" size="sm" onClick={() => patchElement(selected.id, { locked: !selected.locked })}>
                      {selected.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                      {selected.locked ? 'إلغاء القفل' : 'قفل الموضع'}
                    </Button>
                    <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => removeElement(selected.id)}>
                      <Trash2 className="h-4 w-4" />
                      حذف
                    </Button>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-lg border bg-card p-4">
              <h4 className="mb-3 font-medium">إعدادات التصميم</h4>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>طريقة عرض الصورة</Label>
                  <Select value={layout.image_fit} onValueChange={value => patchLayout({ image_fit: value as 'contain' | 'cover' })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="contain">احتواء كامل الصورة</SelectItem>
                      <SelectItem value="cover">ملء المساحة</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>تأثير الحالة قبل الإكمال</Label>
                  <Select value={layout.pending_effect} onValueChange={value => patchLayout({ pending_effect: value as 'none' | 'grayscale' })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">بدون تأثير</SelectItem>
                      <SelectItem value="grayscale">تدرج رمادي</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>شفافية الطبقة فوق الصورة</Label>
                  <Input type="number" min={0} max={100} value={layout.overlay_opacity} onChange={event => patchLayout({ overlay_opacity: clamp(Number(event.target.value), 0, 100) })} />
                </div>
                <Button variant="outline" className="w-full text-destructive hover:text-destructive" onClick={deleteLayout}>
                  <Trash2 className="h-4 w-4" />
                  حذف التصميم
                </Button>
              </div>
            </section>

            {Object.keys(fieldErrors).length > 0 && (
              <section className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <h4 className="mb-2 font-medium text-destructive">أخطاء التحقق</h4>
                <ul className="space-y-1 text-xs text-destructive">
                  {Object.entries(fieldErrors).map(([key, message]) => (
                    <li key={key}>{key}: {message}</li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </TooltipProvider>
  );
}
