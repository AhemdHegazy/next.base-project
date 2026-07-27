/**
 * Docs secondary navigation rail.
 *
 * Generated entirely from front-matter via `getNavForRole`, then
 * feature-flag filtered with the cached flag map. Sections:
 *   - "Your role" — the current role's landing page (pinned).
 *   - "General" — always-shown system pages for the role.
 *   - "Features" — module pages the role may see, hidden when their
 *     module flag is OFF.
 *
 * Titles + the section labels follow the active docs language; icons come
 * from the front-matter `icon` field via `resolveDocIcon`. The active
 * page is highlighted from the current route.
 */
import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { docsStrings } from '@/docs/strings';
import { filterNavByFlags, getNavForRole, pageTitle } from '@/docs/lib/load';
import { resolveDocIcon } from '@/docs/lib/iconMap';
import type { DocsNavEntry, DocsRole } from '@/docs/lib/types';
import { cn } from '@/lib/utils';

interface DocsSidebarProps {
  onNavigate?: () => void;
  className?: string;
}

interface SectionProps {
  label: string;
  entries: DocsNavEntry[];
  pathname: string;
  onPick: () => void;
}

function NavList({ label, entries, pathname, onPick }: SectionProps) {
  const { lang } = useDocsLang();
  const navigate = useNavigate();
  if (entries.length === 0) return null;

  return (
    <div>
      <p className="px-2 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70 first:pt-1">
        {label}
      </p>
      <ul className="space-y-0.5">
        {entries.map((entry) => {
          const Icon = resolveDocIcon(entry.icon);
          const active = pathname === entry.path;
          return (
            <li key={entry.path}>
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  navigate(entry.path);
                  onPick();
                }}
                className={cn(
                  'group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute start-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-e-full bg-primary"
                  />
                )}
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    active
                      ? 'text-primary'
                      : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                <span className="truncate">{pageTitle(entry, lang)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function DocsSidebar({ onNavigate, className }: DocsSidebarProps) {
  const { user } = useAuth();
  const { lang } = useDocsLang();
  const t = docsStrings(lang);
  const location = useLocation();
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

  const pathname = location.pathname;

  return (
    <nav aria-label={t.docsTitle} className={cn('flex flex-col py-2', className)}>
      {nav.roleGuide && (
        <NavList
          label={t.yourRoleSection}
          entries={[nav.roleGuide]}
          pathname={pathname}
          onPick={() => onNavigate?.()}
        />
      )}
      <NavList
        label={t.generalSection}
        entries={nav.general}
        pathname={pathname}
        onPick={() => onNavigate?.()}
      />
      <NavList
        label={t.featuresSection}
        entries={features}
        pathname={pathname}
        onPick={() => onNavigate?.()}
      />
    </nav>
  );
}
