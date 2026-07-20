/**
 * Shared types + helpers for the journey reports/analytics feature. One payload
 * shape is returned by `/{teacher,manager,admin}/reports/analytics`; the chart kit
 * in `charts.tsx` renders it and the three reports pages compose those charts.
 */

export interface ReportSummary {
  total_students: number;
  passports: number;
  badges: number;
  completed: number;
  no_passport: number;
  passport_pct: number;
  badge_pct: number;
  badge_of_passport_pct: number;
}

export interface CategoryStat {
  category_id: number;
  name_ar: string;
  color: string | null;
  passports_count: number;
  badges_count: number;
}

export interface ByCategory {
  totals: { passports_total: number; badges_total: number };
  categories: CategoryStat[];
}

export interface Bucket { bucket: string; count: number }
export interface LabelledCount { label: string; count: number }

export interface Distributions {
  progress: Bucket[];
  points: Bucket[];
  completed: LabelledCount[];
}

export interface ComparisonRow {
  id: number;
  name: string;
  students: number;
  passports: number;
  badges: number;
  completed: number;
  avg_percentage: number;
}

export interface CrossTabUnit {
  unit_id: number;
  unit_name: string;
  categories: { category_id: number; name_ar: string; passports: number; badges: number }[];
}

export interface FilterOption {
  id: number;
  name?: string;
  name_ar?: string;
  color?: string | null;
}

export interface StudentStat {
  id: number;
  name: string;
  completed_activities: number;
  points: number;
}

export interface ReportAnalytics {
  summary: ReportSummary;
  by_category: ByCategory;
  distributions: Distributions;
  students?: StudentStat[];
  /** Teacher: absent · Manager: ComparisonRow[] (teachers) · Admin: grouped by unit kind. */
  comparison?: ComparisonRow[] | { areas: ComparisonRow[]; managers: ComparisonRow[]; teachers: ComparisonRow[] };
  category_cross_tab?: CrossTabUnit[];
  filters?: {
    teachers?: FilterOption[];
    categories?: FilterOption[];
    areas?: FilterOption[];
    managers?: FilterOption[];
  };
}

/** shadcn/recharts-friendly palette. Category colors come from the payload; these
 *  are the fixed accents for the fixed series (passport/badge/neutral). */
export const REPORT_COLORS = {
  passport: '#0d9488', // teal
  badge:    '#f59e0b', // amber
  neutral:  '#cbd5e1', // slate-300 — the "no passport" / remainder slice
  completed:'#10b981',
  inProgress:'#f59e0b',
  notStarted:'#cbd5e1',
  students: '#6366f1',
  bands:    ['#c7d2fe', '#a5b4fc', '#818cf8', '#6366f1', '#4f46e5'], // 5 distribution bands
} as const;

export const FALLBACK_CATEGORY_COLOR = '#64748b';

/** Display name for a filter option (Arabic-first). */
export const optionName = (o: FilterOption): string => o.name_ar ?? o.name ?? '—';

/**
 * The service `wrap()` returns `{ data }`, and `laravelGet` already unwraps the
 * Laravel `{success,data}` envelope once — but some endpoints double-wrap. Peel one
 * extra `{data}` layer if present.
 */
export function unwrap<T>(res: { data: unknown }): T {
  const d = res.data as { data?: T } | T;
  if (d && typeof d === 'object' && 'data' in (d as Record<string, unknown>)) {
    return (d as { data: T }).data;
  }
  return d as T;
}
