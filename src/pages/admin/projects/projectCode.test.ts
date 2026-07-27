import { describe, expect, it } from 'vitest';

import { buildProjectCode } from './projectCode';

describe('buildProjectCode', () => {
  it('builds a code from a four-digit year, preserving spaces in the name', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'TLB',
        version: '2',
        name: 'Marasy Al bahr',
      }),
    ).toBe('2026-TLB02-MARASY AL BAHR');
  });

  it('builds a code from a two-digit year, preserving spaces in the name', () => {
    expect(
      buildProjectCode({
        year: '26',
        sectorCode: 'TOP',
        version: '1',
        name: 'Marasy Al Shat',
      }),
    ).toBe('26-TOP01-MARASY AL SHAT');
  });

  it('accepts an already-padded version', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'TLB',
        version: '02',
        name: 'Marasy Al bahr',
      }),
    ).toBe('2026-TLB02-MARASY AL BAHR');
  });

  it('does not pad a two-digit version', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'TLB',
        version: '12',
        name: 'Tower',
      }),
    ).toBe('2026-TLB12-TOWER');
  });

  it('uppercases a lowercase sector code', () => {
    expect(
      buildProjectCode({
        year: '26',
        sectorCode: 'top',
        version: '1',
        name: 'Tower',
      }),
    ).toBe('26-TOP01-TOWER');
  });

  // --- Issue examples: the name segment keeps its spaces ------------------

  it('keeps the space in a two-word name (Bis villa)', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'C',
        version: '01',
        name: 'Bis villa',
      }),
    ).toBe('2026-C01-BIS VILLA');
  });

  it('keeps the spaces in a name that contains a digit (Plot 8 School)', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'E',
        version: '03',
        name: 'Plot 8 School',
      }),
    ).toBe('2026-E03-PLOT 8 SCHOOL');
  });

  it('keeps the spaces in a long multi-word name (New Administrative Capital)', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'INT',
        version: '02',
        name: 'New Administrative Capital',
      }),
    ).toBe('2026-INT02-NEW ADMINISTRATIVE CAPITAL');
  });

  it('collapses multiple spaces inside the name into a single space', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'C',
        version: '01',
        name: 'Bis   villa',
      }),
    ).toBe('2026-C01-BIS VILLA');
  });

  it('trims leading and trailing whitespace from the name', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'C',
        version: '01',
        name: '  Bis villa  ',
      }),
    ).toBe('2026-C01-BIS VILLA');
  });

  it('strips punctuation and collapses whitespace while keeping word spaces', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: 'TLB',
        version: '3',
        name: '  BOLD -- Al   Dhafra (Phase 2)!  ',
      }),
    ).toBe('2026-TLB03-BOLD AL DHAFRA PHASE 2');
  });

  it('collapses a spaced hyphen in the name to a single space', () => {
    expect(
      buildProjectCode({
        year: '2024',
        sectorCode: 'COMP',
        version: '1',
        name: 'BOLD - ALDH',
      }),
    ).toBe('2024-COMP01-BOLD ALDH');
  });

  it('omits the version segment until a sector is picked', () => {
    expect(
      buildProjectCode({
        year: '2026',
        sectorCode: '',
        version: '2',
        name: 'Marasy Al bahr',
      }),
    ).toBe('2026-MARASY AL BAHR');
  });

  it('drops an out-of-range or blank version but keeps the sector', () => {
    for (const version of ['', '0', '100', 'abc']) {
      expect(
        buildProjectCode({
          year: '2026',
          sectorCode: 'TLB',
          version,
          name: 'Tower',
        }),
      ).toBe('2026-TLB-TOWER');
    }
  });

  it('returns an empty string when only one segment is available', () => {
    expect(
      buildProjectCode({ year: '2026', sectorCode: '', version: '', name: '' }),
    ).toBe('');
    expect(
      buildProjectCode({ year: '', sectorCode: '', version: '2', name: 'Tower' }),
    ).toBe('');
  });
});
