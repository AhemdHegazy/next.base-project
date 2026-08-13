import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, Loader2, SearchX } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { DocBlocksRenderer } from '@/components/docs/DocBlocksRenderer';
import { DocSearchBar } from '@/components/docs/DocSearchBar';
import { docsApi, type DocDetail, type DocSummary, type DocsIndex } from '@/services/docsApiService';
import { cn } from '@/lib/utils';

interface Props {
  /** Signed-in readers hit the role-aware endpoints and get server-side history. */
  signedIn: boolean;
  className?: string;
}

/** Section icons are stored as lucide names; fall back rather than crash on a typo. */
function SectionIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && (LucideIcons as Record<string, unknown>)[name]) as
    | React.ComponentType<{ className?: string }>
    | undefined;
  const Resolved = Icon ?? FileText;
  return <Resolved className={className} />;
}

export function DocsBrowser({ signedIn, className }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSlug = searchParams.get('doc');

  const [index, setIndex] = useState<DocsIndex | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DocSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [history, setHistory] = useState<string[]>([]);

  const openDoc = useCallback(
    (slug: string) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('doc', slug);
        return next;
      });
    },
    [setSearchParams],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await docsApi.index(signedIn);
        if (cancelled) return;
        setIndex(data);
      } catch (err) {
        console.error(err);
        if (!cancelled) setIndex({ sections: [], tags: [] });
      } finally {
        if (!cancelled) setLoadingIndex(false);
      }
    })();
    docsApi.history(signedIn).then((h) => {
      if (!cancelled) setHistory(h);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  // Land on something readable rather than an empty pane.
  useEffect(() => {
    if (activeSlug || !index) return;
    const first = index.sections.flatMap((section) => section.docs)[0];
    if (first?.slug) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('doc', first.slug as string);
          return next;
        },
        { replace: true },
      );
    }
  }, [activeSlug, index, setSearchParams]);

  useEffect(() => {
    if (!activeSlug) {
      setDoc(null);
      return;
    }
    let cancelled = false;
    setLoadingDoc(true);
    (async () => {
      try {
        const data = await docsApi.show(signedIn, activeSlug);
        if (!cancelled) setDoc(data);
      } catch (err) {
        console.error(err);
        if (!cancelled) setDoc(null);
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeSlug, signedIn]);

  // Debounced search. An empty query with no tag filter drops back to browsing.
  useEffect(() => {
    const term = query.trim();
    if (!term && selectedTags.length === 0) {
      setResults(null);
      setSearching(false);
      return;
    }

    setSearching(true);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await docsApi.search(signedIn, term, selectedTags);
        if (cancelled) return;
        setResults(data);
        if (term) {
          docsApi.rememberLocally(signedIn, term);
          docsApi.history(signedIn).then((h) => {
            if (!cancelled) setHistory(h);
          });
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, selectedTags, signedIn]);

  const clearHistory = async () => {
    await docsApi.clearHistory(signedIn);
    setHistory([]);
  };

  const toggleTag = (id: number) =>
    setSelectedTags((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));

  const totalDocs = useMemo(
    () => index?.sections.reduce((sum, section) => sum + section.docs.length, 0) ?? 0,
    [index],
  );

  return (
    <div dir="rtl" className={cn('grid gap-6 lg:grid-cols-[290px_1fr] lg:items-start', className)}>
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className="space-y-4 rounded-2xl border border-border bg-card p-4 lg:sticky lg:top-4">
        <DocSearchBar
          value={query}
          onChange={setQuery}
          history={history}
          onPickHistory={setQuery}
          onClearHistory={clearHistory}
          searching={searching}
        />

        {index && index.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {index.tags.map((tag) => {
              const active = selectedTags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs transition-colors',
                    active
                      ? 'border-transparent bg-[#38a093] text-white'
                      : 'border-border text-muted-foreground hover:border-[#38a093]/50 hover:text-foreground',
                  )}
                  style={active && tag.color ? { backgroundColor: tag.color } : undefined}
                >
                  {tag.name_ar}
                </button>
              );
            })}
          </div>
        ) : null}

        {loadingIndex ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-[#38a093]" />
          </div>
        ) : results !== null ? (
          <ResultList results={results} activeSlug={activeSlug} onOpen={openDoc} />
        ) : totalDocs === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">لا توجد مستندات متاحة بعد.</p>
        ) : (
          <nav className="space-y-4">
            {index?.sections.map((section) => (
              <div key={section.id ?? 'loose'} className="space-y-1">
                <div className="flex items-center gap-2 px-1 pb-1 text-xs font-semibold text-muted-foreground">
                  <SectionIcon name={section.icon} className="h-3.5 w-3.5" />
                  <span>{section.title_ar}</span>
                </div>
                {section.docs.map((item) => (
                  <DocLink key={item.id} doc={item} active={item.slug === activeSlug} onOpen={openDoc} />
                ))}
              </div>
            ))}
          </nav>
        )}
      </aside>

      {/* ── Content ─────────────────────────────────────────────────────── */}
      <article className="min-h-[420px] rounded-2xl border border-border bg-card p-5 sm:p-8">
        {loadingDoc ? (
          <div className="flex justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-[#38a093]" />
          </div>
        ) : doc ? (
          <>
            <header className="mb-6 border-b border-border pb-5">
              <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{doc.title_ar}</h1>
              {doc.summary_ar ? (
                <p className="mt-2 leading-relaxed text-muted-foreground">{doc.summary_ar}</p>
              ) : null}
              {doc.tags?.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {doc.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {tag.name_ar}
                    </span>
                  ))}
                </div>
              ) : null}
            </header>
            <DocBlocksRenderer blocks={doc.blocks} />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <SearchX className="h-10 w-10 text-muted-foreground/60" />
            <p className="text-sm text-muted-foreground">اختر مستندًا من القائمة لعرضه.</p>
          </div>
        )}
      </article>
    </div>
  );
}

function DocLink({
  doc,
  active,
  onOpen,
}: {
  doc: DocSummary;
  active: boolean;
  onOpen: (slug: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => doc.slug && onOpen(doc.slug)}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'w-full rounded-lg px-3 py-2 text-right text-sm transition-colors',
        active ? 'bg-[#38a093]/12 font-semibold text-[#2b7d72]' : 'text-foreground/80 hover:bg-accent',
      )}
    >
      {doc.title_ar}
    </button>
  );
}

function ResultList({
  results,
  activeSlug,
  onOpen,
}: {
  results: DocSummary[];
  activeSlug: string | null;
  onOpen: (slug: string) => void;
}) {
  if (results.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">لا توجد نتائج مطابقة.</p>;
  }

  return (
    <div className="space-y-1">
      <p className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{results.length} نتيجة</p>
      {results.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => item.slug && onOpen(item.slug)}
          className={cn(
            'w-full rounded-lg px-3 py-2 text-right transition-colors',
            item.slug === activeSlug ? 'bg-[#38a093]/12' : 'hover:bg-accent',
          )}
        >
          <span className="block text-sm font-medium text-foreground">{item.title_ar}</span>
          {item.summary_ar ? (
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.summary_ar}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
