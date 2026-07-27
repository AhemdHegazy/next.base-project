/**
 * `/docs/:group/:slug` — a single docs page.
 *
 * Looks the page up from the parsed content, enforces role + feature-flag
 * visibility (a page hidden from the sidebar is also hidden when its URL
 * is visited directly), renders the active-language body via
 * `DocsMarkdown`, and wires the table of contents + scoped search.
 *
 * States: page-not-found (with a link back to `/docs`), and a subtle
 * "not yet translated" note when a page ships only one language block.
 */
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { docsStrings } from '@/docs/strings';
import { DocsShell } from '@/components/docs/DocsShell';
import { DocsLayout } from '@/components/docs/DocsLayout';
import { DocsMarkdown } from '@/components/docs/DocsMarkdown';
import { getPage, pageBody } from '@/docs/lib/load';
import type { DocsGroup, DocsRole } from '@/docs/lib/types';

function isDocsGroup(value: string | undefined): value is DocsGroup {
  return value === 'general' || value === 'features' || value === 'roles';
}

function DocsPageNotFound() {
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <FileQuestion className="mb-3 h-10 w-10 text-muted-foreground" />
      <h1 className="font-display text-xl font-semibold text-foreground">
        {t.pageNotFound}
      </h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t.pageNotFoundHint}</p>
      <Link
        to="/docs"
        className="mt-5 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        {t.backToDocs}
      </Link>
    </div>
  );
}

export default function DocsPageView() {
  const params = useParams<{ group: string; slug: string }>();
  const { user } = useAuth();
  const { lang, dir } = useDocsLang();
  const flagsQuery = useFeatureFlags();

  const role = (user?.role ?? 'user') as DocsRole;
  const group = isDocsGroup(params.group) ? params.group : undefined;
  const slug = params.slug;

  const page = useMemo(
    () => (group && slug ? getPage(group, slug) : undefined),
    [group, slug],
  );

  const enabledFlags = useMemo(
    () =>
      new Set(
        (flagsQuery.data ?? []).filter((flag) => flag.is_enabled).map((flag) => flag.key),
      ),
    [flagsQuery.data],
  );

  // Visibility: role must be allowed AND (if flagged) the flag must be on.
  // A page hidden from the nav is also hidden when its URL is opened
  // directly — no backdoor into disabled modules. Admins are the
  // exception: they have full access, so they can deep-link to any role's
  // guide (e.g. /docs/roles/engineer) even though it isn't in their nav.
  const visible =
    !!page &&
    (role === 'admin' || page.frontmatter.roles.includes(role)) &&
    (!page.frontmatter.feature_flag || enabledFlags.has(page.frontmatter.feature_flag));

  if (!page || !visible || !group) {
    return (
      <DocsShell>
        <DocsLayout hideSidebar>
          <DocsPageNotFound />
        </DocsLayout>
      </DocsShell>
    );
  }

  const body = pageBody(page, lang);
  const usingFallback = lang === 'ar' ? !page.has_ar : !page.has_en;
  const t = docsStrings(lang);

  return (
    <DocsShell>
      <DocsLayout searchGroup={group} tocBody={body}>
        {usingFallback && (
          <p
            role="note"
            className="mb-4 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
          >
            {t.notTranslated}
          </p>
        )}
        <DocsMarkdown content={body} />
        <div dir={dir} className="mt-8 border-t border-border pt-4">
          <Link
            to="/docs"
            className="text-sm font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            {t.backToDocs}
          </Link>
        </div>
      </DocsLayout>
    </DocsShell>
  );
}
