/**
 * `/docs` — docs home.
 *
 * Surfaces the current user's role guide first (prominent), then the
 * general pages and the feature pages they may see (role + feature-flag
 * filtered) as a card index. The global search lives in the toolbar
 * (`DocsLayout`), so this page hides the secondary sidebar — the cards
 * ARE the index.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { docsStrings } from '@/docs/strings';
import { DocsShell } from '@/components/docs/DocsShell';
import { DocsLayout } from '@/components/docs/DocsLayout';
import { filterNavByFlags, getNavForRole, pageTitle } from '@/docs/lib/load';
import { resolveDocIcon } from '@/docs/lib/iconMap';
import type { DocsNavEntry, DocsRole } from '@/docs/lib/types';
import { cn } from '@/lib/utils';

interface CardProps {
  entry: DocsNavEntry;
  prominent?: boolean;
}

function DocsCard({ entry, prominent }: CardProps) {
  const { lang, dir } = useDocsLang();
  const Icon = resolveDocIcon(entry.icon);
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <Link
      to={entry.path}
      className={cn(
        'group flex items-start gap-3 rounded-xl border p-4 transition-colors',
        prominent
          ? 'border-primary/30 bg-primary/5 hover:border-primary/50 hover:bg-primary/10'
          : 'border-border bg-card hover:border-primary/40 hover:bg-card-hover',
      )}
    >
      <span
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
          prominent ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block font-semibold',
            prominent ? 'text-primary' : 'text-foreground',
          )}
        >
          {pageTitle(entry, lang)}
        </span>
      </span>
      <Arrow
        className={cn(
          'mt-1 h-4 w-4 shrink-0 transition-transform',
          prominent ? 'text-primary' : 'text-muted-foreground',
          'group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5',
        )}
      />
    </Link>
  );
}

interface SectionProps {
  title: string;
  entries: DocsNavEntry[];
}

function CardSection({ title, entries }: SectionProps) {
  if (entries.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 font-display text-lg font-semibold text-foreground">{title}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry) => (
          <DocsCard key={entry.path} entry={entry} />
        ))}
      </div>
    </section>
  );
}

export default function DocsHome() {
  const { user } = useAuth();
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  const flagsQuery = useFeatureFlags();

  const role = (user?.role ?? 'user') as DocsRole;

  const nav = useMemo(() => getNavForRole(role), [role]);

  const enabledFlags = useMemo(
    () =>
      new Set(
        (flagsQuery.data ?? []).filter((flag) => flag.is_enabled).map((flag) => flag.key),
      ),
    [flagsQuery.data],
  );

  const features = useMemo(
    () => filterNavByFlags(nav.features, enabledFlags),
    [nav.features, enabledFlags],
  );

  return (
    <DocsShell>
      <DocsLayout hideSidebar>
        <div className="space-y-8">
          {/* Role guide — pinned to the top */}
          {nav.roleGuide && (
            <section>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {t.roleGuide}
              </p>
              <div className="grid grid-cols-1 gap-3">
                <DocsCard entry={nav.roleGuide} prominent />
              </div>
            </section>
          )}

          <CardSection title={t.generalSection} entries={nav.general} />

          <CardSection title={t.featuresSection} entries={features} />
        </div>
      </DocsLayout>
    </DocsShell>
  );
}
