import { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
import { AudioPlayer } from '@/components/ui/audio-player';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  CategoryChip, CategoryFolderTabs, buildFolderTabs, filterByFolder,
  type CategoryFilter,
} from '@/components/workshops/CategoryFolderTabs';
import { cn } from '@/lib/utils';
import {
  RESOURCE_TYPE_LABELS,
  type ResourceCategory, type ResourceType, type SupportingResource,
} from '@/types/resource';

type FileUrlPayload = {
  url?: string | null;
  base64?: string | null;
  mime?: string | null;
};

type FileUrlResponse = { data?: FileUrlPayload } | FileUrlPayload;

export type WorkshopsBrowseApi = {
  list: () => Promise<{ data: unknown }>;
  fileUrl: (id: number) => Promise<FileUrlResponse>;
};

const WorkshopsBrowseApiContext = createContext<WorkshopsBrowseApi | null>(null);

function useWorkshopsBrowseApi(): WorkshopsBrowseApi {
  const api = useContext(WorkshopsBrowseApiContext);
  if (!api) throw new Error('WorkshopsBrowseApiContext missing');
  return api;
}

const TYPE_ICON: Record<ResourceType, React.ElementType> = {
  video_youtube:    Youtube,
  podcast:          Mic,
  image:            ImageIcon,
  pdf:              FileText,
  article:          BookOpen,
  study:            FileText,
  link:             LinkIcon,
  journey_workshop: FileText,
};

/** When Vite proxies /api, prefer a same-origin path so PDF fetch skips CORS. */
function toSameOriginApiUrl(absoluteOrPath: string): string {
  const apiBase = import.meta.env.VITE_LARAVEL_API_BASE_URL as string | undefined;
  if (!apiBase?.startsWith('/')) return absoluteOrPath;
  try {
    const u = new URL(absoluteOrPath, window.location.origin);
    return `${u.pathname}${u.search}`;
  } catch {
    return absoluteOrPath;
  }
}

/** Decode API-inlined base64 into an application/pdf blob URL. */
function base64ToPdfBlobUrl(base64: string, mime = 'application/pdf'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'application/pdf' }));
}

/**
 * Renders a PDF inline.
 *
 * Prefer base64 from the JSON API (IDM intercepts application/pdf streams and
 * returns 204). Fall back to a same-origin signed URL in an object/iframe for
 * larger files. Never fetch the PDF binary with Authorization — that races a
 * CORS preflight on `artisan serve`.
 */
function PdfViewer({ resourceId, fileUrl, title }: { resourceId: number; fileUrl: string; title: string }) {
  const api = useWorkshopsBrowseApi();
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    let created: string | null = null;
    setState('loading');
    setEmbedUrl(null);

    api.fileUrl(resourceId)
      .then((res) => {
        if (cancelled) return;
        const payload = (('data' in res && res.data) ? res.data : res) as FileUrlPayload;
        if (payload.base64) {
          created = base64ToPdfBlobUrl(payload.base64, payload.mime ?? 'application/pdf');
          setEmbedUrl(created);
          setState('ready');
          return;
        }
        if (payload.url) {
          setEmbedUrl(toSameOriginApiUrl(payload.url));
          setState('ready');
          return;
        }
        throw new Error('missing file payload');
      })
      .catch(() => { if (!cancelled) setState('error'); });

    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [api, resourceId]);

  const openHref = embedUrl ?? fileUrl;
  const canDownload = !!embedUrl?.startsWith('blob:');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {openHref && (
          <>
            <Button variant="outline" size="sm" asChild>
              <a
                href={openHref}
                {...(canDownload ? { download: `${title || 'file'}.pdf` } : { target: '_blank', rel: 'noopener noreferrer' })}
              >
                <Download className="h-4 w-4 ml-1" />
                تحميل
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={openHref} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 ml-1" />
                فتح في تبويب جديد
              </a>
            </Button>
          </>
        )}
      </div>

      {state === 'loading' && (
        <div className="h-[75vh] rounded-lg border bg-muted/30 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          جارٍ تحميل الملف…
        </div>
      )}

      {state === 'error' && (
        <div className="rounded-lg border bg-muted/30 p-6 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground text-center">
          <p>تعذّر تحميل الملف داخل الصفحة.</p>
          <p className="text-xs max-w-sm">
            إن كان مثبتاً لديك Internet Download Manager (IDM)، عطّل تكامل المتصفح لهذا الموقع ثم أعد المحاولة.
          </p>
          <Button variant="outline" size="sm" asChild>
            <a href={openHref} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 ml-1" />
              فتح الملف مباشرة
            </a>
          </Button>
        </div>
      )}

      {state === 'ready' && embedUrl && (
        <iframe
          src={`${embedUrl}#view=FitH`}
          title={title}
          className="w-full rounded-lg border bg-white"
          style={{ height: '75vh', border: 0 }}
        />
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
            {img.caption && <p className="text-xs text-muted-foreground pt-2mt-1">{img.caption}</p>}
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

/**
 * A podcast is one of four things, decided server-side in `podcast_kind`: an uploaded file,
 * a direct audio link, a framable platform page, or a link we can only offer to open.
 * `podcast_kind` is absent on responses cached from before that field existed, so the source
 * is re-derived here from the fields that have always been present.
 */
function PodcastContent({ r }: { r: SupportingResource }) {
  const kind = r.podcast_kind ?? (r.file_url ? 'file' : r.url ? 'link' : null);

  if (kind === 'file' && r.file_url) {
    return <AudioPlayer src={r.file_url} />;
  }

  if (kind === 'audio_url' && r.url) {
    return <AudioPlayer src={r.url} />;
  }

  if (kind === 'embed' && r.podcast_embed_url) {
    return (
      <div className="rounded-lg overflow-hidden border bg-muted/40">
        <iframe
          src={r.podcast_embed_url}
          title={r.title_ar}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
          className="w-full"
          style={{ height: '232px', border: 0 }}
        />
      </div>
    );
  }

  if (r.url) {
    return (
      <Button variant="outline" className="w-full gap-2" asChild>
        <a href={r.url} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="h-4 w-4" />
          فتح البودكاست
        </a>
      </Button>
    );
  }

  return null;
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

      {(r.type === 'pdf' || r.type === 'study' || r.type === 'journey_workshop') && r.file_url && (
        <PdfViewer resourceId={r.id} fileUrl={r.file_url} title={r.title_ar} />
      )}

      {r.type === 'podcast' && <PodcastContent r={r} />}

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

      {(r.type === 'link' || (r.type === 'journey_workshop' && r.url && !r.file_url)) && r.url && (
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
        {r.title_en && <p className="text-xs text-muted-foreground pt-2truncate">{r.title_en}</p>}
        {r.category && <CategoryChip category={r.category} className="mt-1.5" />}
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
              <p className="text-sm text-muted-foreground mt-3">{resource.description_ar}</p>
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

export function WorkshopsBrowse({ api }: { api: WorkshopsBrowseApi }) {
  const [items, setItems] = useState<SupportingResource[]>([]);
  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ResourceType | 'all'>('all');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [selected, setSelected] = useState<SupportingResource | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.list();
      const payload = res.data as { data?: SupportingResource[]; categories?: ResourceCategory[] };
      const data = payload.data ?? (res.data as unknown as SupportingResource[]);
      setItems(Array.isArray(data) ? data : []);
      setCategories(Array.isArray(payload.categories) ? payload.categories : []);
    } catch {
      toast.error('فشل تحميل المادة الإثرائية');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  // Folder first, then type — so the type pills always describe the open folder.
  const inFolder = filterByFolder(items, catFilter);
  const filtered = filter === 'all' ? inFolder : inFolder.filter(i => i.type === filter);
  const types = Array.from(new Set(inFolder.map(i => i.type)));

  // Every domain gets a tab here, empty or not, so the folders keep fixed positions.
  const folderTabs = buildFolderTabs(items, categories);

  // A type selected in one folder would leave the next one looking empty.
  const selectFolder = (folder: CategoryFilter) => { setCatFilter(folder); setFilter('all'); };

  return (
    <WorkshopsBrowseApiContext.Provider value={api}>
      <div className="space-y-6" dir="rtl">
        <div>
          <h1 className="text-2xl font-bold">المادة الإثرائية والمرفقات المساندة</h1>
          <p className="text-muted-foreground text-sm mt-1">محتوى إضافي يدعم رحلتك المهارية</p>
        </div>

        <CategoryFolderTabs tabs={folderTabs} value={catFilter} onChange={selectFolder} />

        {types.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={filter === 'all' ? 'default' : 'outline'}
              onClick={() => setFilter('all')}
            >
              الكل ({inFolder.length})
            </Button>
            {types.map(t => (
              <Button
                key={t}
                size="sm"
                variant={filter === t ? 'default' : 'outline'}
                onClick={() => setFilter(t)}
              >
                {RESOURCE_TYPE_LABELS[t]}
                <span className="mr-2 text-xs opacity-70">({inFolder.filter(i => i.type === t).length})</span>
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
    </WorkshopsBrowseApiContext.Provider>
  );
}

const studentWorkshopsApi: WorkshopsBrowseApi = {
  list: () => studentApi.supportingResources.list(),
  fileUrl: (id) => studentApi.supportingResources.fileUrl(id),
};

export default function StudentWorkshopsPage() {
  return (
    <StudentLayout>
      <WorkshopsBrowse api={studentWorkshopsApi} />
    </StudentLayout>
  );
}
