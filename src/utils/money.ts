/**
 * Money & hours formatters for the project metrics card and any other
 * surface that displays piaster-stored amounts.
 *
 * The codebase stores all money as integer piasters (100 piasters =
 * 1 EGP). UI is responsible for the ÷100 conversion at the display
 * boundary; nothing else multiplies or divides.
 */

const EGP_FORMATTER = new Intl.NumberFormat('en-EG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "EGP 75,000.00" — null/NaN/undefined renders as "—". */
export function formatEgpFromPiasters(piasters: number | null | undefined): string {
  if (piasters === null || piasters === undefined || Number.isNaN(piasters)) {
    return '—';
  }
  return `EGP ${EGP_FORMATTER.format(piasters / 100)}`;
}

/** "120.5h" — accepts either a number or the decimal-cast string Laravel returns. */
export function formatHours(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const num = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (Number.isNaN(num)) {
    return '—';
  }
  // Drop trailing zeros for clean reading (120 vs 120.0; 120.5 stays).
  const rounded = Math.round(num * 10) / 10;
  return `${rounded}h`;
}

/** "75%" — accepts a percentage value (already × 100), null-safe. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return `${Math.round(value)}%`;
}
