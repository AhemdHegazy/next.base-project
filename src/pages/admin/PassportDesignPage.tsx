import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Check, Download, FileDown, Plus, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { laravelGet, LaravelApiError } from '@/integrations/laravel/client';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PassportRender, passportFieldStyle } from '@/components/passport/PassportRender';
import {
  PassportDesignCategoryEntry,
  PASSPORT_FALLBACK_COLOR,
  FieldPosition,
  PassportFieldKey,
  PassportAlign,
  PassportFont,
  PASSPORT_FIELD_LABELS,
  PASSPORT_FIELD_KEYS,
  PASSPORT_FONTS,
  DEFAULT_FIELD_POSITION,
} from '@/types/passport';

interface DesignForm {
  cover_color: string;
  cover_image: File | null;
  cover_image_preview: string | null;
  inner_image: File | null;
  inner_image_preview: string | null;
  badge_image: File | null;
  badge_image_preview: string | null;
  field_positions: FieldPosition[];
}

const emptyForm = (fallbackColor?: string | null): DesignForm => ({
  cover_color: fallbackColor ?? PASSPORT_FALLBACK_COLOR,
  cover_image: null,
  cover_image_preview: null,
  inner_image: null,
  inner_image_preview: null,
  badge_image: null,
  badge_image_preview: null,
  field_positions: [],
});

type ImageKind = 'cover' | 'inner' | 'badge';

interface UploadProgress {
  loading: boolean;
  progress: number;
  error?: string;
}

interface RefItem {
  id: number;
  name: string;
}

interface SampleValues {
  student_name: string;
  role: string;
  future_path: string;
  school: string;
  city: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

async function compressImage(file: File, maxWidth = 1600, quality = 0.9): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    img.onload = () => {
      let { width, height } = img;
      if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      if (!ctx) { resolve(file); return; }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        blob => {
          if (!blob) { resolve(file); return; }
          const compressed = new File([blob], file.name.replace(/\.\w+$/, '.jpg'), {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(compressed.size < file.size ? compressed : file);
        },
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}

function ImagePickerTile({
  label,
  hint,
  value,
  preview,
  onChange,
  onClear,
  square,
  uploading,
  error,
}: {
  label: string;
  hint?: string;
  value: File | null;
  preview: string | null;
  onChange: (f: File | null) => void;
  onClear: () => void;
  square?: boolean;
  uploading: UploadProgress;
  error?: string;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File | null) => {
    if (!f) { onChange(null); return; }
    if (!f.type.startsWith('image/')) {
      onChange(null);
      return;
    }
    onChange(f);
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => handleFile(e.target.files?.[0] ?? null)}
      />

      {!preview && !uploading.loading && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDrop={e => {
            e.preventDefault();
            setIsDragOver(false);
            handleFile(e.dataTransfer.files?.[0] ?? null);
          }}
          onDragOver={e => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={e => { e.preventDefault(); setIsDragOver(false); }}
          className={cn(
            'w-full rounded-xl border-2 border-dashed bg-muted/40 p-4',
            'flex flex-col items-center justify-center gap-2 text-center transition-all',
            'hover:border-primary/60 hover:bg-primary/5',
            isDragOver && 'border-primary bg-primary/10 scale-[1.01]',
            error && 'border-destructive/60 bg-destructive/5',
            square ? 'aspect-square' : 'aspect-[297/210]',
          )}
        >
          <div className="h-9 w-9 rounded-full bg-background border flex items-center justify-center shadow-sm">
            <Download className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-xs font-medium">اسحب الصورة أو انقر للاختيار</div>
          {hint && <div className="text-[10px] text-muted-foreground">{hint}</div>}
        </button>
      )}

      {uploading.loading && (
        <div className={cn('rounded-xl border bg-card p-3 space-y-2 shadow-sm', square ? 'aspect-square' : 'aspect-[297/210]', 'flex flex-col justify-center')}>
          <div className="text-xs font-medium">جارٍ تجهيز الصورة…</div>
          <Progress value={uploading.progress} className="h-1.5" />
          <div className="text-[10px] text-muted-foreground text-left tabular-nums">{uploading.progress}%</div>
        </div>
      )}

      {preview && !uploading.loading && (
        <div className={cn(
          'group relative rounded-xl border bg-card overflow-hidden shadow-sm',
          square ? 'aspect-square' : 'aspect-[297/210]',
        )}>
          <img src={preview} alt={label} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <button
            type="button"
            onClick={onClear}
            className="absolute top-1.5 left-1.5 h-7 w-7 rounded-full bg-destructive text-destructive-foreground shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:scale-110"
            aria-label="حذف الصورة"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          {value && (
            <div className="absolute bottom-1.5 right-1.5 bg-background/85 backdrop-blur rounded px-1.5 py-0.5 text-[10px] font-medium max-w-[80%] truncate">
              {value.name}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/**
 * Drag-and-drop placement stage for one category: the inner image fills a
 * relative stage, a palette adds/toggles the six fields, and each placed chip
 * can be dragged (percentages) and tuned in the inspector. The chips use the
 * exact same positioning math as the read-only preview and the PDF blade.
 */
function PlacementEditor({
  innerImageUrl,
  positions,
  chipValue,
  selectedKey,
  onSelect,
  onAdd,
  onRemove,
  onUpdate,
}: {
  innerImageUrl: string | null;
  positions: FieldPosition[];
  chipValue: (key: PassportFieldKey) => string;
  selectedKey: PassportFieldKey | null;
  onSelect: (key: PassportFieldKey | null) => void;
  onAdd: (key: PassportFieldKey) => void;
  onRemove: (key: PassportFieldKey) => void;
  onUpdate: (key: PassportFieldKey, patch: Partial<FieldPosition>) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<PassportFieldKey | null>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setHeight(entry.contentRect.height);
    });
    ro.observe(el);
    setHeight(el.getBoundingClientRect().height);
    return () => ro.disconnect();
  }, []);

  const startDrag = (e: ReactPointerEvent, key: PassportFieldKey) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect(key);
    draggingRef.current = key;
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const onMove = (e: ReactPointerEvent) => {
    const key = draggingRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!key || !rect) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    onUpdate(key, { x: round1(x), y: round1(y) });
  };

  const endDrag = (e: ReactPointerEvent) => {
    if (draggingRef.current) {
      stageRef.current?.releasePointerCapture(e.pointerId);
      draggingRef.current = null;
    }
  };

  const selected = positions.find(p => p.key === selectedKey) ?? null;

  return (
    <div className="space-y-4" dir="rtl">
      {/* Field palette */}
      <div className="flex flex-wrap gap-2">
        {PASSPORT_FIELD_KEYS.map(key => {
          const placed = positions.some(p => p.key === key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => (placed ? onSelect(key) : onAdd(key))}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                placed
                  ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
                  : 'border-dashed bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
                selectedKey === key && placed && 'ring-2 ring-primary/40',
              )}
            >
              {placed ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {PASSPORT_FIELD_LABELS[key]}
            </button>
          );
        })}
      </div>

      {/* Stage */}
      <div
        ref={stageRef}
        onPointerMove={onMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={(e) => { if (e.target === stageRef.current) onSelect(null); }}
        className="relative w-full overflow-hidden rounded-lg border bg-muted touch-none"
        style={{ aspectRatio: `${297} / ${210}` }}
      >
        {innerImageUrl ? (
          <img
            src={innerImageUrl}
            alt="الصفحة الداخلية"
            className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none"
            draggable={false}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            ارفع «الصورة الداخلية» أولاً، ثم أضف الحقول واسحبها إلى أماكنها فوق الصورة
          </div>
        )}

        {positions.map((f) => {
          const label = chipValue(f.key) || PASSPORT_FIELD_LABELS[f.key];
          return (
            <div
              key={f.key}
              onPointerDown={(e) => startDrag(e, f.key)}
              style={{ ...passportFieldStyle(f, height), cursor: 'move' }}
              className={cn(
                'select-none rounded px-1 ring-1 ring-primary/40 hover:ring-primary',
                f.key === selectedKey && 'ring-2 ring-primary bg-primary/5',
              )}
            >
              {label}
            </div>
          );
        })}
      </div>

      {/* Inspector for the selected field */}
      {selected ? (
        <div className="rounded-lg border bg-muted/30 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">
              الحقل: <span className="text-primary">{PASSPORT_FIELD_LABELS[selected.key]}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => onRemove(selected.key)}
            >
              <Trash2 className="h-3.5 w-3.5 ml-1" />
              حذف من التصميم
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">حجم الخط ({selected.font_pct.toFixed(1)}٪)</Label>
              <Slider
                value={[selected.font_pct]}
                min={0.5}
                max={12}
                step={0.1}
                onValueChange={([v]) => onUpdate(selected.key, { font_pct: round1(v) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">لون النص</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={selected.color}
                  onChange={e => onUpdate(selected.key, { color: e.target.value })}
                  className="h-9 w-14 rounded border cursor-pointer"
                />
                <Input
                  value={selected.color}
                  onChange={e => onUpdate(selected.key, { color: e.target.value })}
                  className="flex-1"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">المحاذاة</Label>
              <ToggleGroup
                type="single"
                value={selected.align}
                onValueChange={(v) => v && onUpdate(selected.key, { align: v as PassportAlign })}
                className="justify-start"
              >
                <ToggleGroupItem value="right" className="text-xs">يمين</ToggleGroupItem>
                <ToggleGroupItem value="center" className="text-xs">وسط</ToggleGroupItem>
                <ToggleGroupItem value="left" className="text-xs">يسار</ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">الخط</Label>
              <Select
                value={selected.font}
                onValueChange={(v) => onUpdate(selected.key, { font: v as PassportFont })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PASSPORT_FONTS.map(f => (
                    <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground pt-2">
          اختر حقلًا لضبط حجمه ولونه ومحاذاته وخطه، أو أضِف حقلًا جديدًا من الأعلى.
        </p>
      )}
    </div>
  );
}

export default function PassportDesignPage() {
  const { journeyId } = useParams<{ journeyId: string }>();
  const navigate = useNavigate();
  const jid = Number(journeyId);

  const [entries, setEntries] = useState<PassportDesignCategoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [forms, setForms] = useState<Record<number, DesignForm>>({});
  const [saving, setSaving] = useState<Record<number, boolean>>({});
  const [errors, setErrors] = useState<Record<number, Record<string, string>>>({});
  const [uploadProgress, setUploadProgress] = useState<Record<string, UploadProgress>>({});

  const [activeTab, setActiveTab] = useState<string>('');
  const [selectedFieldKey, setSelectedFieldKey] = useState<PassportFieldKey | null>(null);
  const [previewing, setPreviewing] = useState(false);

  // Reference data for the preview sample selects
  const [schools, setSchools] = useState<RefItem[]>([]);
  const [areas, setAreas] = useState<RefItem[]>([]);
  const [careerByCat, setCareerByCat] = useState<Record<number, { roles: RefItem[]; paths: RefItem[] }>>({});
  const [sample, setSample] = useState<SampleValues>({
    student_name: 'سارة محمد العتيبي',
    role: 'مؤثر مهاري',
    future_path: '',
    school: '',
    city: '',
  });

  const clearError = (catId: number, field: string) =>
    setErrors(prev => {
      const next = { ...prev };
      const cur = { ...(next[catId] ?? {}) };
      delete cur[field];
      next[catId] = cur;
      return next;
    });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.passportDesigns.list(jid);
      const data = (res.data as { data: PassportDesignCategoryEntry[] }).data
        ?? (res.data as unknown as PassportDesignCategoryEntry[]);
      setEntries(data);
      const next: Record<number, DesignForm> = {};
      data.forEach(e => {
        next[e.category.id] = {
          cover_color: e.design?.cover_color ?? e.category.color ?? PASSPORT_FALLBACK_COLOR,
          cover_image: null,
          cover_image_preview: e.design?.cover_image_url ?? null,
          inner_image: null,
          inner_image_preview: e.design?.inner_image_url ?? null,
          badge_image: null,
          badge_image_preview: e.design?.badge_image_url ?? null,
          field_positions: e.design?.field_positions ?? [],
        };
      });
      setForms(next);
      if (!activeTab && data[0]) setActiveTab(data[0].category.id.toString());
    } catch {
      toast.error('فشل تحميل التصاميم');
    } finally {
      setLoading(false);
    }
  }, [jid, activeTab]);

  useEffect(() => { load(); }, [load]);

  // Load schools + cities once for the preview sample selects.
  useEffect(() => {
    (async () => {
      try {
        const res = await adminApi.schools.list({ per_page: 500 });
        const list = ((res.data as { data?: Record<string, unknown>[] }).data ?? []) as Record<string, unknown>[];
        setSchools(list.map(s => ({ id: Number(s.id), name: String(s.name_ar ?? s.name ?? '') })));
      } catch { /* non-fatal — the select just stays empty */ }
      try {
        const rows = await laravelGet<Record<string, unknown>[]>('/public/areas');
        setAreas((rows ?? []).map(a => ({ id: Number(a.id), name: String(a.name_ar ?? a.name ?? '') })));
      } catch { /* non-fatal */ }
    })();
  }, []);

  const currentTab = activeTab || (entries[0]?.category.id.toString() ?? '');
  const activeCatId = Number(currentTab);

  // Load roles + paths for the active category (cached).
  useEffect(() => {
    if (!activeCatId || careerByCat[activeCatId]) return;
    (async () => {
      try {
        const [rolesRes, pathsRes] = await Promise.all([
          adminApi.careerPaths.list({ category_id: activeCatId, type: 'role', per_page: 200 }),
          adminApi.careerPaths.list({ category_id: activeCatId, type: 'path', per_page: 200 }),
        ]);
        const pick = (r: { data: unknown }) =>
          (((r.data as { data?: Record<string, unknown>[] }).data ?? []) as Record<string, unknown>[])
            .map(i => ({ id: Number(i.id), name: String(i.name ?? '') }));
        setCareerByCat(prev => ({ ...prev, [activeCatId]: { roles: pick(rolesRes), paths: pick(pathsRes) } }));
      } catch { /* non-fatal */ }
    })();
  }, [activeCatId, careerByCat]);

  // Seed sensible sample defaults once reference data arrives.
  useEffect(() => {
    setSample(prev => ({
      ...prev,
      school: prev.school || (schools[0]?.name ?? ''),
      city: prev.city || (areas[0]?.name ?? ''),
    }));
  }, [schools, areas]);

  useEffect(() => {
    const c = careerByCat[activeCatId];
    if (!c) return;
    setSample(prev => ({
      ...prev,
      future_path: prev.future_path || (c.paths[0]?.name ?? ''),
      role: (prev.role && prev.role !== 'مؤثر مهاري') ? prev.role : (c.roles[0]?.name ?? prev.role),
    }));
  }, [careerByCat, activeCatId]);

  const simulateUpload = useCallback((key: string) => {
    setUploadProgress(prev => ({ ...prev, [key]: { loading: true, progress: 0 } }));
    let p = 0;
    const interval = window.setInterval(() => {
      p += 12 + Math.random() * 18;
      if (p >= 100) {
        p = 100;
        window.clearInterval(interval);
        setUploadProgress(prev => ({ ...prev, [key]: { loading: false, progress: 100 } }));
        setTimeout(() => {
          setUploadProgress(prev => {
            const n = { ...prev };
            delete n[key];
            return n;
          });
        }, 250);
        return;
      }
      setUploadProgress(prev => ({ ...prev, [key]: { loading: true, progress: Math.round(p) } }));
    }, 100);
  }, []);

  const setField = (catId: number, field: keyof DesignForm, value: DesignForm[keyof DesignForm]) => {
    setForms(prev => ({ ...prev, [catId]: { ...(prev[catId] ?? emptyForm()), [field]: value } }));
  };

  const setImage = useCallback(async (catId: number, which: ImageKind, file: File | null) => {
    if (!file) {
      setForms(prev => ({
        ...prev,
        [catId]: { ...(prev[catId] ?? emptyForm()), [`${which}_image`]: null },
      }));
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setForms(prev => ({
      ...prev,
      [catId]: {
        ...(prev[catId] ?? emptyForm()),
        [`${which}_image`]: file,
        [`${which}_image_preview`]: previewUrl,
      },
    }));
    simulateUpload(`${catId}-${which}`);
    try {
      await compressImage(file);
    } catch {
      console.warn('compress failed, using original');
    }
  }, [simulateUpload]);

  const removeServerImage = useCallback(async (catId: number, which: ImageKind) => {
    try {
      await adminApi.passportDesigns.deleteImage(jid, catId, which);
      setForms(prev => ({
        ...prev,
        [catId]: { ...(prev[catId] ?? emptyForm()), [`${which}_image_preview`]: null },
      }));
      toast.success('تم حذف الصورة');
    } catch {
      toast.error('فشل حذف الصورة');
    }
  }, [jid]);

  const clearLocalImage = (catId: number, which: ImageKind) =>
    setForms(prev => ({
      ...prev,
      [catId]: { ...(prev[catId] ?? emptyForm()), [`${which}_image`]: null, [`${which}_image_preview`]: null },
    }));

  // ── Field placement mutations ─────────────────────────────────────────────
  const setPositions = (catId: number, updater: (p: FieldPosition[]) => FieldPosition[]) =>
    setForms(prev => ({
      ...prev,
      [catId]: { ...(prev[catId] ?? emptyForm()), field_positions: updater(prev[catId]?.field_positions ?? []) },
    }));

  const addField = (catId: number, key: PassportFieldKey) => {
    setPositions(catId, p => (p.some(f => f.key === key) ? p : [...p, { key, ...DEFAULT_FIELD_POSITION }]));
    setSelectedFieldKey(key);
  };
  const removeField = (catId: number, key: PassportFieldKey) => {
    setPositions(catId, p => p.filter(f => f.key !== key));
    setSelectedFieldKey(prev => (prev === key ? null : prev));
  };
  const updateField = (catId: number, key: PassportFieldKey, patch: Partial<FieldPosition>) =>
    setPositions(catId, p => p.map(f => (f.key === key ? { ...f, ...patch } : f)));

  const save = async (categoryId: number) => {
    const form = forms[categoryId];
    if (!form) return;
    setSaving(p => ({ ...p, [categoryId]: true }));

    const fd = new FormData();
    if (form.cover_color) fd.append('cover_color', form.cover_color);
    if (form.cover_image) fd.append('cover_image', form.cover_image);
    if (form.inner_image) fd.append('inner_image', form.inner_image);
    if (form.badge_image) fd.append('badge_image', form.badge_image);
    fd.append('field_positions', JSON.stringify(form.field_positions));

    try {
      await adminApi.passportDesigns.upsert(jid, categoryId, fd);
      toast.success('تم حفظ تصميم المجال');
      setErrors(p => ({ ...p, [categoryId]: {} }));
      load();
    } catch (err) {
      handleFormError(err, (fe) => setErrors(p => ({ ...p, [categoryId]: fe })), 'فشل حفظ التصميم');
    } finally {
      setSaving(p => ({ ...p, [categoryId]: false }));
    }
  };

  const activeEntry = useMemo(
    () => entries.find(e => e.category.id.toString() === currentTab),
    [entries, currentTab],
  );
  const activeCategoryName = activeEntry?.category.name_ar ?? '';

  const sampleValueFor = useCallback((key: PassportFieldKey): string => {
    switch (key) {
      case 'student_name': return sample.student_name;
      case 'domain': return activeCategoryName;
      case 'school': return sample.school;
      case 'city': return sample.city;
      case 'role': return sample.role;
      case 'future_path': return sample.future_path;
      default: return '';
    }
  }, [sample, activeCategoryName]);

  const previewValues = useMemo(() => ({
    student_name: sample.student_name,
    domain: activeCategoryName,
    school: sample.school,
    city: sample.city,
    role: sample.role,
    future_path: sample.future_path,
  }), [sample, activeCategoryName]);

  const downloadSamplePdf = useCallback(async () => {
    const entry = activeEntry;
    if (!entry) return;
    setPreviewing(true);
    try {
      const { blob } = await adminApi.passportDesigns.preview(jid, entry.category.id, {
        student_name: sample.student_name,
        domain: entry.category.name_ar,
        school: sample.school,
        city: sample.city,
        role: sample.role,
        future_path: sample.future_path,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `passport-sample-${entry.category.name_en || entry.category.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success('تم تنزيل عينة PDF');
    } catch (err) {
      console.error(err);
      if (err instanceof LaravelApiError && err.status === 404) {
        toast.error('احفظ التصميم أولًا ثم نزّل العينة');
      } else {
        toast.error('فشل توليد عينة PDF');
      }
    } finally {
      setPreviewing(false);
    }
  }, [activeEntry, jid, sample]);

  if (loading) {
    return (
      <AdminLayout>
        <div className="text-center py-20 text-muted-foreground" dir="rtl">جارٍ التحميل…</div>
      </AdminLayout>
    );
  }

  const activeCareer = careerByCat[activeCatId];

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/journeys/${jid}`)}>
            <ArrowRight className="h-4 w-4 ml-1" />
            الرحلة
          </Button>
          <span className="text-muted-foreground">/</span>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">تصميم جواز المعرفة</h1>
            <p className="text-sm text-muted-foreground">
              ارفع صورتَي الغلاف والصفحة الداخلية، ثم ضَع بيانات الطالب فوق الصورة الداخلية لكل مجال
            </p>
          </div>
        </div>

        <Tabs value={currentTab} onValueChange={(v) => { setActiveTab(v); setSelectedFieldKey(null); }}>
          <TabsList className="grid grid-cols-2 lg:grid-cols-4 w-full">
            {entries.map(e => (
              <TabsTrigger key={e.category.id} value={e.category.id.toString()}>
                {e.category.name_ar}
              </TabsTrigger>
            ))}
          </TabsList>

          {entries.map(e => {
            const catId = e.category.id;
            const form = forms[catId] ?? emptyForm();
            const errs = errors[catId] ?? {};
            const isActive = currentTab === catId.toString();

            return (
              <TabsContent key={catId} value={catId.toString()} className="space-y-6 mt-6">
                {/* ── A. Images ─────────────────────────────────────────── */}
                <div className="rounded-lg border bg-card p-5 space-y-4">
                  <h3 className="font-semibold">صور الجواز</h3>
                  <div className="grid gap-6 md:grid-cols-3">
                    <div className="space-y-3">
                      <ImagePickerTile
                        label="صورة الغلاف"
                        hint="الغلاف الخارجي للجواز"
                        value={form.cover_image}
                        preview={form.cover_image_preview}
                        onChange={f => setImage(catId, 'cover', f)}
                        onClear={() => (form.cover_image ? clearLocalImage(catId, 'cover') : removeServerImage(catId, 'cover'))}
                        uploading={uploadProgress[`${catId}-cover`] ?? { loading: false, progress: 0 }}
                        error={errs.cover_image}
                      />
                      <FieldError msg={errs.cover_image} />
                      <div className="space-y-1">
                        <Label className="text-xs">لون الغلاف (احتياطي عند غياب الصورة)</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={form.cover_color}
                            onChange={ev => { clearError(catId, 'cover_color'); setField(catId, 'cover_color', ev.target.value); }}
                            className="h-9 w-14 rounded border cursor-pointer"
                          />
                          <Input
                            className={cn('flex-1', errs.cover_color && 'border-destructive')}
                            value={form.cover_color}
                            onChange={ev => { clearError(catId, 'cover_color'); setField(catId, 'cover_color', ev.target.value); }}
                            placeholder="#1F6B4C"
                            dir="ltr"
                          />
                        </div>
                        <FieldError msg={errs.cover_color} />
                      </div>
                    </div>

                    <div>
                      <ImagePickerTile
                        label="الصورة الداخلية (صفحة البيانات)"
                        hint="الصورة التي تُطبع عليها العناوين، وتوضع فوقها القيم"
                        value={form.inner_image}
                        preview={form.inner_image_preview}
                        onChange={f => setImage(catId, 'inner', f)}
                        onClear={() => (form.inner_image ? clearLocalImage(catId, 'inner') : removeServerImage(catId, 'inner'))}
                        uploading={uploadProgress[`${catId}-inner`] ?? { loading: false, progress: 0 }}
                        error={errs.inner_image}
                      />
                      <FieldError msg={errs.inner_image} />
                    </div>

                    <div>
                      <ImagePickerTile
                        label="صورة الشارة"
                        hint="ثابتة لكل مجال، تظهر على الجواز"
                        value={form.badge_image}
                        preview={form.badge_image_preview}
                        onChange={f => setImage(catId, 'badge', f)}
                        onClear={() => (form.badge_image ? clearLocalImage(catId, 'badge') : removeServerImage(catId, 'badge'))}
                        square
                        uploading={uploadProgress[`${catId}-badge`] ?? { loading: false, progress: 0 }}
                        error={errs.badge_image}
                      />
                      <FieldError msg={errs.badge_image} />
                    </div>
                  </div>
                </div>

                {/* ── B. Placement editor ───────────────────────────────── */}
                <div className="rounded-lg border bg-card p-5 space-y-4">
                  <div>
                    <h3 className="font-semibold">وضع البيانات على الصفحة الداخلية</h3>
                    <p className="text-xs text-muted-foreground pt-2mt-0.5">
                      أضف الحقول من الأعلى، ثم اسحب كل حقل إلى المكان المخصص له بجانب عنوانه المطبوع على الصورة.
                    </p>
                  </div>
                  {isActive && (
                    <PlacementEditor
                      innerImageUrl={form.inner_image_preview}
                      positions={form.field_positions}
                      chipValue={sampleValueFor}
                      selectedKey={selectedFieldKey}
                      onSelect={setSelectedFieldKey}
                      onAdd={(key) => addField(catId, key)}
                      onRemove={(key) => removeField(catId, key)}
                      onUpdate={(key, patch) => updateField(catId, key, patch)}
                    />
                  )}
                </div>

                {/* ── C. Preview + sample download ──────────────────────── */}
                <div className="rounded-lg border bg-card p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <FileDown className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold">معاينة وتنزيل عينة</h3>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">اسم الطالب</Label>
                        <Input value={sample.student_name} onChange={ev => setSample(s => ({ ...s, student_name: ev.target.value }))} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">المجال</Label>
                        <Input value={e.category.name_ar} disabled />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">الدور</Label>
                        <Select value={sample.role} onValueChange={v => setSample(s => ({ ...s, role: v }))}>
                          <SelectTrigger><SelectValue placeholder="اختر الدور" /></SelectTrigger>
                          <SelectContent>
                            {(activeCareer?.roles ?? []).map(r => (
                              <SelectItem key={r.id} value={r.name}>{r.name}</SelectItem>
                            ))}
                            {(activeCareer?.roles?.length ?? 0) === 0 && (
                              <SelectItem value="مؤثر مهاري">مؤثر مهاري</SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">المسار المستقبلي</Label>
                        <Select value={sample.future_path} onValueChange={v => setSample(s => ({ ...s, future_path: v }))}>
                          <SelectTrigger><SelectValue placeholder="اختر المسار" /></SelectTrigger>
                          <SelectContent>
                            {(activeCareer?.paths ?? []).map(p => (
                              <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">المدرسة</Label>
                        <Select value={sample.school} onValueChange={v => setSample(s => ({ ...s, school: v }))}>
                          <SelectTrigger><SelectValue placeholder="اختر المدرسة" /></SelectTrigger>
                          <SelectContent>
                            {schools.map(s => (
                              <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">المدينة</Label>
                        <Select value={sample.city} onValueChange={v => setSample(s => ({ ...s, city: v }))}>
                          <SelectTrigger><SelectValue placeholder="اختر المدينة" /></SelectTrigger>
                          <SelectContent>
                            {areas.map(a => (
                              <SelectItem key={a.id} value={a.name}>{a.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <PassportRender
                        innerImageUrl={form.inner_image_preview}
                        positions={form.field_positions}
                        values={previewValues}
                        showCover
                        coverImageUrl={form.cover_image_preview}
                        coverColor={form.cover_color}
                        coverDomain={e.category.name_ar}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        هذه معاينة سريعة. زر «تنزيل عينة PDF» يولّد الملف الحقيقي من الخادم بنفس الخط الذي يحصل عليه الطالب —
                        احفظ التصميم أولًا ليعكس آخر تعديلاتك.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={downloadSamplePdf}
                    disabled={previewing || !isActive}
                  >
                    {previewing ? (
                      <>
                        <span className="h-3 w-3 rounded-full border-2 border-current border-t-transparent animate-spin ml-2" />
                        جارٍ التوليد…
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4 ml-2" />
                        تنزيل عينة PDF
                      </>
                    )}
                  </Button>
                  <Button onClick={() => save(catId)} disabled={saving[catId] || !isActive}>
                    {saving[catId] ? 'جارٍ الحفظ…' : 'حفظ تصميم المجال'}
                  </Button>
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      </div>
    </AdminLayout>
  );
}
