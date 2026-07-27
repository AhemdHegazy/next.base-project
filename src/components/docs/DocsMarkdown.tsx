/**
 * Markdown renderer for docs content.
 *
 * Uses `react-markdown` + `remark-gfm` (tables, task lists, autolinks) and
 * `rehype-raw` (so any intentional inline HTML in a page renders). Every
 * element is styled with **semantic Tailwind tokens** (`text-foreground`,
 * `bg-muted`, `border-border`, `text-primary`, …) so the output stays
 * readable in both light and dark mode with zero per-component dark
 * wiring — exactly like the rest of the app.
 *
 * Two content-specific rewrites happen here:
 *  - internal `.md` links (`../features/timesheets.md`) → in-app routes
 *    via `<Link>` (keeps the user inside the docs SPA),
 *  - heading ids are slugified so the table of contents can deep-link.
 */
import { isValidElement, memo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { cn } from '@/lib/utils';
import { resolveInternalDocLink } from '@/docs/lib/parse';
import { slugify } from '@/docs/lib/headings';
import { DocsImage } from './DocsImage';

/** Recursively flatten React node children into a plain-text string. */
function nodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return nodeText(props.children);
  }
  return '';
}

interface DocsMarkdownProps {
  /** Already language-resolved markdown body. */
  content: string;
  className?: string;
}

export const DocsMarkdown = memo(function DocsMarkdown({
  content,
  className,
}: DocsMarkdownProps) {
  return (
    <div
      className={cn(
        // Base prose, all token-driven so light/dark just work. `dir` is
        // set by the enclosing `DocsLayout` root (rtl for Arabic, ltr for
        // English) and inherited here.
        'text-sm leading-7 text-foreground/90',
        // Reset nested <code> when it sits inside a <pre> so blocks don't
        // get the inline-code chip styling.
        '[&_pre_code]:bg-transparent [&_pre_code]:border-0 [&_pre_code]:p-0 [&_pre_code]:font-mono [&_pre_code]:text-inherit',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          h1: ({ children }) => (
            <h1 className="mb-4 mt-2 font-display text-3xl font-bold tracking-tight text-foreground">
              {children}
            </h1>
          ),
          h2: ({ children }) => {
            const id = slugify(nodeText(children));
            return (
              <h2
                id={id}
                className="mb-3 mt-8 scroll-mt-24 border-b border-border pb-2 font-display text-2xl font-semibold text-foreground"
              >
                {children}
              </h2>
            );
          },
          h3: ({ children }) => {
            const id = slugify(nodeText(children));
            return (
              <h3
                id={id}
                className="mb-2 mt-6 scroll-mt-24 font-display text-xl font-semibold text-foreground"
              >
                {children}
              </h3>
            );
          },
          h4: ({ children }) => (
            <h4 className="mb-2 mt-5 font-display text-lg font-semibold text-foreground">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="mb-4 leading-7 text-foreground/90">{children}</p>,
          a: ({ children, href = '' }) => {
            const internal = resolveInternalDocLink(href);
            if (internal) {
              return (
                <Link
                  to={internal}
                  className="font-medium text-primary underline decoration-primary/40 underline-offset-2 transition-colors hover:decoration-primary"
                >
                  {children}
                </Link>
              );
            }
            const isHash = href.startsWith('#');
            return (
              <a
                href={href}
                {...(!isHash && { target: '_blank', rel: 'noopener noreferrer' })}
                className="font-medium text-primary underline decoration-primary/40 underline-offset-2 transition-colors hover:decoration-primary"
              >
                {children}
              </a>
            );
          },
          ul: ({ children }) => (
            <ul className="mb-4 list-disc space-y-1 ps-6 text-foreground/90 marker:text-muted-foreground">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-4 list-decimal space-y-1 ps-6 text-foreground/90 marker:text-muted-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-7">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
          em: ({ children }) => <em className="text-foreground">{children}</em>,
          blockquote: ({ children }) => (
            <blockquote className="mb-4 rounded-e-lg border-s-4 border-primary/40 bg-muted/50 py-2 ps-4 pe-3 text-muted-foreground">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-6 border-border" />,
          code: ({ children }) => (
            <code className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
              {children}
            </code>
          ),
          pre: ({ children }) => (
            <pre className="my-4 overflow-x-auto rounded-lg border border-border bg-muted p-4 font-mono text-sm leading-relaxed text-foreground">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
          th: ({ children }) => (
            <th className="border-b border-border px-3 py-2 text-start font-semibold text-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-border px-3 py-2 align-top text-foreground/90">
              {children}
            </td>
          ),
          img: ({ src = '', alt = '' }) => (
            <DocsImage src={typeof src === 'string' ? src : ''} alt={alt} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
