/**
 * Shared breadcrumb mechanism.
 *
 * Every shell (admin, accountant, user, manager) renders the header
 * breadcrumb from the SAME source of truth so the behaviour can never
 * drift between layouts. The trail is derived from the current URL:
 *
 *   - Static segments (`admin`, `payroll`, `project-management`, …) map
 *     to readable labels via `STATIC_LABELS` + a title-case fallback.
 *   - Dynamic segments (UUID / numeric ids) are NEVER printed raw. A
 *     detail page contributes the entity's human label for the id it
 *     owns via `useSetBreadcrumb(...)`; while the entity loads it shows a
 *     neutral placeholder. Any id-like segment that no page labelled is
 *     hidden entirely (the safety net).
 *
 * i18n note: this codebase has no i18n runtime wired up (no react-i18next
 * / ar.json / en.json) — every user-facing string in the app is
 * hard-coded English today. Labels here follow that established
 * convention; routing them through `t(...)` is deferred until the i18n
 * layer actually ships, at which point `STATIC_LABELS` becomes the key
 * table.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';

/**
 * A label override contributed by a detail page for one dynamic path
 * segment. `match` is the *raw* segment value as it appears in the URL
 * (typically a UUID or numeric id); `label` is the human title shown in
 * its place. A nullish/blank `label` means "this page owns the segment
 * but the entity is still loading" — the breadcrumb then renders a
 * neutral placeholder instead of the raw id.
 */
export interface BreadcrumbSegment {
  match: string | undefined;
  label: string | null | undefined;
}

/** `null` = owned-but-loading; `string` = resolved label. */
type OverrideValue = string | null;
type OverrideMap = Record<string, OverrideValue>;

interface BreadcrumbContextValue {
  overrides: OverrideMap;
  setOverrides: (next: OverrideMap) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue | null>(null);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [overrides, setOverridesState] = useState<OverrideMap>({});
  const setOverrides = useCallback((next: OverrideMap) => {
    setOverridesState(next);
  }, []);
  const value = useMemo<BreadcrumbContextValue>(
    () => ({ overrides, setOverrides }),
    [overrides, setOverrides],
  );
  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>;
}

function useBreadcrumbContext(): BreadcrumbContextValue {
  const ctx = useContext(BreadcrumbContext);
  if (!ctx) {
    throw new Error('useBreadcrumbContext must be used within a <BreadcrumbProvider>');
  }
  return ctx;
}

/**
 * Detail-page hook. Pass the dynamic segments this page owns together
 * with their human labels; the breadcrumb in the surrounding layout
 * picks them up automatically. Re-runs whenever a label resolves (e.g.
 * placeholder → real name once the query settles) and clears its
 * overrides on unmount so the next page starts clean.
 *
 *   useSetBreadcrumb([
 *     { match: periodId, label: periodLabel },
 *     { match: slipId, label: employeeName },
 *   ]);
 */
export function useSetBreadcrumb(segments: BreadcrumbSegment[]): void {
  const { setOverrides } = useBreadcrumbContext();

  // Build the raw-segment → label map. Blank labels collapse to `null`
  // (owned-but-loading) so the layout shows a placeholder, never the id.
  const map: OverrideMap = {};
  for (const seg of segments) {
    if (seg.match) {
      const label = seg.label?.trim();
      map[seg.match] = label ? label : null;
    }
  }

  // Serialise so the effect only re-fires when the resolved labels
  // actually change, not on every render (the array is fresh each time).
  const serialized = JSON.stringify(map);

  useEffect(() => {
    setOverrides(JSON.parse(serialized) as OverrideMap);
    return () => setOverrides({});
  }, [serialized, setOverrides]);
}

/** Readable labels for the known static path segments. */
const STATIC_LABELS: Record<string, string> = {
  admin: 'Admin',
  accountant: 'Accountant',
  manager: 'Manager',
  users: 'Users',
  'admin-users': 'Admins',
  new: 'New',
  edit: 'Edit',
  me: 'My Profile',
  profile: 'Profile',
  employees: 'Employees',
  'employee-types': 'Employment Types',
  departments: 'Departments',
  positions: 'Positions',
  projects: 'Projects',
  clients: 'Clients',
  services: 'Services',
  'project-kinds': 'Project Sectors',
  'project-statuses': 'Project Statuses',
  'project-management': 'Project Management',
  countries: 'Countries',
  settings: 'Settings',
  catalog: 'Catalog',
  modules: 'Modules',
  'work-rules': 'Work Rules',
  currencies: 'Currencies',
  'bank-accounts': 'Bank Accounts',
  'invoice-branding': 'Invoice Branding',
  'non-billable-categories': 'Non-billable Categories',
  timesheets: 'Timesheets',
  summary: 'Monthly Summary',
  reports: 'Reporting',
  'time-tracking': 'Time Tracking',
  invoicing: 'Invoicing',
  tasks: 'Tasks',
  'task-statuses': 'Task Statuses',
  payroll: 'Payroll',
  slips: 'Slips',
  breakdown: 'Breakdown',
  'deletion-requests': 'Deletion Requests',
};

const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Opaque, non-human segments we must never print as a crumb label. */
function isIdLike(segment: string): boolean {
  return UUID_RE.test(segment) || /^\d+$/.test(segment);
}

function titleCase(segment: string): string {
  return segment
    .split('-')
    .map(word => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ');
}

function staticLabel(segment: string): string {
  return STATIC_LABELS[segment] ?? titleCase(segment);
}

export interface Crumb {
  /** Stable React key + click target. */
  key: string;
  path: string;
  label: string;
  isLast: boolean;
  /** Owned by a page whose entity is still loading — render a placeholder. */
  loading: boolean;
}

/**
 * Compute the breadcrumb trail for the current location. Shared by every
 * layout so they render an identical, UUID-free trail.
 */
export function useBreadcrumbs(): Crumb[] {
  const location = useLocation();
  const { overrides } = useBreadcrumbContext();

  return useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const crumbs: Crumb[] = [];

    segments.forEach((segment, index) => {
      const path = '/' + segments.slice(0, index + 1).join('/');

      if (Object.prototype.hasOwnProperty.call(overrides, segment)) {
        const value = overrides[segment];
        crumbs.push({
          key: path,
          path,
          label: value ?? '',
          isLast: false,
          loading: value === null,
        });
        return;
      }

      // No page-supplied label: hide opaque id-like segments so a raw
      // UUID / numeric id can never reach the UI. Their href is still
      // carried forward by the surviving child crumbs, so navigation to
      // the correct parent paths is preserved.
      if (isIdLike(segment)) return;

      crumbs.push({
        key: path,
        path,
        label: staticLabel(segment),
        isLast: false,
        loading: false,
      });
    });

    // `isLast` is resolved against the surviving crumbs (the raw final
    // segment may have been a dropped id), so the true tail renders as
    // non-clickable text.
    if (crumbs.length > 0) {
      crumbs[crumbs.length - 1].isLast = true;
    }

    return crumbs;
  }, [location.pathname, overrides]);
}
