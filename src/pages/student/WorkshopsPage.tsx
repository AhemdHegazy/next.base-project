import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Youtube, Mic, FileText, Image as ImageIcon, BookOpen,
  ExternalLink, Link as LinkIcon, Library,
} from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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

function ResourceCard({ r }: { r: SupportingResource }) {
  const Icon = TYPE_ICON[r.type] ?? Library;
  const isImageGallery = r.type === 'image';

  return (
    <article className="rounded-xl border bg-card overflow-hidden">
      <header className="flex items-start gap-3 p-4 border-b">
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold">{r.title_ar}</h3>
          {r.title_en && <p className="text-xs text-muted-foreground">{r.title_en}</p>}
          <Badge variant="outline" className="mt-2 text-xs">{RESOURCE_TYPE_LABELS[r.type] ?? r.type}</Badge>
        </div>
      </header>

      {r.description_ar && (
        <p className="px-4 py-3 text-sm text-muted-foreground">{r.description_ar}</p>
      )}

      <div className="p-4 space-y-3 bg-muted/20">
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

        {r.type === 'pdf' && r.file_url && (
          <div className="rounded-lg overflow-hidden border bg-white">
            <iframe src={r.file_url} title={r.title_ar} className="w-full" style={{ height: '70vh', border: 0 }} />
          </div>
        )}

        {r.type === 'study' && r.file_url && (
          <div className="rounded-lg overflow-hidden border bg-white">
            <iframe src={r.file_url} title={r.title_ar} className="w-full" style={{ height: '70vh', border: 0 }} />
          </div>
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
          <div className={cn(
            'grid gap-2',
            r.files.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3',
          )}>
            {isImageGallery && r.files.length === 0 && r.file_url && (
              <img src={r.file_url} alt={r.title_ar} className="rounded-lg w-full max-h-96 object-contain bg-muted" />
            )}
            {r.files.map(f => (
              <a key={f.id} href={f.file_url} target="_blank" rel="noopener noreferrer" className="block">
                <img src={f.file_url} alt={f.caption_ar ?? r.title_ar} className="rounded-lg w-full h-48 object-cover hover:opacity-90 transition" />
                {f.caption_ar && <p className="text-xs text-muted-foreground mt-1">{f.caption_ar}</p>}
              </a>
            ))}
          </div>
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
    </article>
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

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await studentApi.supportingResources.list();
      const data = (res.data as { data: SupportingResource[] }).data
        ?? (res.data as unknown as SupportingResource[]);
      setItems(Array.isArray(data) ? data : []);
    } catch {
      toast.error('فشل تحميل الورش');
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
          <h1 className="text-2xl font-bold">الورش والمرفقات المساندة</h1>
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
            <p>لا توجد ورش في هذا التصنيف بعد.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map(r => <ResourceCard key={r.id} r={r} />)}
          </div>
        )}
      </div>
    </StudentLayout>
  );
}