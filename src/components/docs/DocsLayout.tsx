/**
 * Docs layout — the docs-internal chrome rendered inside `DocsShell`.
 *
 * Structure:
 *   ┌ toolbar ─────────────────────────────────────────────┐
 *   │ [☰ docs nav]  Docs title   [search]      [AR / EN]   │
 *   ├──────────┬─────────────────────────────┬─────────────┤
 *   │ docs     │  content (markdown)         │  On this    │
 *   │ sidebar  │                             │  page (ToC) │
 *   └──────────┴─────────────────────────────┴─────────────┘
 *
 * Responsive (mobile-first, tested at 375px):
 *   - the docs sidebar collapses into a drawer (toggled from the toolbar),
 *   - the ToC is hidden below `xl`,
 *   - the toolbar wraps so the search never overflows.
 *
 * Everything is styled with semantic tokens; `dir` mirrors the active
 * docs language so Arabic renders RTL and English LTR.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Menu, X } from 'lucide-react';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { docsStrings } from '@/docs/strings';
import { DocsSidebar } from '@/components/docs/DocsSidebar';
import { DocsSearch } from '@/components/docs/DocsSearch';
import { DocsLangToggle } from '@/components/docs/DocsLangToggle';
import { DocsTableOfContents } from '@/components/docs/DocsTableOfContents';
import { cn } from '@/lib/utils';
import type { DocsGroup } from '@/docs/lib/types';

interface DocsLayoutProps {
  children: ReactNode;
  /** When set, the search offers a "this section only" toggle for it. */
  searchGroup?: DocsGroup;
  /** Markdown body for the right-rail table of contents (page view only). */
  tocBody?: string;
  /** Hide the docs secondary sidebar (the home page renders its own cards). */
  hideSidebar?: boolean;
}

function DocsToolbar({
  onOpenSidebar,
  showSidebarToggle,
  searchGroup,
}: {
  onOpenSidebar: () => void;
  showSidebarToggle: boolean;
  searchGroup?: DocsGroup;
}) {
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
      {showSidebarToggle && (
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label={t.openMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
      )}
      <Link
        to="/docs"
        className="inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary"
      >
        <BookOpen className="h-4 w-4 text-primary" />
        {t.docsTitle}
      </Link>
      <div className="flex min-w-[12rem] flex-1 items-center justify-end gap-2">
        <DocsSearch variant="header" group={searchGroup} className="w-full max-w-sm" />
        <DocsLangToggle />
      </div>
    </div>
  );
}

function DocsLayoutInner({
  children,
  searchGroup,
  tocBody,
  hideSidebar,
}: DocsLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { lang, dir } = useDocsLang();
  const t = docsStrings(lang);

  const showSidebar = !hideSidebar;
  const gridCols = tocBody
    ? 'xl:grid-cols-[15rem_minmax(0,1fr)_14rem]'
    : 'lg:grid-cols-[15rem_minmax(0,1fr)]';

  return (
    <div dir={dir} className="space-y-4">
      <DocsToolbar
        onOpenSidebar={() => setSidebarOpen(true)}
        showSidebarToggle={showSidebar}
        searchGroup={searchGroup}
      />

      <div className={cn('grid grid-cols-1 gap-6', showSidebar ? gridCols : '')}>
        {/* Desktop docs sidebar */}
        {showSidebar && (
          <aside className="hidden lg:block">
            <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pe-1 scrollbar-thin">
              <DocsSidebar />
            </div>
          </aside>
        )}

        {/* Content */}
        <article className="min-w-0">{children}</article>

        {/* Table of contents (xl+) */}
        {tocBody && (
          <aside className="hidden xl:block">
            <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">
              <DocsTableOfContents body={tocBody} />
            </div>
          </aside>
        )}
      </div>

      {/* Mobile docs sidebar drawer */}
      {showSidebar && sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t.closeMenu}
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 start-0 w-72 max-w-[85vw] border-e border-border bg-card p-3 shadow-xl">
            <button
              type="button"
              aria-label={t.closeMenu}
              onClick={() => setSidebarOpen(false)}
              className="absolute end-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
            <DocsSidebar onNavigate={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

export function DocsLayout({ children, searchGroup, tocBody, hideSidebar }: DocsLayoutProps) {
  // Assumes a `DocsLangProvider` ancestor (mounted by `DocsRouteGuard`)
  // so the page body and this layout share one language source of truth.
  return (
    <DocsLayoutInner searchGroup={searchGroup} tocBody={tocBody} hideSidebar={hideSidebar}>
      {children}
    </DocsLayoutInner>
  );
}
