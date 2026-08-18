import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Award, Download, FileDown, ImageDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { laravelDownload } from '@/integrations/laravel/client';
import type { PassportDesignBlock, PassportValues } from '@/types/passport';
import { PassportCover, PassportInner, PASSPORT_FONT_STACK } from '@/components/passport/PassportRender';
import { downloadBadgeWithName, downloadNodeAsPng } from '@/lib/passport-download';

export interface StudentPassportViewerProps {
  values: PassportValues;
  design?: PassportDesignBlock | null;
  hasBadge?: boolean;
  pdfUrl?: string | null;
  /** The passport uuid — used to fetch the design images CORS-safe for export. */
  uuid?: string | null;
  className?: string;
}

/** Sanitise one filename segment: drop path-illegal chars, collapse spaces to '-'. */
function slugify(part: string): string {
  return (part || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');
}

/** `YYYY-MM-DD-HH-mm-ss` local timestamp, down to the second. */
function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

/**
 * Fetch the passport design images through the API (which carries CORS) as
 * same-origin blob URLs, so html2canvas / the badge canvas can rasterize them
 * without the cross-origin taint that blanks a direct /storage embed. Falls back
 * to nothing (caller uses the raw url) until each blob resolves.
 */
function usePassportAssetUrls(
  uuid: string | null | undefined,
  needCover: boolean,
  needInner: boolean,
  needBadge: boolean,
): { cover?: string; inner?: string; badge?: string } {
  const [urls, setUrls] = useState<{ cover?: string; inner?: string; badge?: string }>({});

  useEffect(() => {
    if (!uuid) return;
    let cancelled = false;
    const created: string[] = [];

    const load = async (which: 'cover' | 'inner' | 'badge') => {
      try {
        const { blob } = await laravelDownload(`/public/passport/${uuid}/asset/${which}`, undefined, { timeout: 60000 });
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        created.push(url);
        setUrls((prev) => ({ ...prev, [which]: url }));
      } catch {
        /* leave undefined — the caller falls back to the raw storage url */
      }
    };

    setUrls({});
    if (needCover) void load('cover');
    if (needInner) void load('inner');
    if (needBadge) void load('badge');

    return () => { cancelled = true; created.forEach(URL.revokeObjectURL); };
  }, [uuid, needCover, needInner, needBadge]);

  return urls;
}

/**
 * The student's passport & badge, rendered from the design layout the admin
 * built in P2. The two passport pages (cover + inner) stack vertically with the
 * student's data positioned on the inner image via the shared PassportRender
 * pieces, so what they see and download matches the generated PDF. Reused by the
 * student passport page and the public passport page.
 */
export function StudentPassportViewer({
  values,
  design,
  hasBadge = false,
  pdfUrl,
  uuid,
  className,
}: StudentPassportViewerProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const hasLayout = !!design?.inner_image_url;
  const showBadge = hasBadge && !!design?.badge_image_url;

  // CORS-safe (same-origin blob) image urls for export; fall back to the raw
  // /storage urls for display until they resolve.
  const assets = usePassportAssetUrls(uuid, hasLayout, hasLayout, showBadge);
  const coverSrc = assets.cover ?? design?.cover_image_url ?? null;
  const innerSrc = assets.inner ?? design?.inner_image_url ?? null;
  const badgeSrc = assets.badge ?? design?.badge_image_url ?? null;

  // «جواز-المعرفة-المهاري / شارة-المؤثر-المهاري — المجال — الطالب — التاريخ والوقت».
  const fileName = (prefix: string) =>
    [prefix, values.domain, values.student_name, stamp()].map(slugify).filter(Boolean).join('-') + '.png';

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      toast.success('تم تجهيز الصورة');
    } catch (err) {
      console.error(err);
      toast.error('فشل تجهيز الصورة');
    } finally {
      setBusy(null);
    }
  };

  const downloadCover = () =>
    run('cover', async () => {
      if (coverRef.current) await downloadNodeAsPng(coverRef.current, fileName('جواز-المعرفة-المهاري-الغلاف'));
    });

  const downloadInside = () =>
    run('inside', async () => {
      if (innerRef.current) await downloadNodeAsPng(innerRef.current, fileName('جواز-المعرفة-المهاري-الصفحة-الداخلية'));
    });

  const downloadBadge = () =>
    run('badge', async () => {
      if (badgeSrc) {
        await downloadBadgeWithName(badgeSrc, values.student_name, fileName('شارة-المؤثر-المهاري'));
      }
    });

  return (
    <div className={cn('space-y-8', className)} dir="rtl">
      {/* ── الجواز ─────────────────────────────────────────────── */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">جواز المعرفة المهاري</h2>
          {pdfUrl && (
            <Button asChild variant="default" size="sm">
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer" download>
                <FileDown className="h-4 w-4 ml-2" />
                تحميل PDF
              </a>
            </Button>
          )}
        </div>

        {hasLayout ? (
          <>
            <div className="mx-auto max-w-3xl space-y-4">
              <PassportCover
                ref={coverRef}
                coverImageUrl={coverSrc}
                coverColor={design?.cover_color}
                domain={values.domain}
              />
              <PassportInner
                ref={innerRef}
                innerImageUrl={innerSrc}
                positions={design?.field_positions ?? []}
                values={values}
              />
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="sm" onClick={downloadCover} disabled={busy !== null}>
                {busy === 'cover' ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <ImageDown className="h-4 w-4 ml-2" />}
                تحميل صورة الغلاف
              </Button>
              <Button variant="outline" size="sm" onClick={downloadInside} disabled={busy !== null}>
                {busy === 'inside' ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <ImageDown className="h-4 w-4 ml-2" />}
                تحميل الصفحة الداخلية
              </Button>
            </div>
          </>
        ) : (
          <PassportTextCard values={values} />
        )}
      </section>

      {/* ── الشارة ─────────────────────────────────────────────── */}
      {showBadge && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold">شارة المعرفة بمهارات المستقبل</h2>
          <div className="mx-auto flex max-w-xs flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center">
            <img
              src={badgeSrc ?? undefined}
              alt="شارة المعرفة بمهارات المستقبل"
              className="h-40 w-40 object-contain"
            />
            <p className="text-lg font-bold" style={{ fontFamily: PASSPORT_FONT_STACK.amiri }}>
              {values.student_name}
            </p>
            <Button variant="outline" size="sm" onClick={downloadBadge} disabled={busy !== null}>
              {busy === 'badge' ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <Download className="h-4 w-4 ml-2" />}
              تحميل الشارة
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

/** Graceful text fallback shown when the passport has no image design yet. */
function PassportTextCard({ values }: { values: PassportValues }) {
  const rows: [string, string | undefined][] = [
    ['اسم الطالب', values.student_name],
    ['المجال المهاري', values.domain],
    ['المدرسة', values.school],
    ['المدينة', values.city],
    ['الدور', values.role],
    ['المسار المستقبلي', values.future_path],
  ];

  return (
    <div className="mx-auto max-w-md rounded-2xl border-2 border-primary/30 bg-card shadow-sm overflow-hidden">
      <div className="bg-gradient-to-l from-primary to-primary/80 px-6 py-4 text-primary-foreground flex items-center justify-between">
        <div>
          <p className="text-sm font-bold">جواز المعرفة المهاري</p>
          <p className="text-xs opacity-70">Skill Influencer Knowledge Passport</p>
        </div>
        <Award className="h-8 w-8 shrink-0" />
      </div>
      <dl className="grid grid-cols-2 gap-4 p-6 text-sm">
        {rows.filter(([, v]) => v).map(([label, v]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground pt-2">{label}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
