/**
 * Docs content loader + query helpers.
 *
 * Every Markdown file under `../content/**` is imported as a raw string at
 * build time via `import.meta.glob`, parsed once into the typed `DocsPage`
 * model, and exposed through the helpers below. UI components never touch
 * the filesystem or the parser directly — they call `getNavForRole`,
 * `getPage` and `searchDocs`.
 *
 * Adding a new page is a one-file operation: drop a `.md` under
 * `src/docs/content/`, restart the dev server, and nav + per-role scoping
 * + search pick it up automatically.
 */
import Fuse from 'fuse.js';
import { parseDocFile } from './parse';
import type {
  DocsGroup,
  DocsLang,
  DocsNav,
  DocsNavEntry,
  DocsPage,
  DocsRole,
  DocsSearchResult,
  DocsSearchScope,
} from './types';
import type { FeatureKey } from '@/types/featureFlags';

// Eager raw import of every page. Keys look like
// `../content/features/timesheets.md`.
const FILES = import.meta.glob('../content/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Map a Rigid role to its `roles/` page slug (engineer = `user`). */
const ROLE_SLUG: Record<DocsRole, string> = {
  admin: 'admin',
  manager: 'manager',
  accountant: 'accountant',
  user: 'engineer',
};

function toNavEntry(page: DocsPage): DocsNavEntry {
  const fm = page.frontmatter;
  return {
    slug: page.slug,
    group: page.group,
    path: page.path,
    order: fm.order,
    icon: fm.icon,
    title_ar: fm.title_ar,
    title_en: fm.title_en,
    feature_flag: fm.feature_flag,
  };
}

/** Parse every imported file (skipping the authoring-rules `_index.md`). */
const allPages: DocsPage[] = (() => {
  const pages: DocsPage[] = [];
  for (const [filePath, raw] of Object.entries(FILES)) {
    if (filePath.endsWith('/_index.md')) continue;
    const parsed = parseDocFile(raw, filePath);
    const fm = parsed.frontmatter;
    const group = fm.group as DocsGroup;
    const slug = fm.slug;
    pages.push({
      slug,
      group,
      path: `/docs/${group}/${slug}`,
      frontmatter: fm,
      body_ar: parsed.bodyAr,
      body_en: parsed.bodyEn,
      has_ar: parsed.bodyAr.length > 0,
      has_en: parsed.bodyEn.length > 0,
    });
  }
  pages.sort((a, b) =>
    a.group === b.group
      ? a.frontmatter.order - b.frontmatter.order || a.slug.localeCompare(b.slug)
      : 0,
  );
  return pages;
})();

/** All parsed docs pages (role/flag unfiltered). */
export function getAllDocsPages(): DocsPage[] {
  return allPages;
}

/** Fetch a single page by group + slug. */
export function getPage(group: DocsGroup, slug: string): DocsPage | undefined {
  return allPages.find((page) => page.group === group && page.slug === slug);
}

/** Fetch the role landing page for a role, if one exists. */
export function getRolePage(role: DocsRole): DocsPage | undefined {
  const slug = ROLE_SLUG[role];
  return allPages.find((page) => page.group === 'roles' && page.slug === slug);
}

/** Sort a copy of nav entries by their `order`. */
function sortByOrder(entries: DocsNavEntry[]): DocsNavEntry[] {
  return [...entries].sort(
    (a, b) => a.order - b.order || a.slug.localeCompare(b.slug),
  );
}

/**
 * Build the sidebar nav for a role: the role guide (pinned), every general
 * page, and the feature pages whose `roles[]` includes the role.
 *
 * Feature-flag filtering is **not** applied here — it depends on live flag
 * state. Components combine this with `filterNavByFlags` (or
 * `filterPagesByFlags`) so a flag toggle re-hides pages reactively.
 */
export function getNavForRole(role: DocsRole): DocsNav {
  const roleGuideEntry = getRolePage(role);
  const roleGuide = roleGuideEntry ? toNavEntry(roleGuideEntry) : undefined;

  const general = sortByOrder(
    allPages
      .filter((page) => page.group === 'general')
      .filter((page) => page.frontmatter.roles.includes(role))
      .map(toNavEntry),
  );

  const features = sortByOrder(
    allPages
      .filter((page) => page.group === 'features')
      .filter((page) => page.frontmatter.roles.includes(role))
      .map(toNavEntry),
  );

  return { roleGuide, general, features };
}

/** Drop nav entries whose feature flag is currently off. */
export function filterNavByFlags(
  entries: DocsNavEntry[],
  enabledFlags: ReadonlySet<FeatureKey>,
): DocsNavEntry[] {
  return entries.filter(
    (entry) => !entry.feature_flag || enabledFlags.has(entry.feature_flag),
  );
}

/** Drop full pages whose feature flag is currently off. */
export function filterPagesByFlags(
  pages: DocsPage[],
  enabledFlags: ReadonlySet<FeatureKey>,
): DocsPage[] {
  return pages.filter(
    (page) =>
      !page.frontmatter.feature_flag || enabledFlags.has(page.frontmatter.feature_flag),
  );
}

/** Title for a page in the active language. */
export function pageTitle(page: { title_ar: string; title_en: string }, lang: DocsLang): string {
  return lang === 'ar' ? page.title_ar : page.title_en;
}

/** Body text for a page in the active language (falls back to the other). */
export function pageBody(page: DocsPage, lang: DocsLang): string {
  if (lang === 'ar') return page.has_ar ? page.body_ar : page.body_en;
  return page.has_en ? page.body_en : page.body_ar;
}

/** Strip markdown to plain-ish text for search indexing / snippets. */
function toPlainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ') // fenced code
    .replace(/`([^`]+)`/g, '$1') // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links → text
    .replace(/<[^>]+>/g, ' ') // html
    .replace(/^[#>\-*+]/gm, ' ') // leading markdown chars
    .replace(/\|/g, ' ') // tables
    .replace(/\s+/g, ' ')
    .trim();
}

interface SearchRecord {
  page: DocsPage;
  title_ar: string;
  title_en: string;
  text_ar: string;
  text_en: string;
}

/** Build a Fuse index over the role/flag-filtered page set. */
function buildFuse(pages: DocsPage[]): Fuse<SearchRecord> {
  const records: SearchRecord[] = pages.map((page) => ({
    page,
    title_ar: page.frontmatter.title_ar,
    title_en: page.frontmatter.title_en,
    text_ar: toPlainText(page.body_ar),
    text_en: toPlainText(page.body_en),
  }));

  return new Fuse(records, {
    includeScore: false,
    includeMatches: false,
    ignoreLocation: true,
    threshold: 0.35,
    minMatchCharLength: 2,
    keys: [
      { name: 'title_ar', weight: 3 },
      { name: 'title_en', weight: 3 },
      { name: 'text_ar', weight: 1 },
      { name: 'text_en', weight: 1 },
    ],
  });
}

/** Build a short snippet from the active-language body around the query. */
function buildSnippet(page: DocsPage, lang: DocsLang, query: string): string {
  const body = pageBody(page, lang);
  const plain = toPlainText(body);
  if (plain === '') return '';
  const idx = plain.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return plain.slice(0, 120).trimEnd() + (plain.length > 120 ? '…' : '');
  const radius = 60;
  const start = Math.max(0, idx - radius);
  const end = Math.min(plain.length, idx + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < plain.length ? '…' : '';
  return `${prefix}${plain.slice(start, end).trim()}${suffix}`;
}

/**
 * Search docs in the active language. Indexes **both** language blocks of
 * every page the current role may see (after role + flag + optional
 * group scoping), so an Arabic query matches Arabic content and vice
 * versa. The snippet is always drawn from the active language.
 *
 * The dataset is small (~15 pages), so the Fuse index is rebuilt per
 * search over the scoped set — cheap, and keeps scoping exact.
 */
export function searchDocs(
  query: string,
  scope: DocsSearchScope,
  lang: DocsLang,
  enabledFlags: ReadonlySet<FeatureKey>,
): DocsSearchResult[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  let pages = allPages;

  // Role scoping — only pages whose `roles[]` includes the role.
  if (scope.role) {
    pages = pages.filter((page) => page.frontmatter.roles.includes(scope.role!));
  }

  // Feature-flag scoping — hide pages for disabled modules.
  pages = filterPagesByFlags(pages, enabledFlags);

  // Optional group scoping (the "search this section only" toggle).
  if (scope.group) {
    pages = pages.filter((page) => page.group === scope.group);
  }

  const fuse = buildFuse(pages);
  const hits = fuse.search(trimmed).slice(0, 12);

  return hits.map((hit) => {
    const page = hit.item.page;
    return {
      page: toNavEntry(page),
      snippet: buildSnippet(page, lang, trimmed),
    };
  });
}
