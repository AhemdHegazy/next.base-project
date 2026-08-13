import ReactMarkdown from 'react-markdown';
import { Info, Lightbulb, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DocBlock } from '@/services/docsApiService';

/**
 * Renders a document's blocks.
 *
 * The one renderer used by the public page, the in-app page, and the admin
 * live preview — the same trick GuestPageView uses, so the three cannot drift.
 *
 * Rich text goes through react-markdown with no rehype-raw plugin, so any HTML
 * an author types is shown as text rather than executed. Bold, lists, and links
 * come free with markdown.
 */

interface Props {
  blocks: DocBlock[];
  className?: string;
}

const PROSE = [
  'leading-loose text-[15px] text-foreground/90',
  '[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-foreground',
  '[&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-foreground',
  '[&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-foreground',
  '[&_p]:my-3',
  '[&_ul]:list-disc [&_ul]:mr-6 [&_ul]:my-3 [&_ol]:list-decimal [&_ol]:mr-6 [&_ol]:my-3',
  '[&_li]:my-1.5',
  '[&_strong]:font-bold [&_strong]:text-foreground [&_em]:italic',
  '[&_a]:text-[#38a093] [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-[#2b7d72]',
  '[&_blockquote]:border-r-4 [&_blockquote]:border-[#38a093]/40 [&_blockquote]:pr-4 [&_blockquote]:text-muted-foreground',
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13px]',
  '[&_hr]:my-6 [&_hr]:border-border',
].join(' ');

const CALLOUTS = {
  info: { Icon: Info, wrap: 'border-[#38a093]/35 bg-[#38a093]/[0.07]', icon: 'text-[#38a093]' },
  tip: { Icon: Lightbulb, wrap: 'border-amber-400/40 bg-amber-400/[0.09]', icon: 'text-amber-600' },
  warning: { Icon: TriangleAlert, wrap: 'border-red-400/40 bg-red-400/[0.08]', icon: 'text-red-600' },
} as const;

const IMAGE_WIDTH = {
  full: 'max-w-full',
  wide: 'max-w-2xl',
  narrow: 'max-w-md',
} as const;

function embedSrc(block: Extract<DocBlock, { type: 'video' }>): string {
  return block.provider === 'vimeo'
    ? `https://player.vimeo.com/video/${block.embed_id}`
    : `https://www.youtube.com/embed/${block.embed_id}`;
}

export function DocBlocksRenderer({ blocks, className }: Props) {
  if (!blocks?.length) {
    return <p className="py-10 text-center text-sm text-muted-foreground">لا يوجد محتوى في هذا المستند بعد.</p>;
  }

  return (
    <div dir="rtl" className={cn('space-y-5', className)}>
      {blocks.map((block) => {
        if (block.type === 'rich_text') {
          return (
            <div key={block.id} className={PROSE}>
              <ReactMarkdown>{block.markdown}</ReactMarkdown>
            </div>
          );
        }

        if (block.type === 'callout') {
          const { Icon, wrap, icon } = CALLOUTS[block.variant] ?? CALLOUTS.info;
          return (
            <div key={block.id} className={cn('flex gap-3 rounded-xl border p-4', wrap)}>
              <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', icon)} />
              <div className={cn(PROSE, '[&_p]:my-1 flex-1')}>
                <ReactMarkdown>{block.markdown}</ReactMarkdown>
              </div>
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <figure key={block.id} className={cn('mx-auto', IMAGE_WIDTH[block.size] ?? IMAGE_WIDTH.full)}>
              <img
                src={block.url}
                alt={block.alt ?? ''}
                loading="lazy"
                className="w-full rounded-xl border border-border shadow-sm"
              />
              {block.caption ? (
                <figcaption className="mt-2 text-center text-xs text-muted-foreground">{block.caption}</figcaption>
              ) : null}
            </figure>
          );
        }

        if (block.type === 'video') {
          return (
            <figure key={block.id} className="mx-auto max-w-2xl">
              <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                <iframe
                  src={embedSrc(block)}
                  title={block.caption ?? 'فيديو'}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              {block.caption ? (
                <figcaption className="mt-2 text-center text-xs text-muted-foreground">{block.caption}</figcaption>
              ) : null}
            </figure>
          );
        }

        return null;
      })}
    </div>
  );
}
