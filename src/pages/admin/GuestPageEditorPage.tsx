import { useEffect, useMemo, useRef, useState } from 'react';
import { FileImage, Loader2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { GuestPageView } from '@/components/guest/GuestPageView';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { adminApi } from '@/services/adminApiService';

export default function GuestPageEditorPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [savedImageUrl, setSavedImageUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (field: string) =>
    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });

  const localPreviewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { data } = await adminApi.guestPage.get();
        if (cancelled) return;
        setTitle(data.title_ar ?? '');
        setDescription(data.description_ar ?? '');
        setSavedImageUrl(data.image_url);
      } catch (err) {
        console.error(err);
        if (!cancelled) toast.error('فشل تحميل صفحة الضيف');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const previewImageUrl = removeImage ? null : (localPreviewUrl ?? savedImageUrl);

  const handleRemoveImage = () => {
    clearFieldError('image');
    setFile(null);
    setRemoveImage(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setFieldErrors({});

    try {
      const formData = new FormData();
      formData.append('title_ar', title);
      formData.append('description_ar', description);
      if (file) formData.append('image', file);
      if (removeImage) formData.append('remove_image', '1');

      const { data } = await adminApi.guestPage.update(formData);
      setTitle(data.title_ar ?? '');
      setDescription(data.description_ar ?? '');
      setSavedImageUrl(data.image_url);
      setFile(null);
      setRemoveImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast.success('تم حفظ صفحة الضيف');
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ صفحة الضيف');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileImage className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold">صفحة الضيف</h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              عدّل المحتوى الظاهر للعامة في صفحة الضيف وشاهد النتيجة مباشرة.
            </p>
          </div>
          <Button onClick={handleSave} disabled={saving || loading} className="self-start sm:self-auto">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span className="mr-2">حفظ التغييرات</span>
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            <section className="space-y-5 rounded-xl border bg-card p-5 shadow-sm">
              <div className="space-y-2">
                <Label htmlFor="guest-page-title">العنوان</Label>
                <Input
                  id="guest-page-title"
                  className={cn(fieldErrors.title_ar && 'border-destructive')}
                  value={title}
                  onChange={(event) => {
                    clearFieldError('title_ar');
                    setTitle(event.target.value);
                  }}
                />
                <FieldError msg={fieldErrors.title_ar} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="guest-page-description">الوصف</Label>
                <Textarea
                  id="guest-page-description"
                  rows={6}
                  className={cn(fieldErrors.description_ar && 'border-destructive')}
                  value={description}
                  onChange={(event) => {
                    clearFieldError('description_ar');
                    setDescription(event.target.value);
                  }}
                />
                <FieldError msg={fieldErrors.description_ar} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="guest-page-image">الصورة</Label>
                <Input
                  ref={fileInputRef}
                  id="guest-page-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className={cn(fieldErrors.image && 'border-destructive')}
                  onChange={(event) => {
                    clearFieldError('image');
                    const selectedFile = event.target.files?.[0] ?? null;
                    setFile(selectedFile);
                    if (selectedFile) setRemoveImage(false);
                  }}
                />
                <FieldError msg={fieldErrors.image} />
                {(savedImageUrl || file) && !removeImage ? (
                  <Button type="button" variant="outline" size="sm" onClick={handleRemoveImage}>
                    <Trash2 className="ml-1 h-4 w-4" />
                    إزالة الصورة
                  </Button>
                ) : null}
              </div>
            </section>

            <section className="space-y-2">
              <Label>معاينة مباشرة</Label>
              <GuestPageView
                preview
                title={title || null}
                description={description || null}
                imageUrl={previewImageUrl}
              />
            </section>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
