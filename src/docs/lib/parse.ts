/**
 * Markdown source parser for the docs content pipeline.
 *
 * Pure functions — no React, no Vite. `load.ts` feeds them the raw file
 * strings and consumes the typed result.
 *
 * Front-matter is parsed by a small, focused YAML reader (no `gray-matter`
 * — it needs Node `Buffer`, and `js-yaml` returns loosely-typed data that
 * would force `any`). The schema used by the docs pages is tiny and
 * stable, so a hand-written reader keeps everything typed.
 */
import type {
  DocsFrontmatter,
  DocsGroup,
  DocsRole,
} from './types';
import type { FeatureKey } from '@/types/featureFlags';

/** Valid docs groups — anything else is rejected at parse time. */
const VALID_GROUPS: ReadonlySet<DocsGroup> = new Set(['general', 'features', 'roles']);

/** Valid docs roles (front-matter `roles[]`). */
const VALID_ROLES: ReadonlySet<DocsRole> = new Set([
  'admin',
  'manager',
  'accountant',
  'user',
]);

/** Module feature-flag keys — used to validate `feature_flag:`. */
const VALID_FLAG_KEYS: ReadonlySet<FeatureKey> = new Set<FeatureKey>([
  'employees',
  'time_tracking',
  'attendance',
  'leave',
  'payroll',
  'projects',
  'reports',
  'accounting',
  'invoicing',
  'tasks',
]);

export interface ParsedMarkdown {
  frontmatter: DocsFrontmatter;
  bodyAr: string;
  bodyEn: string;
}

/** Strip wrapping double or single quotes from a scalar value. */
function unquote(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

/** Parse a YAML inline array value: `[a, b, c]` → `['a','b','c']`. */
function parseInlineArray(raw: string): string[] {
  const inner = raw.replace(/^\[/, '').replace(/\]$/, '').trim();
  if (inner === '') return [];
  return inner
    .split(',')
    .map((part) => unquote(part))
    .filter((part) => part.length > 0);
}

/**
 * Parse the YAML front-matter block into a typed `DocsFrontmatter`.
 * Throws on missing/invalid required fields so a misconfigured page fails
 * loud at build time rather than silently disappearing from the nav.
 */
function parseFrontmatter(yaml: string, filePath: string): DocsFrontmatter {
  const lines = yaml.split(/\r?\n/);
  const map = new Map<string, string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    const key = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    map.set(key, value);
  }

  const slug = map.get('slug');
  const groupRaw = map.get('group');
  const orderRaw = map.get('order');
  const icon = map.get('icon');
  const titleAr = map.get('title_ar');
  const titleEn = map.get('title_en');
  const rolesRaw = map.get('roles');
  const flagRaw = map.get('feature_flag');

  if (!slug) throw new Error(`[docs] missing "slug" in ${filePath}`);
  if (!groupRaw || !VALID_GROUPS.has(groupRaw as DocsGroup))
    throw new Error(`[docs] invalid/missing "group" in ${filePath}`);
  if (!icon) throw new Error(`[docs] missing "icon" in ${filePath}`);
  if (titleAr === undefined) throw new Error(`[docs] missing "title_ar" in ${filePath}`);
  if (titleEn === undefined) throw new Error(`[docs] missing "title_en" in ${filePath}`);
  if (!rolesRaw) throw new Error(`[docs] missing "roles" in ${filePath}`);

  const roles = parseInlineArray(rolesRaw).filter((role): role is DocsRole =>
    VALID_ROLES.has(role as DocsRole),
  );
  if (roles.length === 0)
    throw new Error(`[docs] "roles" has no valid values in ${filePath}`);

  const order = orderRaw ? Number.parseInt(orderRaw, 10) : 0;
  const parsedOrder = Number.isFinite(order) ? order : 0;

  let feature_flag: FeatureKey | undefined;
  if (flagRaw && flagRaw !== 'null') {
    if (!VALID_FLAG_KEYS.has(flagRaw as FeatureKey))
      throw new Error(`[docs] unknown feature_flag "${flagRaw}" in ${filePath}`);
    feature_flag = flagRaw as FeatureKey;
  }

  return {
    slug,
    group: groupRaw as DocsGroup,
    order: parsedOrder,
    icon,
    title_ar: unquote(titleAr),
    title_en: unquote(titleEn),
    feature_flag,
    roles,
  };
}

/** Split the front-matter fence from the markdown body. */
function splitFrontmatter(
  raw: string,
  filePath: string,
): { yaml: string; body: string } {
  // Tolerate a leading BOM / whitespace before the opening fence.
  const startMatch = /^---\s*\r?\n/.exec(raw);
  if (!startMatch) {
    throw new Error(`[docs] missing front-matter fence in ${filePath}`);
  }
  const afterStart = raw.slice(startMatch[0].length);
  const endMatch = /\r?\n---\s*\r?\n/.exec(afterStart);
  if (!endMatch) {
    throw new Error(`[docs] unterminated front-matter in ${filePath}`);
  }
  return {
    yaml: afterStart.slice(0, endMatch.index),
    body: afterStart.slice(endMatch.index + endMatch[0].length),
  };
}

/** Marker the content authoring convention uses to split languages. */
const LANG_AR_MARKER = '<!-- LANG:AR -->';
const LANG_EN_MARKER = '<!-- LANG:EN -->';

/**
 * Split the markdown body into Arabic / English halves on the language
 * markers. A page may legitimately ship one language first; the missing
 * half is returned as an empty string and flagged via `has_*` on the
 * parsed page so the renderer can fall back + show a "not yet translated"
 * note.
 */
function splitLanguages(body: string): { ar: string; en: string } {
  const arIndex = body.indexOf(LANG_AR_MARKER);
  const enIndex = body.indexOf(LANG_EN_MARKER);

  if (arIndex === -1 && enIndex === -1) {
    // No markers — treat the whole body as Arabic (primary).
    return { ar: body.trim(), en: '' };
  }

  const arStart = arIndex === -1 ? body.length : arIndex + LANG_AR_MARKER.length;
  const enStart = enIndex === -1 ? body.length : enIndex + LANG_EN_MARKER.length;

  const ar = sliceBetween(body, arStart, enIndex).trim();
  const en = sliceBetween(body, enStart, body.length).trim();

  return { ar, en };
}

/** Return the substring from `start` up to `end` (or end-of-string). */
function sliceBetween(body: string, start: number, end: number): string {
  if (start >= body.length) return '';
  const stop = end === -1 || end < start ? body.length : end;
  return body.slice(start, stop);
}

/**
 * Rewrite screenshot paths so they resolve from the app's public folder.
 * `![alt](../../screenshots/admin/x.png)` → `![alt](/docs-assets/screenshots/admin/x.png)`.
 */
function rewriteImages(md: string): string {
  return md.replace(
    /(!\[[^\]]*\]\()\.\.\/\.\.\/screenshots\//g,
    '$1/docs-assets/screenshots/',
  );
}

/** Internal docs links are rewritten in `DocsMarkdown`'s `a` renderer. */
const DOC_LINK_RE = /\]\((\.\.\/(?:general|features|roles)\/[a-z0-9-]+\.md)\)/g;

/**
 * Served base for docs screenshots (see `rewriteImages`). Only URLs under
 * this prefix carry a theme variant.
 */
const SCREENSHOTS_BASE = '/docs-assets/screenshots/';

/** Effective theme for screenshot selection. */
export type DocsScreenshotTheme = 'light' | 'dark';

/** Strip an existing `light/`|`dark/` theme segment from a screenshots tail. */
function stripThemeSegment(tail: string): string {
  return tail.replace(/^(?:light|dark)\//, '');
}

/**
 * Insert the theme segment into a served screenshot URL:
 * `/docs-assets/screenshots/<role>/x.png`
 *   → `/docs-assets/screenshots/<theme>/<role>/x.png`.
 * Any URL not under the screenshots base is returned untouched, and an
 * already-themed URL is re-pointed at the requested theme (never doubled).
 */
export function themedScreenshotSrc(src: string, theme: DocsScreenshotTheme): string {
  if (!src.startsWith(SCREENSHOTS_BASE)) return src;
  const tail = stripThemeSegment(src.slice(SCREENSHOTS_BASE.length));
  return `${SCREENSHOTS_BASE}${theme}/${tail}`;
}

/**
 * The theme-less base URL for a screenshot, used as the fallback source
 * when a themed variant is missing:
 * `/docs-assets/screenshots/<theme>/<role>/x.png`
 *   → `/docs-assets/screenshots/<role>/x.png`.
 */
export function baseScreenshotSrc(src: string): string {
  if (!src.startsWith(SCREENSHOTS_BASE)) return src;
  const tail = stripThemeSegment(src.slice(SCREENSHOTS_BASE.length));
  return `${SCREENSHOTS_BASE}${tail}`;
}

/** Test helpers export for unit sanity (not used in the UI). */
export const __testables = {
  DOC_LINK_RE,
  rewriteImages,
  splitLanguages,
  themedScreenshotSrc,
  baseScreenshotSrc,
};

/**
 * Parse a raw markdown file into front-matter + both language bodies.
 * Image paths are rewritten; internal `.md` links are left intact for the
 * renderer to turn into in-app routes (the renderer also needs the link
 * text, so it owns that rewrite).
 */
export function parseDocFile(raw: string, filePath: string): ParsedMarkdown {
  const { yaml, body } = splitFrontmatter(raw, filePath);
  const frontmatter = parseFrontmatter(yaml, filePath);
  const { ar, en } = splitLanguages(body);
  return {
    frontmatter,
    bodyAr: rewriteImages(ar),
    bodyEn: rewriteImages(en),
  };
}

/**
 * Turn an internal markdown link target (`../features/timesheets.md`)
 * into an in-app docs route (`/docs/features/timesheets`). Returns the
 * path, or `null` when the target isn't an internal docs link.
 */
export function resolveInternalDocLink(href: string): string | null {
  const match = /^\.\.\/(general|features|roles)\/([a-z0-9-]+)\.md$/.exec(href);
  if (!match) return null;
  return `/docs/${match[1]}/${match[2]}`;
}
