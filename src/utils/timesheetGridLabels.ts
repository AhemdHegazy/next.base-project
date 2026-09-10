/**
 * EN/AR copy for timesheet grid labels that are not holiday names
 * coming from the API.
 *
 * The app has no i18n runtime yet — every page hardcodes English — so
 * `timesheetGridLabel()` returns the English string and components
 * render that directly. The Arabic strings are kept here so a future
 * react-i18next pass can adopt this map without re-deriving the copy.
 */
export const timesheetGridLabels = {
  leaveFallback: { en: 'Leave', ar: 'إجازة' },
} as const;

export type TimesheetGridLabelKey = keyof typeof timesheetGridLabels;

/** English accessor used directly in JSX today. */
export function timesheetGridLabel(key: TimesheetGridLabelKey): string {
  return timesheetGridLabels[key].en;
}
