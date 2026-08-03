/**
 * Arabic display formatting with Latin (0–9) digits and the Gregorian calendar.
 *
 * A bare `'ar-SA'` locale is wrong twice over here: `Intl` renders Arabic-Indic
 * digits (٠–٩) *and* defaults `ar-SA` to the Umm al-Qura (Hijri) calendar, so
 * screens were showing e.g. «١٥ محرم ١٤٤٨ هـ» where a Gregorian date was meant.
 * The `-u-nu-latn` / `-ca-gregory` extensions pin the numbering system and the
 * calendar without giving up Arabic month names.
 *
 * Every user-facing date/number goes through here so the choice stays in one
 * place — do not reintroduce `'ar-SA'` / `'ar-EG'` at call sites.
 */
export const AR_LOCALE = 'ar-u-nu-latn-ca-gregory';

type DateInput = string | number | Date | null | undefined;

/** Parses to a Date, or null when the input is absent/unparseable. */
function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «30 يوليو 2026» — the default for issued-at / completed-at style dates. */
export function formatDate(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(AR_LOCALE, {
    year: 'numeric', month: 'long', day: 'numeric',
  }).format(d);
}

/** «30 يول 2026» — compact form for dense tables and chart axes. */
export function formatDateShort(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(AR_LOCALE, {
    year: 'numeric', month: 'short', day: 'numeric',
  }).format(d);
}

/** «30 يول» — axis ticks where the year is implied by the series. */
export function formatDayMonth(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(AR_LOCALE, { day: 'numeric', month: 'short' }).format(d);
}

/** «30 يوليو 2026، 2:15 م» — dates where the time of day matters. */
export function formatDateTime(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(AR_LOCALE, {
    dateStyle: 'long', timeStyle: 'short',
  }).format(d);
}

/** «30 يول، 2:15 م» — compact timestamp for queues and activity lists. */
export function formatDateTimeShort(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(AR_LOCALE, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(d);
}

/** Thousands-separated integer/decimal with Latin digits («1,234»). */
export function formatNumber(value: number | string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return fallback;
  return new Intl.NumberFormat(AR_LOCALE).format(n);
}
