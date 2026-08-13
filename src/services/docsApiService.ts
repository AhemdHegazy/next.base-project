import { laravelDelete, laravelGet } from '@/integrations/laravel/client';

/**
 * Reading side of the docs centre.
 *
 * The public and signed-in endpoints return identical shapes — the backend
 * resolves the audience from the caller — so every call here takes a
 * `signedIn` flag and swaps only the prefix.
 */

export interface DocTag {
  id: number;
  name_ar: string | null;
  slug: string | null;
  color: string | null;
  order?: number | null;
}

export type DocBlock =
  | { id: string; type: 'rich_text'; markdown: string }
  | { id: string; type: 'callout'; variant: 'info' | 'tip' | 'warning'; markdown: string }
  | {
      id: string;
      type: 'image';
      url: string;
      alt: string | null;
      caption: string | null;
      size: 'full' | 'wide' | 'narrow';
    }
  | {
      id: string;
      type: 'video';
      provider: 'youtube' | 'vimeo';
      url: string;
      embed_id: string;
      caption: string | null;
    };

export interface DocSummary {
  id: number;
  slug: string | null;
  title_ar: string | null;
  summary_ar: string | null;
  section_id: number | null;
  order: number | null;
  tags?: DocTag[];
}

export interface DocDetail extends DocSummary {
  blocks: DocBlock[];
  schema_version: number | null;
  is_published: boolean;
  visible_to_public: boolean;
  visible_to_students: boolean;
  visible_to_teachers: boolean;
  visible_to_managers: boolean;
  updated_at?: string | null;
}

export interface DocsIndexSection {
  /** null for the synthetic "مستندات عامة" group holding section-less docs. */
  id: number | null;
  title_ar: string | null;
  slug: string | null;
  icon: string | null;
  order: number | null;
  docs: DocSummary[];
}

export interface DocsIndex {
  sections: DocsIndexSection[];
  tags: DocTag[];
}

const GUEST_HISTORY_KEY = 'docs.search-history';
const GUEST_HISTORY_LIMIT = 8;

const prefix = (signedIn: boolean) => (signedIn ? '/docs' : '/public/docs');

function searchPath(signedIn: boolean, q: string, tagIds: number[]): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  // Laravel reads repeated `tags[]` keys as an array; URLSearchParams cannot
  // express that on its own, so the key carries the brackets.
  tagIds.forEach((id) => params.append('tags[]', String(id)));
  const qs = params.toString();
  return `${prefix(signedIn)}/search${qs ? `?${qs}` : ''}`;
}

/** Guests keep their history in the browser — the server never logs them. */
function readGuestHistory(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestHistory(term: string): string[] {
  const trimmed = term.trim();
  if (!trimmed) return readGuestHistory();
  const next = [trimmed, ...readGuestHistory().filter((v) => v !== trimmed)].slice(0, GUEST_HISTORY_LIMIT);
  try {
    localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // A full or disabled localStorage must not break searching.
  }
  return next;
}

export const docsApi = {
  index: (signedIn: boolean) => laravelGet<DocsIndex>(prefix(signedIn)),

  show: (signedIn: boolean, slug: string) =>
    laravelGet<DocDetail>(`${prefix(signedIn)}/${encodeURIComponent(slug)}`),

  search: (signedIn: boolean, q: string, tagIds: number[] = []) =>
    laravelGet<DocSummary[]>(searchPath(signedIn, q, tagIds)),

  history: async (signedIn: boolean): Promise<string[]> => {
    if (!signedIn) return readGuestHistory();
    try {
      return await laravelGet<string[]>('/docs/search-history');
    } catch {
      // History is a convenience — a failure here must not blank the page.
      return [];
    }
  },

  /** Server-side history is written by the search endpoint itself. */
  rememberLocally: (signedIn: boolean, term: string) => (signedIn ? undefined : writeGuestHistory(term)),

  clearHistory: async (signedIn: boolean): Promise<void> => {
    if (!signedIn) {
      try {
        localStorage.removeItem(GUEST_HISTORY_KEY);
      } catch {
        // ignore
      }
      return;
    }
    await laravelDelete('/docs/search-history');
  },
};
