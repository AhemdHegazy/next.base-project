import { describe, expect, it } from 'vitest';

import {
  computePayrollPeriodHoursSummary,
  countWorkingDaysInRange,
  getPayrollPeriodBounds,
} from './workRulesPeriod';

describe('workRulesPeriod', () => {
  it('counts August 2026 working days with Fri+Sat weekend', () => {
    const { start, end } = getPayrollPeriodBounds(1, new Date(2026, 7, 15));
    expect(countWorkingDaysInRange(start, end, [5, 6])).toBe(22);
  });

  it('computes full-time and part-time month hours for August 2026', () => {
    const summary = computePayrollPeriodHoursSummary({
      payday: 1,
      weekendDays: [5, 6],
      hoursPerDay: 8,
      reference: new Date(2026, 7, 15),
    });

    expect(summary).toEqual({
      periodLabel: 'Aug 1 – Aug 31, 2026',
      workingDays: 22,
      full_time_month_hours: 176,
      part_time_month_hours: 88,
    });
  });
});
