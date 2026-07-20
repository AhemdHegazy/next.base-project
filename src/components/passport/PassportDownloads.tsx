import { Download, FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Download controls for a qualifying student's earned passport PDF + badge image,
 * reusing the server-issued `pdf_url` / `badge_url` (no client compositing here —
 * the plain earned artifacts). Each button hides when its url is absent, so the
 * control renders nothing for a student who holds neither. Dropped into the admin,
 * manager and teacher student rows/details beside PassportBadge.
 */
export function PassportDownloads({
  pdf_url,
  badge_url,
  name,
  size = 'sm',
  className,
}: {
  pdf_url?: string | null;
  badge_url?: string | null;
  name?: string | null;
  size?: 'sm' | 'default';
  className?: string;
}) {
  if (!pdf_url && !badge_url) return null;

  const slug = (name || 'الطالب').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-') || 'الطالب';

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} dir="rtl">
      {pdf_url && (
        <Button asChild variant="outline" size={size} onClick={(e) => e.stopPropagation()}>
          <a href={pdf_url} target="_blank" rel="noopener noreferrer" download={`جواز-${slug}.pdf`}>
            <FileDown className="h-4 w-4 ml-2" />
            تحميل الجواز
          </a>
        </Button>
      )}
      {badge_url && (
        <Button asChild variant="outline" size={size} onClick={(e) => e.stopPropagation()}>
          <a href={badge_url} target="_blank" rel="noopener noreferrer" download={`بادج-${slug}.png`}>
            <Download className="h-4 w-4 ml-2" />
            تحميل البادج
          </a>
        </Button>
      )}
    </div>
  );
}
