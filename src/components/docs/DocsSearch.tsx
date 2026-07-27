/**
 * Docs search box — global + scoped search over all docs pages.
 *
 * Indexes **both** language blocks of every page the current role may see
 * (after role + feature-flag scoping), so an Arabic query matches Arabic
 * content and an English query matches English content. The result
 * snippet is always drawn from the active language.
 *
 * Two modes:
 *  - **Global** (default): the docs home + docs header search the whole
 *    visible docs set.
 *  - **Scoped**: when the box is rendered inside a section (a `group` prop
 *    is passed), a "search this section only" toggle narrows matches to
 *    that group.
 *
 * Input is debounced; results are keyboard-navigable (↑/↓/Enter/Esc) and
 * grouped by section (Your role / General / Features).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { docsStrings } from '@/docs/strings';
import { searchDocs } from '@/docs/lib/load';
import { pageTitle } from '@/docs/lib/load';
import type { DocsGroup, DocsRole, DocsSearchResult } from '@/docs/lib/types';
import { cn } from '@/lib/utils';

interface DocsSearchProps {
  /** When set, a "search this section only" toggle is offered. */
  group?: DocsGroup;
  /** Visual density — `header` is compact (in the docs toolbar). */
  variant?: 'header' | 'home';
  className?: string;
  /** Called after the user picks a result (e.g. to close a mobile drawer). */
  onPick?: () => void;
}

const GROUP_ORDER: DocsGroup[] = ['roles', 'general', 'features'];

function groupLabel(group: DocsGroup, t: ReturnType<typeof docsStrings>): string {
  if (group === 'roles') return t.yourRoleSection;
  if (group === 'general') return t.generalSection;
  return t.featuresSection;
}

export function DocsSearch({
  group,
  variant = 'header',
  className,
  onPick,
}: DocsSearchProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  const flagsQuery = useFeatureFlags();

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [scoped, setScoped] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const role = (user?.role ?? 'user') as DocsRole;

  const enabledFlags = useMemo(
    () =>
      new Set(
        (flagsQuery.data ?? []).filter((flag) => flag.is_enabled).map((flag) => flag.key),
      ),
    [flagsQuery.data],
  );

  // Debounce the query — 200ms is fast enough to feel instant without
  // rebuilding the Fuse index on every keystroke.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebounced(query);
      setActiveIndex(0);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query]);

  const results = useMemo<DocsSearchResult[]>(() => {
    if (debounced.trim().length < 2) return [];
    return searchDocs(
      debounced,
      { role, ...(scoped && group ? { group } : {}) },
      lang,
      enabledFlags,
    );
  }, [debounced, role, scoped, group, lang, enabledFlags]);

  // Group flat results by section, preserving GROUP_ORDER + page order.
  const grouped = useMemo(() => {
    const buckets = new Map<DocsGroup, DocsSearchResult[]>();
    for (const result of results) {
      const list = buckets.get(result.page.group) ?? [];
      list.push(result);
      buckets.set(result.page.group, list);
    }
    return GROUP_ORDER.filter((g) => buckets.has(g)).map((g) => ({
      group: g,
      items: buckets.get(g) ?? [],
    }));
  }, [results]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (result: DocsSearchResult) => {
    navigate(result.page.path);
    setQuery('');
    setDebounced('');
    setOpen(false);
    onPick?.();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      const target = results[activeIndex];
      if (target) {
        event.preventDefault();
        pick(target);
      }
    }
  };

  const showPanel = open && debounced.trim().length >= 2;

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border border-border bg-background text-foreground transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20',
          variant === 'header' ? 'h-9 px-3' : 'h-11 px-3.5',
        )}
      >
        {flagsQuery.isLoading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebounced('');
              inputRef.current?.focus();
            }}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label={t.clearSearch}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {group && (
        <label className="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground select-none">
          <input
            type="checkbox"
            checked={scoped}
            onChange={(e) => {
              setScoped(e.target.checked);
              setActiveIndex(0);
            }}
            className="h-3 w-3 accent-[hsl(var(--primary))]"
          />
          {t.searchThisSection}
        </label>
      )}

      {showPanel && (
        <div className="absolute z-50 mt-2 max-h-[60vh] w-full overflow-y-auto rounded-lg border border-border bg-popover p-1.5 shadow-lg">
          {grouped.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="text-sm font-medium text-foreground">{t.noResults}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t.noResultsHint}</p>
            </div>
          ) : (
            grouped.map((bucket) => {
              // Flat start index for this bucket so the keyboard highlight
              // lines up across groups.
              const startIndex = results.findIndex(
                (r) => r.page.path === bucket.items[0]?.page.path,
              );
              return (
                <div key={bucket.group} className="mb-1 last:mb-0">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {groupLabel(bucket.group, t)}
                  </div>
                  {bucket.items.map((result, i) => {
                    const flatIndex = startIndex + i;
                    return (
                      <button
                        key={result.page.path}
                        type="button"
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => pick(result)}
                        className={cn(
                          'flex w-full flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-start transition-colors',
                          flatIndex === activeIndex
                            ? 'bg-primary/10'
                            : 'hover:bg-muted/70',
                        )}
                      >
                        <span
                          className={cn(
                            'text-sm font-medium',
                            flatIndex === activeIndex ? 'text-primary' : 'text-foreground',
                          )}
                        >
                          {pageTitle(result.page, lang)}
                        </span>
                        {result.snippet && (
                          <span className="line-clamp-2 text-xs text-muted-foreground">
                            {result.snippet}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
