import { describe, expect, it } from 'vitest';

import {
  decimalToParts,
  formatDuration,
  formatDurationForEdit,
  isValidDurationInput,
  parseDuration,
  partsToDecimal,
  roundHours,
} from './duration';

describe('decimalToParts', () => {
  it('splits decimal hours into h and m', () => {
    expect(decimalToParts(6.5)).toEqual({ hours: 6, minutes: 30 });
    expect(decimalToParts(40.25)).toEqual({ hours: 40, minutes: 15 });
    expect(decimalToParts(8)).toEqual({ hours: 8, minutes: 0 });
  });

  it('handles zero and negative', () => {
    expect(decimalToParts(0)).toEqual({ hours: 0, minutes: 0 });
    expect(decimalToParts(-1)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe('partsToDecimal', () => {
  it('combines h and m into decimal', () => {
    expect(partsToDecimal(6, 30)).toBe(6.5);
    expect(partsToDecimal(8, 0)).toBe(8);
  });

  it('formats totals above 24h via formatDuration, not partsToDecimal', () => {
    expect(formatDuration(40.25)).toBe('40h 15m');
  });

  it('clamps minutes to 59 and total to 24h', () => {
    expect(partsToDecimal(6, 99)).toBe(6.98); // 6h 59m
    expect(partsToDecimal(30, 0)).toBe(24);
  });
});

describe('formatDuration', () => {
  it('formats decimal hours as h m', () => {
    expect(formatDuration(6.5)).toBe('6h 30m');
    expect(formatDuration(40.25)).toBe('40h 15m');
    expect(formatDuration(8)).toBe('8h');
    expect(formatDuration(0)).toBe('0h');
  });

  it('handles null and NaN', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
    expect(formatDuration('')).toBe('—');
    expect(formatDuration('bad')).toBe('—');
  });

  it('emptyZero option blanks zero', () => {
    expect(formatDuration(0, { emptyZero: true })).toBe('');
  });
});

describe('parseDuration', () => {
  it('parses clock notation', () => {
    expect(parseDuration('6:30')).toBe(6.5);
    expect(parseDuration('6:5')).toBe(6.08); // 6h 5m
  });

  it('parses space-separated', () => {
    expect(parseDuration('6 30')).toBe(6.5);
  });

  it('parses h/m labels', () => {
    expect(parseDuration('6h30')).toBe(6.5);
    expect(parseDuration('6h 30m')).toBe(6.5);
    expect(parseDuration('6 h 30 m')).toBe(6.5);
    expect(parseDuration('6h')).toBe(6);
  });

  it('parses legacy decimals', () => {
    expect(parseDuration('6.5')).toBe(6.5);
    expect(parseDuration('7.56')).toBe(7.56);
    expect(parseDuration('6')).toBe(6);
  });

  it('returns 0 for empty or invalid', () => {
    expect(parseDuration('')).toBe(0);
    expect(parseDuration(null)).toBe(0);
    expect(parseDuration('abc')).toBe(0);
  });

  it('clamps to 24h max', () => {
    expect(parseDuration('30:0')).toBe(24);
  });
});

describe('round-trip', () => {
  it('6h 30m → 6.5 → 6h 30m', () => {
    const decimal = parseDuration('6:30');
    expect(decimal).toBe(6.5);
    expect(formatDuration(decimal)).toBe('6h 30m');
  });
});

describe('formatDurationForEdit', () => {
  it('returns clock string for grid editing', () => {
    expect(formatDurationForEdit(6.5)).toBe('6:30');
    expect(formatDurationForEdit(8)).toBe('8');
    expect(formatDurationForEdit(0)).toBe('');
  });
});

describe('isValidDurationInput', () => {
  it('allows partial typing', () => {
    expect(isValidDurationInput('6')).toBe(true);
    expect(isValidDurationInput('6:')).toBe(true);
    expect(isValidDurationInput('6:3')).toBe(true);
    expect(isValidDurationInput('6.5')).toBe(true);
    expect(isValidDurationInput('abc')).toBe(false);
  });
});

describe('roundHours', () => {
  it('rounds to 2 decimal places', () => {
    expect(roundHours(6.555)).toBe(6.56);
    expect(roundHours(0.1 + 0.2)).toBe(0.3);
  });
});
