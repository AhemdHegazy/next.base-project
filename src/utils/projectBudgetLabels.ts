/**
 * EN/AR copy for the hours-budget breach feature (over-estimate
 * highlights, dashboard section, grid warnings).
 *
 * The app has no i18n runtime yet — every page hardcodes English — so
 * `budgetLabel()` returns the English string and components render that
 * directly. The Arabic strings are kept here so a future react-i18next
 * pass can adopt this map without re-deriving the copy. See CLAUDE.md
 * (i18n) and the project memory note on the missing i18n infrastructure.
 */
export const projectBudgetLabels = {
  overBudgetTitle: {
    en: 'Projects Exceed Estimated Hours',
    ar: 'مشاريع تجاوزت الساعات المقدّرة',
  },
  overBudgetSubtitle: {
    en: 'Total logged hours have passed the estimate',
    ar: 'تجاوز إجمالي الساعات المسجّلة التقدير',
  },
  noneOverBudget: {
    en: 'No projects over budget',
    ar: 'لا توجد مشاريع تجاوزت الساعات المقدّرة',
  },
  loadError: {
    en: "Couldn't load over-budget projects",
    ar: 'تعذّر تحميل المشاريع المتجاوزة',
  },
  overBy: { en: 'Over by', ar: 'تجاوز بمقدار' },
  estimated: { en: 'Estimated', ar: 'المقدّر' },
  actual: { en: 'Actual', ar: 'الفعلي' },
  hoursShort: { en: 'h', ar: 'س' },
  minutesShort: { en: 'm', ar: 'د' },
  overEstimateBadge: { en: 'Over estimate', ar: 'تجاوز التقدير' },
  gridWarningTitle: {
    en: 'Project over estimated hours',
    ar: 'تجاوز المشروع الساعات المقدّرة',
  },
} as const;

export type ProjectBudgetLabelKey = keyof typeof projectBudgetLabels;

/** English accessor used directly in JSX today. */
export function budgetLabel(key: ProjectBudgetLabelKey): string {
  return projectBudgetLabels[key].en;
}
