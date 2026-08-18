import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { studentApi } from '@/services/studentApiService';
import type { ResourceCategory, SupportingResource } from '@/types/resource';
import { Button } from '@/components/ui/button';
import {
  CategoryChip, CategoryFolderTabs, buildFolderTabs, filterByFolder,
  type CategoryFilter,
} from '@/components/workshops/CategoryFolderTabs';

type FileUrlPayload = {
  url?: string | null;
  base64?: string | null;
  mime?: string | null;
};

function base64ToPdfBlobUrl(base64: string, mime = 'application/pdf'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'application/pdf' }));
}

/**
 * Published "حضور ورشة الرحلة" items from المادة الإثرائية.
 * Shown on attendance_workshop steps whether attendance is pending or recorded.
 */
export function JourneyWorkshopMaterials() {
  const [materials, setMaterials] = useState<SupportingResource[]>([]);
  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [folder, setFolder] = useState<CategoryFilter>('all');
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    studentApi.supportingResources.list({ type: 'journey_workshop' })
      .then((res) => {
        if (cancelled) return;
        const payload = res.data as unknown as
          | { data?: SupportingResource[]; categories?: ResourceCategory[] }
          | SupportingResource[];
        setMaterials(Array.isArray(payload) ? payload : payload?.data ?? []);
        setCategories(Array.isArray(payload) ? [] : payload?.categories ?? []);
      })
      .catch(() => {
        if (!cancelled) toast.error('فشل تحميل مواد الورشة');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const openPdf = async (resource: SupportingResource) => {
    setOpeningId(resource.id);
    try {
      const res = await studentApi.supportingResources.fileUrl(resource.id);
      const payload = (res.data ?? res) as FileUrlPayload;
      if (payload.base64) {
        const blobUrl = base64ToPdfBlobUrl(payload.base64, payload.mime ?? 'application/pdf');
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
        return;
      }
      if (payload.url) {
        window.open(payload.url, '_blank', 'noopener,noreferrer');
        return;
      }
      toast.error('تعذر فتح ملف PDF');
    } catch {
      toast.error('تعذر فتح ملف PDF');
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <div className="text-right">
        <h3 className="font-semibold text-sm">مواد ورشة الرحلة</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          ملفات وروابط من المادة الإثرائية (حضور ورشة الرحلة) — متاحة قبل وبعد تسجيل الحضور
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          جارٍ التحميل…
        </div>
      ) : materials.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          لا توجد مواد منشورة لهذه الورشة بعد.
        </p>
      ) : (
        <>
          {/* Only domains this workshop's material actually uses — an empty folder here
              could never be filled from inside the step, so it would be pure noise. */}
          <CategoryFolderTabs
            tabs={buildFolderTabs(materials, categories, { onlyPresent: true })}
            value={folder}
            onChange={setFolder}
            size="sm"
          />

          <ul className="space-y-2">
            {filterByFolder(materials, folder).map((m) => {
              const isPdf = Boolean(m.file_url);
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                >
                  <div className="min-w-0 text-right">
                    <p className="font-medium text-sm truncate">{m.title_ar}</p>
                    {m.category && <CategoryChip category={m.category} className="mt-1" />}
                    {m.description_ar && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{m.description_ar}</p>
                    )}
                  </div>
                  {isPdf ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={openingId === m.id}
                      onClick={() => openPdf(m)}
                    >
                      {openingId === m.id
                        ? <Loader2 className="h-4 w-4 ml-1 animate-spin" />
                        : <FileText className="h-4 w-4 ml-1" />}
                      فتح PDF
                    </Button>
                  ) : m.url ? (
                    <Button type="button" size="sm" variant="outline" asChild>
                      <a href={m.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-4 w-4 ml-1" />
                        فتح الرابط
                      </a>
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
