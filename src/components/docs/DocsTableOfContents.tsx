/**
 * Docs "On this page" table of contents.
 *
 * Reads `##` / `###` headings from the rendered markdown body and links
 * to the slugified ids `DocsMarkdown` emits. Rendered as a sticky right
 * rail on wide screens (`xl`+); hidden below that (the page is short
 * enough to scan). Active-section tracking via `IntersectionObserver`.
 */
import { useEffect, useMemo, useState } from 'react';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { docsStrings } from '@/docs/strings';
import { extractHeadings, type DocsHeading } from '@/docs/lib/headings';
import { cn } from '@/lib/utils';

interface DocsTableOfContentsProps {
  body: string;
  className?: string;
}

export function DocsTableOfContents({ body, className }: DocsTableOfContentsProps) {
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  const headings = useMemo<DocsHeading[]>(() => extractHeadings(body), [body]);
  const [activeId, setActiveId] = useState<string>('');

  useEffect(() => {
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: [0, 1] },
    );

    headings.forEach((heading) => {
      const el = document.getElementById(heading.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  return (
    <nav aria-label={t.onThisPage} className={cn('text-sm', className)}>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {t.onThisPage}
      </p>
      <ul className="space-y-1 border-s border-border ps-3">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={cn(
                'block leading-snug transition-colors',
                heading.level === 3 && 'ps-3',
                activeId === heading.id
                  ? 'font-medium text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
