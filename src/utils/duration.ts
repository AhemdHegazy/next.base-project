/**
 * Duration helpers — convert between decimal hours (API storage) and
 * human-readable hours + minutes (UI display and entry).
 *
 * The backend stores DECIMAL hours (e.g. 6.5). The UI speaks in whole
 * hours and minutes (6h 30m). Conversion happens at the boundary only.
 */

import { budgetLabel } from '@/utils/projectBudgetLabels';

const MAX_HOURS = 24;
const MINUTES_PER_HOUR = 60;

/** Round to the API's 0.01h precision. */
export function roundHours(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface DurationParts {
  hours: number;
  minutes: number;
}

/** Split decimal hours into whole hours and minutes (0–59). */
export function decimalToParts(hours: number): DurationParts {
  if (!Number.isFinite(hours) || hours <= 0) {
    return { hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.round(hours * MINUTES_PER_HOUR);
  const h = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const m = totalMinutes % MINUTES_PER_HOUR;
  return { hours: h, minutes: m };
}

/** Combine whole hours and minutes into decimal hours, clamped to [0, 24]. */
export function partsToDecimal(hours: number, minutes: number): number {
  const h = Math.max(0, Math.floor(hours) || 0);
  const m = Math.max(0, Math.min(59, Math.floor(minutes) || 0));
  const total = h + m / MINUTES_PER_HOUR;
  return roundHours(Math.min(MAX_HOURS, total));
}

export interface FormatHoursOptions {
  /** When true, return empty string for zero (grid empty cells). */
  emptyZero?: boolean;
}

/**
 * Format decimal hours as "6h 30m", "8h", or "0h".
 * null/NaN → "—"; zero with emptyZero → "".
 */
export function formatDuration(
  value: number | string | null | undefined,
  options?: FormatHoursOptions,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const num = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (!Number.isFinite(num)) {
    return '—';
  }
  if (num <= 0) {
    return options?.emptyZero ? '' : `0${budgetLabel('hoursShort')}`;
  }

  const { hours, minutes } = decimalToParts(num);
  const hLabel = budgetLabel('hoursShort');
  const mLabel = budgetLabel('minutesShort');

  if (minutes === 0) {
    return `${hours}${hLabel}`;
  }
  return `${hours}${hLabel} ${minutes}${mLabel}`;
}

/**
 * Parse user input into decimal hours.
 * Accepts: 6:30, 6 30, 6h30, 6h 30m, 6 h 30 m, bare 6, legacy 6.5.
 * Empty / invalid → 0.
 */
export function parseDuration(value: string | number | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? roundHours(Math.min(MAX_HOURS, Math.max(0, value))) : 0;
  }
  const raw = (value ?? '').trim();
  if (!raw) return 0;

  // Legacy decimal: 6.5, .5
  if (/^\d*\.?\d+$/.test(raw)) {
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? roundHours(Math.min(MAX_HOURS, Math.max(0, parsed))) : 0;
  }

  // Clock: 6:30
  const clockMatch = raw.match(/^(\d+)\s*:\s*(\d{1,2})$/);
  if (clockMatch) {
    return partsToDecimal(parseInt(clockMatch[1], 10), parseInt(clockMatch[2], 10));
  }

  // Space-separated: 6 30
  const spaceMatch = raw.match(/^(\d+)\s+(\d{1,2})$/);
  if (spaceMatch) {
    return partsToDecimal(parseInt(spaceMatch[1], 10), parseInt(spaceMatch[2], 10));
  }

  // h/m labels: 6h30, 6h 30m, 6 h 30 m, 6h, 6 h
  const hmMatch = raw.match(/^(\d+)\s*h(?:\s*(\d{1,2})\s*m?)?$/i);
  if (hmMatch) {
    const h = parseInt(hmMatch[1], 10);
    const m = hmMatch[2] ? parseInt(hmMatch[2], 10) : 0;
    return partsToDecimal(h, m);
  }

  const hmSpacedMatch = raw.match(/^(\d+)\s*h\s+(\d{1,2})\s*m?$/i);
  if (hmSpacedMatch) {
    return partsToDecimal(
      parseInt(hmSpacedMatch[1], 10),
      parseInt(hmSpacedMatch[2], 10),
    );
  }

  return 0;
}

/** Grid edit string: "6:30" from decimal hours. Empty for zero. */
export function formatDurationForEdit(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const num = typeof value === 'string' ? parseDuration(value) : value;
  if (!Number.isFinite(num) || num <= 0) return '';
  const { hours, minutes } = decimalToParts(num);
  if (minutes === 0) return String(hours);
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

/** Whether a raw grid keystroke is allowed while typing. */
export function isValidDurationInput(value: string): boolean {
  if (value === '') return true;
  // Allow partial clock / h-m / decimal while typing
  return /^[\d:hHm\s.]*$/.test(value) && (value.match(/\./g)?.length ?? 0) <= 1;
}
