import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Youtube, Mic, FileText, Image as ImageIcon, BookOpen,
  ExternalLink, Link as LinkIcon, Library, Eye, Download,
  ChevronLeft, ChevronRight, Loader2,
} from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { RESOURCE_TYPE_LABELS, type ResourceType, type SupportingResource } from '@/types/resource';

const TYPE_ICON: Record<ResourceType, React.ElementType> = {
  video_youtube: Youtube,
  podcast:       Mic,
  image:         ImageIcon,
  pdf:           FileText,
  article:       BookOpen,
  study:         FileText,
  link:          LinkIcon,
};

/**
 * Renders a PDF inline. The public /storage URL is cross-origin (backend :8000 vs
 * SPA :8080), and browsers download — rather than display — a cross-origin PDF in
 * an iframe. So we fetch the file through the API (which carries CORS + auth) as a
 * blob and point the iframe at a same-origin blob: URL, which the browser renders
 * in place. The download button saves that same blob; a direct-link fallback
 * covers a failed fetch.
 */
function PdfViewer({ resourceId, fileUrl, title }: { resourceId: number; fileUrl: string; title: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const filenameRef = useRef('file.pdf');

  useEffect(() => {
    let cancelled = false;
    let created: string | null = null;
    setState('loading');
    setBlobUrl(null);

    studentApi.supportingResources.file(resourceId)
      .then(({ blob, filename }) => {
        if (cancelled) return;
        filenameRef.current = filename || `${title}.pdf`;
        created = URL.createObjectURL(blob);
        setBlobUrl(created);
        setState('ready');
      })
      .catch(() => { if (!cancelled) setState('error'); });

    return () => { cancelled = true; if (created) URL.revokeObjectURL(created); };
  }, [resourceId, title]);

  const download = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filenameRef.current;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={download} disabled={!blobUrl}>
          <Download className="h-4 w-4 ml-1" />
          تحميل
        </Button>
        {blobUrl && (
          <Button variant="outline" size="sm" asChild>
            <a href={blobUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 ml-1" />
              فتح في تبويب جديد
            </a>
          </Button>
        )}
      </div>

      {state === 'loading' && (
        <div className="h-[75vh] rounded-lg border bg-muted/30 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          جارٍ تحميل الملف…
        </div>
      )}

      {state === 'error' && (
        <div className="rounded-lg border bg-muted/30 p-6 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
          <p>تعذّر تحميل الملف داخل الصفحة.</p>
          <Button variant="outline" size="sm" asChild>
            <a href={fileUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 ml-1" />
              فتح الملف مباشرة
            </a>
          </Button>
        </div>
      )}

      {state === 'ready' && blobUrl && (
        <iframe src={blobUrl} title={title} className="w-full rounded-lg border bg-white" style={{ height: '75vh', border: 0 }} />
      )}
    </div>
  );
}

interface LightboxImage { url: string; caption?: string | null }

/**
 * Full-screen image viewer with prev/next + keyboard nav. Implemented as a nested
 * Radix dialog so its own overlay/Escape/outside-click are handled as the topmost
 * layer — closing it never dismisses the underlying resource dialog.
 */
/**
 * Restyles the close button `DialogContent` renders for us, rather than adding a
 * second one next to it.
 *
 * It ships as a bare `X` inheriting `text-foreground` at `opacity-70`, which is
 * near-black — invisible against this panel's `bg-black/95`. It is the last
 * `<button>` child (the primitive appends it after `children`), so the prev/next
 * arrows above are untouched by this selector.
 */
const LIGHTBOX_CLOSE_BUTTON = [
  '[&>button:last-of-type]:z-50',
  '[&>button:last-of-type]:flex [&>button:last-of-type]:h-11 [&>button:last-of-type]:w-11',
  '[&>button:last-of-type]:items-center [&>button:last-of-type]:justify-center',
  '[&>button:last-of-type]:rounded-full [&>button:last-of-type]:bg-white/15',
  '[&>button:last-of-type]:text-white [&>button:last-of-type]:opacity-100',
  '[&>button:last-of-type]:ring-1 [&>button:last-of-type]:ring-white/30',
  'hover:[&>button:last-of-type]:bg-white/30',
].join(' ');

function ImageLightbox({ images, index, open, onClose, onIndex }: {
  images: LightboxImage[];
  index: number;
  open: boolean;
  onClose: () => void;
  onIndex: (i: number) => void;
}) {
  const count = images.length;
  const prev = () => onIndex((index - 1 + count) % count);
  const next = () => onIndex((index + 1) % count);

  useEffect(() => {
    if (!open || count <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') next();       // RTL: left advances
      else if (e.key === 'ArrowRight') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const img = images[index];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        dir="rtl"
        scrollable={false}
        className={cn(
          'max-w-[96vw] w-[96vw] max-h-[95vh] h-[95vh] p-2 bg-black/95 border-0 flex items-center justify-center',
          LIGHTBOX_CLOSE_BUTTON,
        )}
      >
        <DialogTitle className="sr-only">عارض الصور</DialogTitle>
        {img && (
          <>
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  className="absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center z-20"
                  aria-label="السابق"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center z-20"
                  aria-label="التالي"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              </>
            )}
            <figure className="flex flex-col items-center max-w-full max-h-full">
              <img src={img.url} alt={img.caption ?? ''} className="max-w-[90vw] max-h-[82vh] object-contain rounded-lg" />
              {img.caption && <figcaption className="text-center text-white/80 text-sm mt-3">{img.caption}</figcaption>}
              {count > 1 && <div className="text-center text-white/60 text-xs mt-1">{index + 1} / {count}</div>}
            </figure>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Thumbnail grid; clicking any image opens the lightbox at that position. */
function ImageGallery({ images }: { images: LightboxImage[] }) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  if (images.length === 0) return null;

  return (
    <>
      <div className={cn('grid gap-2', images.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3')}>
        {images.map((img, i) => (
          <button key={i} type="button" onClick={() => setLightbox(i)} className="group block text-right">
            <img
              src={img.url}
              alt={img.caption ?? ''}
              className={cn(
                'rounded-lg w-full object-cover cursor-zoom-in group-hover:opacity-90 transition',
                images.length === 1 ? 'max-h-[60vh] object-contain bg-muted' : 'h-40',
              )}
            />
            {img.caption && <p className="text-xs text-muted-foreground mt-1">{img.caption}</p>}
          </button>
        ))}
      </div>
      <ImageLightbox
        images={images}
        index={lightbox ?? 0}
        open={lightbox !== null}
        onClose={() => setLightbox(null)}
        onIndex={setLightbox}
      />
    </>
  );
}

/** The full body of one resource — the part hidden on the card and shown in the dialog. */
function ResourceContent({ r }: { r: SupportingResource }) {
  return (
    <div className="space-y-3">
      {r.type === 'video_youtube' && r.youtube_embed_id && (
        <div className="aspect-video rounded-lg overflow-hidden bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${r.youtube_embed_id}`}
            title={r.title_ar}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full"
          />
        </div>
      )}

      {(r.type === 'pdf' || r.type === 'study') && r.file_url && (
        <PdfViewer resourceId={r.id} fileUrl={r.file_url} title={r.title_ar} />
      )}

      {r.type === 'podcast' && (
        <>
          {r.is_podcast_external && r.url ? (
            <div className="rounded-lg overflow-hidden border bg-muted/40 p-4">
              <iframe src={r.url} title={r.title_ar} className="w-full" style={{ height: '180px', border: 0 }} />
            </div>
          ) : r.file_url ? (
            <audio controls className="w-full" src={r.file_url}>
              متصفحك لا يدعم تشغيل الصوت.
            </audio>
          ) : null}
        </>
      )}

      {r.type === 'image' && (
        <ImageGallery
          images={
            r.files.length > 0
              ? r.files.map(f => ({ url: f.file_url, caption: f.caption_ar }))
              : r.file_url ? [{ url: r.file_url, caption: null }] : []
          }
        />
      )}

      {r.type === 'article' && r.body_markdown && (
        <MarkdownPreview source={r.body_markdown} />
      )}

      {r.type === 'link' && r.url && (
        <Button variant="outline" className="w-full gap-2" asChild>
          <a href={r.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            فتح الرابط
          </a>
        </Button>
      )}
    </div>
  );
}

/** Compact card: icon + title + type + description only. Content opens in a dialog. */
function ResourceCard({ r, onOpen }: { r: SupportingResource; onOpen: () => void }) {
  const Icon = TYPE_ICON[r.type] ?? Library;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group text-right rounded-xl border bg-card p-4 flex items-start gap-3 transition hover:border-primary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="h-11 w-11 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold truncate">{r.title_ar}</h3>
          <Badge variant="outline" className="text-xs shrink-0">{RESOURCE_TYPE_LABELS[r.type] ?? r.type}</Badge>
        </div>
        {r.title_en && <p className="text-xs text-muted-foreground truncate">{r.title_en}</p>}
        {r.description_ar && (
          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{r.description_ar}</p>
        )}
        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary mt-2 group-hover:gap-1.5 transition-all">
          <Eye className="h-3.5 w-3.5" />
          عرض
        </span>
      </div>
    </button>
  );
}

function ResourceDetailDialog({ resource, onClose }: { resource: SupportingResource | null; onClose: () => void }) {
  const Icon = resource ? (TYPE_ICON[resource.type] ?? Library) : Library;

  return (
    <Dialog open={!!resource} onOpenChange={(v) => !v && onClose()}>
      <DialogContent dir="rtl" className="max-w-3xl max-h-[92vh] overflow-y-auto">
        {resource && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-right">
                <span className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="h-5 w-5 text-primary" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate">{resource.title_ar}</span>
                  {resource.title_en && <span className="block text-xs font-normal text-muted-foreground truncate">{resource.title_en}</span>}
                </span>
                <Badge variant="outline" className="text-xs shrink-0">{RESOURCE_TYPE_LABELS[resource.type] ?? resource.type}</Badge>
              </DialogTitle>
            </DialogHeader>

            {resource.description_ar && (
              <p className="text-sm text-muted-foreground -mt-1">{resource.description_ar}</p>
            )}

            <ResourceContent r={resource} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MarkdownPreview({ source }: { source: string }) {
  // Minimal markdown-to-React renderer (headings, paragraphs, bold, lists, links).
  // Reusing no third-party markdown lib — adequate for short workshop articles.
  const blocks = source.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return (
    <div className="prose prose-sm max-w-none dark:prose-invert" dir="rtl">
      {blocks.map((b, i) => {
        if (b.startsWith('# '))    return <h2 key={i} className="text-lg font-bold mt-3">{b.slice(2)}</h2>;
        if (b.startsWith('## '))   return <h3 key={i} className="text-base font-semibold mt-3">{b.slice(3)}</h3>;
        if (b.startsWith('- '))    return (
          <ul key={i} className="list-disc pr-5 space-y-1">
            {b.split('\n').map((l, j) => <li key={j}>{l.replace(/^- /, '')}</li>)}
          </ul>
        );
        const html = b
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-primary underline">$1</a>');
        return <p key={i} className="text-sm leading-7" dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}

export default function StudentWorkshopsPage() {
  const [items, setItems] = useState<SupportingResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ResourceType | 'all'>('all');
  const [selected, setSelected] = useState<SupportingResource | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await studentApi.supportingResources.list();
      const data = (res.data as { data: SupportingResource[] }).data
        ?? (res.data as unknown as SupportingResource[]);
      setItems(Array.isArray(data) ? data : []);
    } catch {
      toast.error('فشل تحميل المادة الإثرائية');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = filter === 'all' ? items : items.filter(i => i.type === filter);
  const types = Array.from(new Set(items.map(i => i.type)));

  return (
    <StudentLayout>
      <div className="space-y-6" dir="rtl">
        <div>
          <h1 className="text-2xl font-bold">المادة الإثرائية والمرفقات المساندة</h1>
          <p className="text-muted-foreground text-sm mt-1">محتوى إضافي يدعم رحلتك المهارية</p>
        </div>

        {types.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={filter === 'all' ? 'default' : 'outline'}
              onClick={() => setFilter('all')}
            >
              الكل ({items.length})
            </Button>
            {types.map(t => (
              <Button
                key={t}
                size="sm"
                variant={filter === t ? 'default' : 'outline'}
                onClick={() => setFilter(t)}
              >
                {RESOURCE_TYPE_LABELS[t]}
                <span className="mr-2 text-xs opacity-70">({items.filter(i => i.type === t).length})</span>
              </Button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-muted-foreground">جارٍ التحميل…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground rounded-lg border border-dashed">
            <Library className="h-12 w-12 mx-auto opacity-40 mb-3" />
            <p>لا توجد مادة إثرائية في هذا التصنيف بعد.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map(r => (
              <ResourceCard key={r.id} r={r} onOpen={() => setSelected(r)} />
            ))}
          </div>
        )}
      </div>

      <ResourceDetailDialog resource={selected} onClose={() => setSelected(null)} />
    </StudentLayout>
  );
}
