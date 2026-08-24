import { describe, expect, it } from 'vitest';

import {
  allocationSum,
  cellValueFromAllocations,
  parseCellHours,
  unallocatedHours,
} from './timesheetAllocations';

describe('parseCellHours', () => {
  it('reads the grid cell string', () => {
    expect(parseCellHours('8')).toBe(8);
    expect(parseCellHours('7.5')).toBe(7.5);
    expect(parseCellHours('6:30')).toBe(6.5);
    expect(parseCellHours('6h 30m')).toBe(6.5);
  });

  it('treats an empty or unparseable cell as zero', () => {
    expect(parseCellHours('')).toBe(0);
    expect(parseCellHours(null)).toBe(0);
    expect(parseCellHours(undefined)).toBe(0);
    expect(parseCellHours('.')).toBe(0);
  });
});

describe('allocationSum', () => {
  it('sums the per-task hours', () => {
    expect(allocationSum([{ hours: 5 }, { hours: 3 }])).toBe(8);
  });

  it('rounds away float noise so the cell never reads 0.30000000000000004', () => {
    expect(allocationSum([{ hours: 0.1 }, { hours: 0.2 }])).toBe(0.3);
  });

  it('is zero for a cell with no tasks', () => {
    expect(allocationSum([])).toBe(0);
  });
});

describe('unallocatedHours', () => {
  // The regression: picking the first task on a cell that already reads
  // 8h used to seed the task with 0h, which zeroed the cell.
  it('hands the whole typed cell to the first task picked', () => {
    expect(unallocatedHours('8', [])).toBe(8);
  });

  it('gives a second task only what the first left over', () => {
    expect(unallocatedHours('8', [{ hours: 5 }])).toBe(3);
  });

  it('gives zero once the cell is fully allocated', () => {
    expect(unallocatedHours('8', [{ hours: 8 }])).toBe(0);
  });

  it('never goes negative when allocations already exceed the cell', () => {
    expect(unallocatedHours('4', [{ hours: 6 }])).toBe(0);
  });

  it('gives zero on an empty cell', () => {
    expect(unallocatedHours('', [])).toBe(0);
  });
});

describe('cellValueFromAllocations', () => {
  it('takes the allocation sum as the cell total', () => {
    expect(cellValueFromAllocations('8', [{ hours: 5 }, { hours: 3 }])).toBe('8');
  });

  it('keeps the typed value when the last task is removed', () => {
    expect(cellValueFromAllocations('8', [])).toBe('8');
  });

  it('blanks the cell when every task is cleared back to zero', () => {
    expect(cellValueFromAllocations('8', [{ hours: 0 }])).toBe('');
  });
});
