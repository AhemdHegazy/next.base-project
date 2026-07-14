import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import { ArrowRight, Download, FileDown, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  PassportDesignCategoryEntry,
  PASSPORT_DEFAULT_COLORS,
} from '@/types/passport';

interface DesignForm {
  cover_color: string;
  default_future_path: string;
  default_role: string;
  subtitle_ar: string;
  cover_image: File | null;
  cover_image_preview: string | null;
  badge_image: File | null;
  badge_image_preview: string | null;
}

const emptyForm = (catId: number): DesignForm => ({
  cover_color: PASSPORT_DEFAULT_COLORS[catId] ?? '#1F6B4C',
  default_future_path: '',
  default_role: 'مؤثر مهاري',
  subtitle_ar: '',
  cover_image: null,
  cover_image_preview: null,
  badge_image: null,
  badge_image_preview: null,
});

interface UploadProgress {
  loading: boolean;
  progress: number;
  error?: string;
}

async function compressImage(file: File, maxWidth = 1200, quality = 0.9): Promise<File> {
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
            square ? 'aspect-square' : 'aspect-[5/3]',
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
        <div className={cn('rounded-xl border bg-card p-3 space-y-2 shadow-sm', square ? 'aspect-square' : 'aspect-[5/3]', 'flex flex-col justify-center')}>
          <div className="text-xs font-medium">جارٍ تجهيز الصورة…</div>
          <Progress value={uploading.progress} className="h-1.5" />
          <div className="text-[10px] text-muted-foreground text-left tabular-nums">{uploading.progress}%</div>
        </div>
      )}

      {preview && !uploading.loading && (
        <div className={cn(
          'group relative rounded-xl border bg-card overflow-hidden shadow-sm',
          square ? 'aspect-square' : 'aspect-[5/3]',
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
  const [testName, setTestName] = useState('اسم الطالب');
  const [generatingPdf, setGeneratingPdf] = useState(false);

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
          cover_color: e.design?.cover_color ?? PASSPORT_DEFAULT_COLORS[e.category.id] ?? '#1F6B4C',
          default_future_path: e.design?.default_future_path ?? '',
          default_role: e.design?.default_role ?? 'مؤثر مهاري',
          subtitle_ar: e.design?.subtitle_ar ?? '',
          cover_image: null,
          cover_image_preview: e.design?.cover_image_url ?? null,
          badge_image: null,
          badge_image_preview: e.design?.badge_image_url ?? null,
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

  const setField = (catId: number, field: keyof DesignForm, value: string | File | null) => {
    setForms(prev => ({ ...prev, [catId]: { ...(prev[catId] ?? emptyForm(catId)), [field]: value } }));
  };

  const setImage = useCallback(async (
    catId: number,
    which: 'cover' | 'badge',
    file: File | null,
  ) => {
    if (!file) {
      setForms(prev => ({
        ...prev,
        [catId]: {
          ...(prev[catId] ?? emptyForm(catId)),
          [`${which}_image`]: null,
          [`${which}_image_preview`]: prev[catId]?.[`${which}_image_preview`] && !prev[catId]?.[`${which}_image`]
            ? null
            : prev[catId]?.[`${which}_image_preview`],
        },
      }));
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setForms(prev => ({
      ...prev,
      [catId]: {
        ...(prev[catId] ?? emptyForm(catId)),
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

  const removeServerImage = useCallback(async (catId: number, which: 'cover' | 'badge') => {
    try {
      await adminApi.passportDesigns.deleteImage(jid, catId, which);
      setForms(prev => ({
        ...prev,
        [catId]: { ...(prev[catId] ?? emptyForm(catId)), [`${which}_image_preview`]: null },
      }));
      toast.success('تم حذف الصورة');
    } catch {
      toast.error('فشل حذف الصورة');
    }
  }, [jid]);

  const save = async (categoryId: number) => {
    const form = forms[categoryId];
    if (!form) return;
    setSaving(p => ({ ...p, [categoryId]: true }));

    const fd = new FormData();
    if (form.cover_color) fd.append('cover_color', form.cover_color);
    if (form.default_future_path) fd.append('default_future_path', form.default_future_path);
    fd.append('default_role', form.default_role);
    if (form.subtitle_ar) fd.append('subtitle_ar', form.subtitle_ar);
    if (form.cover_image) fd.append('cover_image', form.cover_image);
    if (form.badge_image) fd.append('badge_image', form.badge_image);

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

  const generateSamplePdf = useCallback(async () => {
    const catId = Number(activeTab);
    const entry = entries.find(e => e.category.id === catId);
    const form = forms[catId];
    if (!entry || !form) return;

    setGeneratingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      const hexToRgb = (hex: string): [number, number, number] => {
        const h = hex.replace('#', '');
        const v = h.length === 3
          ? h.split('').map(c => c + c).join('')
          : h;
        const num = parseInt(v, 16);
        return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
      };

      const color = hexToRgb(form.cover_color || '#1F6B4C');
      doc.setFillColor(color[0], color[1], color[2]);
      doc.rect(0, 0, pageW, pageH, 'F');

      const coverPreview = form.cover_image_preview && !form.cover_image
        ? null
        : form.cover_image_preview;
      if (coverPreview) {
        try {
          doc.addImage(coverPreview, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
          doc.setFillColor(0, 0, 0);
          const GStateCtor = (doc as unknown as { GState?: new (o: { opacity: number }) => unknown }).GState;
          if (GStateCtor) {
            doc.setGState(new GStateCtor({ opacity: 0.45 }));
            doc.rect(0, 0, pageW, pageH, 'F');
            doc.setGState(new GStateCtor({ opacity: 1 }));
          } else {
            doc.setFillColor(0, 0, 0);
            doc.rect(0, 0, pageW, pageH, 'F');
          }
        } catch (e) {
          console.warn('cover image embed failed', e);
        }
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('Kingdom of Saudi Arabia', pageW - 8, 12, { align: 'right' });

      doc.setFontSize(18);
      doc.text('Knowledge Passport', pageW - 8, 22, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      if (form.subtitle_ar) {
        doc.text(form.subtitle_ar, pageW - 8, 30, { align: 'right' });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(testName, pageW - 8, pageH - 28, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Category: ${entry.category.name_en || entry.category.name_ar}`, pageW - 8, pageH - 20, { align: 'right' });
      doc.text(`Role: ${form.default_role || 'Skill Influencer'}`, pageW - 8, pageH - 14, { align: 'right' });
      doc.text(`Future Path: ${form.default_future_path || '—'}`, pageW - 8, pageH - 8, { align: 'right' });

      const badgePreview = form.badge_image_preview;
      if (badgePreview) {
        try {
          const badgeSize = 38;
          doc.addImage(
            badgePreview,
            'JPEG',
            pageW - badgeSize - 10,
            pageH - badgeSize - 30,
            badgeSize,
            badgeSize,
            undefined,
            'FAST',
          );
        } catch (e) {
          console.warn('badge image embed failed', e);
        }
      }

      const fileName = `passport-sample-${entry.category.name_en || entry.category.id}.pdf`;
      doc.save(fileName);
      toast.success(`تم تنزيل العينة: ${fileName}`);
    } catch (err) {
      console.error(err);
      toast.error('فشل توليد ملف PDF');
    } finally {
      setGeneratingPdf(false);
    }
  }, [activeTab, entries, forms, testName]);

  const defaultTab = entries[0]?.category.id.toString() ?? '0';
  const currentTab = activeTab || defaultTab;

  const activeEntry = useMemo(
    () => entries.find(e => e.category.id.toString() === currentTab),
    [entries, currentTab],
  );
  const activeForm = activeEntry ? forms[activeEntry.category.id] : null;
  const liveBadgePreview = activeForm?.badge_image_preview ?? activeEntry?.design?.badge_image_url ?? null;
  const liveCoverPreview = activeForm?.cover_image_preview ?? activeEntry?.design?.cover_image_url ?? null;

  if (loading) {
    return (
      <AdminLayout>
        <div className="text-center py-20 text-muted-foreground" dir="rtl">جارٍ التحميل…</div>
      </AdminLayout>
    );
  }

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
            <p className="text-sm text-muted-foreground">ضبط لون الغلاف وصورة البادج لكل مجال</p>
          </div>
        </div>

        {/* Sample PDF download — applies to currently selected tab */}
        <div className="rounded-xl border-2 border-dashed bg-gradient-to-l from-primary/5 to-amber-50 p-4">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <FileDown className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-[200px] space-y-1">
              <Label htmlFor="test-name" className="text-sm font-semibold">تنزيل عينة PDF للاختبار</Label>
              <p className="text-xs text-muted-foreground">سيتم استخدام لون وتصميم المجال الحالي مع الاسم الذي تكتبه</p>
            </div>
            <Input
              id="test-name"
              value={testName}
              onChange={e => setTestName(e.target.value)}
              placeholder="اسم الطالب"
              className="max-w-[200px]"
            />
            <Button onClick={generateSamplePdf} disabled={generatingPdf || !activeEntry}>
              {generatingPdf ? (
                <>
                  <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin ml-2" />
                  جارٍ التوليد…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 ml-2" />
                  تنزيل العينة
                </>
              )}
            </Button>
          </div>
        </div>

        <Tabs value={currentTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-4 w-full">
            {entries.map(e => (
              <TabsTrigger key={e.category.id} value={e.category.id.toString()}>
                {e.category.name_ar}
              </TabsTrigger>
            ))}
          </TabsList>

          {entries.map(e => {
            const catId = e.category.id;
            const form = forms[catId] ?? emptyForm(catId);
            const errs = errors[catId] ?? {};
            const isActive = currentTab === catId.toString();

            return (
              <TabsContent key={catId} value={catId.toString()} className="space-y-6 mt-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Cover color + image */}
                  <div className="rounded-lg border bg-card p-5 space-y-4">
                    <h3 className="font-semibold">غلاف الجواز</h3>
                    <div className="space-y-1">
                      <Label>لون الغلاف</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={form.cover_color}
                          onChange={e => { clearError(catId, 'cover_color'); setField(catId, 'cover_color', e.target.value); }}
                          className="h-10 w-16 rounded border cursor-pointer"
                        />
                        <Input
                          className={cn('flex-1', errs.cover_color && 'border-destructive')}
                          value={form.cover_color}
                          onChange={e => { clearError(catId, 'cover_color'); setField(catId, 'cover_color', e.target.value); }}
                          placeholder="#1F6B4C"
                          dir="ltr"
                        />
                      </div>
                      <FieldError msg={errs.cover_color} />
                    </div>

                    <ImagePickerTile
                      label="صورة الغلاف (اختياري)"
                      hint="ستُعرض خلف النص على الغلاف"
                      value={form.cover_image}
                      preview={form.cover_image_preview}
                      onChange={f => setImage(catId, 'cover', f)}
                      onClear={() => {
                        if (form.cover_image) {
                          setForms(prev => ({
                            ...prev,
                            [catId]: { ...(prev[catId] ?? emptyForm(catId)), cover_image: null, cover_image_preview: null },
                          }));
                        } else {
                          removeServerImage(catId, 'cover');
                        }
                      }}
                      uploading={uploadProgress[`${catId}-cover`] ?? { loading: false, progress: 0 }}
                      error={errs.cover_image}
                    />
                    <FieldError msg={errs.cover_image} />
                  </div>

                  {/* Badge image + texts */}
                  <div className="rounded-lg border bg-card p-5 space-y-4">
                    <h3 className="font-semibold">بادج المؤثر المهاري</h3>
                    <ImagePickerTile
                      label="صورة البادج"
                      hint="ثابتة لكل مجال، تظهر على ظهر الجواز"
                      value={form.badge_image}
                      preview={form.badge_image_preview}
                      onChange={f => setImage(catId, 'badge', f)}
                      onClear={() => {
                        if (form.badge_image) {
                          setForms(prev => ({
                            ...prev,
                            [catId]: { ...(prev[catId] ?? emptyForm(catId)), badge_image: null, badge_image_preview: null },
                          }));
                        } else {
                          removeServerImage(catId, 'badge');
                        }
                      }}
                      square
                      uploading={uploadProgress[`${catId}-badge`] ?? { loading: false, progress: 0 }}
                      error={errs.badge_image}
                    />
                    <FieldError msg={errs.badge_image} />

                    <div className="space-y-1">
                      <Label>المسار المستقبلي الافتراضي</Label>
                      <Input
                        value={form.default_future_path}
                        onChange={e => setField(catId, 'default_future_path', e.target.value)}
                        placeholder="مثال: ريادة الأعمال الرقمية"
                      />
                      <FieldError msg={errs.default_future_path} />
                    </div>

                    <div className="space-y-1">
                      <Label>الدور الافتراضي</Label>
                      <Input
                        value={form.default_role}
                        onChange={e => setField(catId, 'default_role', e.target.value)}
                      />
                      <FieldError msg={errs.default_role} />
                    </div>

                    <div className="space-y-1">
                      <Label>العنوان الفرعي (اختياري)</Label>
                      <Input
                        value={form.subtitle_ar}
                        onChange={e => setField(catId, 'subtitle_ar', e.target.value)}
                      />
                      <FieldError msg={errs.subtitle_ar} />
                    </div>
                  </div>
                </div>

                {/* Live preview */}
                <div className="rounded-lg border bg-card p-5">
                  <h3 className="font-semibold mb-3">معاينة الجواز</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div
                      className="aspect-[5/3] rounded-lg p-5 flex flex-col justify-between text-white shadow-md"
                      style={{
                        background: form.cover_image
                          ? `linear-gradient(rgba(0,0,0,.4), rgba(0,0,0,.4)), url(${form.cover_image_preview ?? liveCoverPreview}) center/cover`
                          : liveCoverPreview
                            ? `linear-gradient(rgba(0,0,0,.4), rgba(0,0,0,.4)), url(${liveCoverPreview}) center/cover`
                            : form.cover_color,
                      }}
                    >
                      <div>
                        <p className="text-xs opacity-80">المملكة العربية السعودية</p>
                        <p className="text-lg font-bold mt-1">جواز المعرفة المهاري</p>
                        {form.subtitle_ar && <p className="text-xs opacity-90 mt-1">{form.subtitle_ar}</p>}
                      </div>
                      <div>
                        <p className="text-xs opacity-80">المجال</p>
                        <p className="text-xl font-bold">{e.category.name_ar}</p>
                      </div>
                    </div>

                    <div className="aspect-[5/3] rounded-lg border bg-gradient-to-br from-amber-100 to-yellow-50 flex items-center justify-center p-5">
                      {(form.badge_image_preview ?? liveBadgePreview) ? (
                        <img
                          src={(form.badge_image_preview ?? liveBadgePreview) as string}
                          alt="بادج"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <div className="text-center text-muted-foreground text-sm">
                          <p>لم يتم رفع صورة البادج</p>
                          <p className="text-xs mt-1">سيتم استخدام لون المجال افتراضيًا</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={generateSamplePdf}
                    disabled={generatingPdf}
                  >
                    <Download className="h-4 w-4 ml-2" />
                    تنزيل عينة PDF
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