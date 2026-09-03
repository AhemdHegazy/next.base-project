/**
 * Docs content model.
 *
 * One `DocsPage` is parsed from each Markdown file under
 * `src/docs/content/**`. The front-matter drives navigation, per-role
 * scoping and feature-flag gating; the two language bodies drive
 * rendering and search. No `any` — every field is typed.
 */
import type { FeatureKey } from '@/types/featureFlags';

/** Top-level docs group (mirrors the `content/` sub-folders). */
export type DocsGroup = 'general' | 'features' | 'roles';

/** Active docs language. Arabic is the default (RTL). */
export type DocsLang = 'ar' | 'en';

/**
 * The four Rigid ERP roles as used in docs front-matter. `user` is the
 * engineer — kept aligned with `AuthContext`'s `User.role` union.
 */
export type DocsRole = 'admin' | 'manager' | 'accountant' | 'user';

/** Parsed YAML front-matter for a docs page. */
export interface DocsFrontmatter {
  slug: string;
  group: DocsGroup;
  order: number;
  /** lucide-react icon name (kebab-case), resolved via `iconMap`. */
  icon: string;
  title_ar: string;
  title_en: string;
  /** When set, the page is hidden while this module flag is OFF. */
  feature_flag?: FeatureKey;
  /** Which role menus list this page. */
  roles: DocsRole[];
}

/** A fully-parsed docs page ready for rendering / search. */
export interface DocsPage {
  slug: string;
  group: DocsGroup;
  /** In-app route, e.g. `/docs/features/timesheets`. */
  path: string;
  frontmatter: DocsFrontmatter;
  /** Markdown body for the active language (image/link paths rewritten). */
  body_ar: string;
  body_en: string;
  has_ar: boolean;
  has_en: boolean;
}

/** A flat nav entry surfaced to the sidebar / search results. */
export interface DocsNavEntry {
  slug: string;
  group: DocsGroup;
  path: string;
  order: number;
  icon: string;
  title_ar: string;
  title_en: string;
  feature_flag?: FeatureKey;
}

/** Role-scoped nav, grouped the way the docs sidebar renders it. */
export interface DocsNav {
  /** The current role's landing page (pinned to the top of the sidebar). */
  roleGuide?: DocsNavEntry;
  general: DocsNavEntry[];
  features: DocsNavEntry[];
}

/** Scope options for `searchDocs`. */
export interface DocsSearchScope {
  role?: DocsRole;
  /** When set, restrict matches to a single group. */
  group?: DocsGroup;
}

/** A single search result. */
export interface DocsSearchResult {
  page: DocsNavEntry;
  /** Snippet from the active-language body around the first match. */
  snippet: string;
}
