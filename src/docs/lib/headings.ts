/**
 * Heading extraction + slugification for the docs table of contents.
 *
 * The renderer (`DocsMarkdown`) and the table-of-contents component must
 * agree on the `id` each `##` / `###` heading gets, so the ToC anchor
 * links scroll to the right place. Both call `slugify`, and the ToC reads
 * its entries from `extractHeadings`.
 */
import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';

export interface DocsHeading {
  id: string;
  text: string;
  /** 2 for `##`, 3 for `###`. */
  level: 2 | 3;
}

/** Strip inline markdown (bold/code/links) to plain text. */
function plainText(md: string): string {
  return md
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();
}

/** URL-safe slug, ASCII + Arabic friendly (Arabic chars kept as-is). */
export function slugify(text: string): string {
  const cleaned = plainText(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'section';
}

/**
 * Extract `##` and `###` headings from a markdown body, skipping fenced
 * code blocks. `#` (h1) is intentionally ignored — each page already has
 * its own title rendered outside the markdown.
 */
export function extractHeadings(md: string): DocsHeading[] {
  const lines = md.split(/\r?\n/);
  const headings: DocsHeading[] = [];
  let inFence = false;

  for (const line of lines) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const level = (match[1].length as 2 | 3);
    const text = plainText(match[2]);
    headings.push({ id: slugify(text), text, level });
  }

  // De-duplicate ids (two headings with the same text) by suffixing -1, -2.
  const seen = new Map<string, number>();
  return headings.map((heading) => {
    const count = seen.get(heading.id) ?? 0;
    seen.set(heading.id, count + 1);
    return count === 0 ? heading : { ...heading, id: `${heading.id}-${count}` };
  });
}

/** Narrow a value to a lucide icon component type (for prop typing). */
export type IconComponent = ComponentType<LucideProps>;
