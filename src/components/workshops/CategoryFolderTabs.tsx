import { Folder, FolderOpen } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { ResourceCategory } from '@/types/resource';

/** Folder tabs are "all", "general" (no domain), or a category id. */
export type CategoryFilter = 'all' | 'general' | number;

/** Neutral slate for the الكل / عام folders, which have no domain colour of their own. */
export const NEUTRAL_FOLDER_COLOR = '#64748b';

/**
 * Suffix a domain colour with an alpha pair for soft backgrounds. Category colours are
 * stored as string(9), so they may already carry one — only a bare #RRGGBB gets the suffix.
 */
export function tint(hex: string, alpha: string): string {
  return hex.length === 7 ? `${hex}${alpha}` : hex;
}

/**
 * Mix a domain colour toward white.
 *
 * The seeded domain colours are deep (#1B2A4A, #6E1F2A …) — legible as label text on the
 * light theme, near-invisible on the dark one. Each folder-coloured element therefore
 * carries both its own colour and a lightened twin, and a `dark:` variant picks between them.
 */
export function lighten(hex: string, amount: number): string {
  const m = /^#([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)];
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** The four CSS variables every folder-coloured element reads. */
export function folderColorVars(color: string): React.CSSProperties {
  const light = lighten(color, 0.55);
  return {
    '--fc': color,
    '--fc-dark': light,
    '--fc-bg': tint(color, '1a'),
    '--fc-bg-dark': tint(light, '26'),
  } as React.CSSProperties;
}

/** Narrow a list to the selected folder. Anything with a `category_id` works. */
export function filterByFolder<T extends { category_id?: number | null }>(
  items: T[],
  folder: CategoryFilter,
): T[] {
  if (folder === 'all') return items;
  if (folder === 'general') return items.filter(i => !i.category_id);
  return items.filter(i => i.category_id === folder);
}

export interface FolderTab {
  key: CategoryFilter;
  label: string;
  color: string;
  count: number;
}

/**
 * Build the tab row for a set of material.
 *
 * `onlyPresent` is the difference between the two surfaces that use this: the full browse
 * page shows every domain so the folders stay in fixed positions, while the compact card on
 * a journey step would otherwise be dominated by empty folders it can never fill.
 */
export function buildFolderTabs(
  items: Array<{ category_id?: number | null }>,
  categories: ResourceCategory[],
  { onlyPresent = false }: { onlyPresent?: boolean } = {},
): FolderTab[] {
  const countIn = (f: CategoryFilter) => filterByFolder(items, f).length;
  const generalCount = countIn('general');

  const tabs: FolderTab[] = [
    { key: 'all', label: 'الكل', color: NEUTRAL_FOLDER_COLOR, count: items.length },
  ];

  if (!onlyPresent || generalCount > 0) {
    tabs.push({ key: 'general', label: 'عام', color: NEUTRAL_FOLDER_COLOR, count: generalCount });
  }

  for (const c of categories) {
    const count = countIn(c.id);
    if (onlyPresent && count === 0) continue;
    tabs.push({ key: c.id, label: c.name_ar, color: c.color || NEUTRAL_FOLDER_COLOR, count });
  }

  return tabs;
}

/** A small folder-coloured chip naming the domain an item is filed under. */
export function CategoryChip({
  category,
  className,
}: {
  category: ResourceCategory;
  className?: string;
}) {
  return (
    <span
      style={folderColorVars(category.color || NEUTRAL_FOLDER_COLOR)}
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-medium rounded-full px-2 py-0.5',
        'text-[color:var(--fc)] bg-[var(--fc-bg)] dark:text-[color:var(--fc-dark)] dark:bg-[var(--fc-bg-dark)]',
        className,
      )}
    >
      <Folder className="h-3 w-3 shrink-0" />
      {category.name_ar}
    </span>
  );
}

export function CategoryFolderTabs({
  tabs,
  value,
  onChange,
  size = 'default',
}: {
  tabs: FolderTab[];
  value: CategoryFilter;
  onChange: (folder: CategoryFilter) => void;
  size?: 'sm' | 'default';
}) {
  return (
    <Tabs
      value={String(value)}
      onValueChange={(v) => onChange(v === 'all' || v === 'general' ? v : Number(v))}
    >
      <TabsList
        className={cn(
          'w-full h-auto flex flex-wrap justify-start bg-muted/50',
          size === 'sm' ? 'gap-0.5 p-0.5' : 'gap-1 p-1',
        )}
      >
        {tabs.map(tab => {
          const active = value === tab.key;
          const FolderIcon = active ? FolderOpen : Folder;
          return (
            <TabsTrigger
              key={String(tab.key)}
              value={String(tab.key)}
              style={folderColorVars(tab.color)}
              className={cn(
                size === 'sm' ? 'text-[11px] px-2 py-1 gap-1' : 'text-xs sm:text-sm px-3 py-2 gap-1.5',
                // Same variant as the primitive's defaults so tailwind-merge drops
                // data-[state=active]:bg-background / :text-foreground.
                'text-[color:var(--fc)] dark:text-[color:var(--fc-dark)]',
                'data-[state=active]:text-[color:var(--fc)] dark:data-[state=active]:text-[color:var(--fc-dark)]',
                'data-[state=active]:bg-[var(--fc-bg)] dark:data-[state=active]:bg-[var(--fc-bg-dark)]',
                !active && 'opacity-70 hover:opacity-100',
              )}
            >
              {/* Inherits the trigger's colour via currentColor. */}
              <FolderIcon className={cn('shrink-0', size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
              <span className="truncate max-w-[9rem] sm:max-w-none">{tab.label}</span>
              <span className="text-[10px] opacity-70">({tab.count})</span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
