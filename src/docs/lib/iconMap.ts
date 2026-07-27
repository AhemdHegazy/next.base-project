/**
 * Front-matter `icon:` name → lucide-react component map.
 *
 * The `icon` field in a docs page's front-matter is a kebab-case string
 * (e.g. `clock`, `hard-hat`). This module turns it into the actual
 * `LucideIcon` the sidebar + search results render. Unknown icons fall
 * back to `BookOpen` so a typo never breaks the nav — the page still
 * shows, just with a generic glyph.
 */
import {
  BarChart3,
  BookOpen,
  Calculator,
  CalendarCheck,
  Clock,
  FolderKanban,
  HardHat,
  ListChecks,
  LogIn,
  Settings,
  Shield,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  clock: Clock,
  'folder-kanban': FolderKanban,
  'list-checks': ListChecks,
  wallet: Wallet,
  'bar-chart-3': BarChart3,
  users: Users,
  'calendar-check': CalendarCheck,
  settings: Settings,
  'book-open': BookOpen,
  'log-in': LogIn,
  'shield-check': ShieldCheck,
  'hard-hat': HardHat,
  calculator: Calculator,
  'user-cog': UserCog,
  shield: Shield,
};

/** Resolve a front-matter icon name to a lucide component. */
export function resolveDocIcon(name: string): LucideIcon {
  return ICONS[name] ?? BookOpen;
}
