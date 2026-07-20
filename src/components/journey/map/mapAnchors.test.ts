import { describe, expect, it } from 'vitest';
import {
  MAP_ANCHORS,
  MAP_SHIP_FALLBACK_STOP,
  assignMapAnchors,
  buildFallbackAnchor,
  normalizeArabicMapLabel,
  resolveMapAnchor,
  resolveShipStop,
  type MapAnchor,
  type MapStationLike,
} from './mapAnchors';

/**
 * The map's placement rules, pinned.
 *
 * Everything here is pure: no DOM, no component. What is NOT covered is whether
 * a coordinate lands on the right patch of artwork — that is a visual question,
 * answered in docs/moather-mahary/PHASE-1-MAP-REPORT.md against a real browser.
 */

/** The four stations as the live journey actually spells them, hamza and all. */
const REAL_STATIONS: MapStationLike[] = [
  { id: 2, order: 1, title_ar: 'الأكتشاف والحافزية' },
  { id: 3, order: 2, title_ar: 'الفهم والاكتساب' },
  { id: 4, order: 3, title_ar: 'الأنعكاس والتأثير' },
  { id: 5, order: 4, title_ar: 'قمرة المعرفة بالمهارات' },
];

describe('normalizeArabicMapLabel', () => {
  it('folds every alef form to a bare alef', () => {
    expect(normalizeArabicMapLabel('أنعكاس')).toBe(normalizeArabicMapLabel('انعكاس'));
    expect(normalizeArabicMapLabel('إكتشاف')).toBe(normalizeArabicMapLabel('اكتشاف'));
    expect(normalizeArabicMapLabel('آكتشاف')).toBe(normalizeArabicMapLabel('اكتشاف'));
  });

  it('ignores spacing, including the runs a copy-paste leaves behind', () => {
    expect(normalizeArabicMapLabel('الفهم والاكتساب')).toBe('الفهموالاكتساب');
    expect(normalizeArabicMapLabel('  الفهم\tوالاكتساب\n')).toBe('الفهموالاكتساب');
  });

  it('leaves unrelated titles distinct rather than collapsing them together', () => {
    expect(normalizeArabicMapLabel('البوصلة المهارية')).not.toBe(normalizeArabicMapLabel('قمرة المعرفة'));
  });

  it('treats null and undefined as an empty title', () => {
    expect(normalizeArabicMapLabel(null)).toBe('');
    expect(normalizeArabicMapLabel(undefined)).toBe('');
  });
});

describe('resolveMapAnchor priority', () => {
  const anchors: MapAnchor[] = [
    { key: 'by-id', stationId: 99, match: [], x: 1, y: 1, labelSide: 'right' },
    { key: 'by-order', stationOrder: 3, match: [], x: 2, y: 2, labelSide: 'right' },
    { key: 'by-title', match: ['قمرة'], x: 3, y: 3, labelSide: 'right' },
  ];

  it('lets stationId win over order and title', () => {
    const station = { id: 99, order: 3, title_ar: 'قمرة المعرفة' };
    expect(resolveMapAnchor(station, anchors)).toMatchObject({
      anchor: { key: 'by-id' },
      via: 'station-id',
    });
  });

  it('falls to stationOrder when no anchor claims the id', () => {
    const station = { id: 1, order: 3, title_ar: 'قمرة المعرفة' };
    expect(resolveMapAnchor(station, anchors)).toMatchObject({
      anchor: { key: 'by-order' },
      via: 'station-order',
    });
  });

  it('falls to the title alias when neither id nor order matches', () => {
    const station = { id: 1, order: 9, title_ar: 'قمرة المعرفة بالمهارات' };
    expect(resolveMapAnchor(station, anchors)).toMatchObject({
      anchor: { key: 'by-title' },
      via: 'title',
    });
  });

  it('matches a title through its alef spelling variant', () => {
    const spelt = [{ key: 'reflection', match: ['انعكاس'], x: 0, y: 0, labelSide: 'right' as const }];
    const station = { id: 1, title_ar: 'الأنعكاس والتأثير' };
    expect(resolveMapAnchor(station, spelt)).toMatchObject({ via: 'title' });
  });

  it('returns null rather than guessing when nothing matches', () => {
    expect(resolveMapAnchor({ id: 1, order: 9, title_ar: 'محطة أخرى' }, anchors)).toBeNull();
  });

  it('never hands out an anchor another station already claimed', () => {
    const station = { id: 99, order: 3, title_ar: 'قمرة' };
    expect(resolveMapAnchor(station, anchors, new Set(['by-id']))).toMatchObject({ via: 'station-order' });
    expect(resolveMapAnchor(station, anchors, new Set(['by-id', 'by-order']))).toMatchObject({ via: 'title' });
    expect(resolveMapAnchor(station, anchors, new Set(['by-id', 'by-order', 'by-title']))).toBeNull();
  });

  it('does not match an empty title against an anchor with no aliases', () => {
    const blank = [{ key: 'blank', match: [], x: 0, y: 0, labelSide: 'right' as const }];
    expect(resolveMapAnchor({ id: 1, title_ar: '' }, blank)).toBeNull();
  });
});

describe('assignMapAnchors', () => {
  it('puts the live journey on its four landmarks, in order', () => {
    const assigned = assignMapAnchors(REAL_STATIONS);

    expect(assigned.map((a) => a.anchor.key)).toEqual([
      'discovery',
      'understanding',
      'reflection',
      'lighthouse',
    ]);
  });

  it('still places every station when the titles are renamed beyond recognition', () => {
    const renamed = REAL_STATIONS.map((s) => ({ ...s, title_ar: `محطة ${s.id}`, order: undefined }));
    const assigned = assignMapAnchors(renamed);

    expect(assigned.map((a) => a.via)).toEqual(['fallback', 'fallback', 'fallback', 'fallback']);
    expect(assigned.map((a) => a.anchor.key)).toEqual([
      'discovery',
      'understanding',
      'reflection',
      'lighthouse',
    ]);
  });

  it('does not let an earlier unmatched station steal a later station\'s landmark', () => {
    // Without the two-pass split, "محطة مجهولة" would take `discovery` first and
    // push الأكتشاف onto whatever was left.
    const stations: MapStationLike[] = [
      { id: 10, title_ar: 'محطة مجهولة' },
      { id: 11, title_ar: 'الأكتشاف والحافزية' },
    ];
    const assigned = assignMapAnchors(stations);

    expect(assigned[1]).toMatchObject({ anchor: { key: 'discovery' }, via: 'title' });
    expect(assigned[0].anchor.key).not.toBe('discovery');
  });

  it('synthesizes deterministic spots once the artwork runs out of landmarks', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, title_ar: `محطة ${i}` }));

    const first = assignMapAnchors(many);
    const second = assignMapAnchors(many);

    expect(first.map((a) => [a.anchor.x, a.anchor.y])).toEqual(second.map((a) => [a.anchor.x, a.anchor.y]));
    expect(first.slice(4).map((a) => a.anchor.key)).toEqual(['fallback-104', 'fallback-105']);
  });

  it('handles a journey with no stations at all', () => {
    expect(assignMapAnchors([])).toEqual([]);
  });
});

describe('buildFallbackAnchor', () => {
  it('is a pure function of the index', () => {
    const station = { id: 7, title_ar: 'محطة' };
    expect(buildFallbackAnchor(station, 3)).toEqual(buildFallbackAnchor(station, 3));
  });

  it('keeps synthesized spots inside the artwork', () => {
    for (let i = 0; i < 20; i++) {
      const a = buildFallbackAnchor({ id: i, title_ar: 'م' }, i);
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x).toBeLessThanOrEqual(100);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeLessThanOrEqual(100);
    }
  });
});

describe('resolveShipStop', () => {
  it('moors at the current station', () => {
    expect(resolveShipStop(MAP_ANCHORS, { currentIndex: 1, doneCount: 1 }))
      .toEqual(MAP_ANCHORS[1].shipStop);
  });

  it('holds at the last completed station when none is current', () => {
    expect(resolveShipStop(MAP_ANCHORS, { currentIndex: -1, doneCount: 4 }))
      .toEqual(MAP_ANCHORS[3].shipStop);
  });

  it('starts at the first stop for a journey with nothing done and nothing current', () => {
    expect(resolveShipStop(MAP_ANCHORS, { currentIndex: -1, doneCount: 0 }))
      .toEqual(MAP_ANCHORS[0].shipStop);
  });

  it('clamps an index past the end of the route', () => {
    expect(resolveShipStop(MAP_ANCHORS, { currentIndex: 99, doneCount: 0 }))
      .toEqual(MAP_ANCHORS[MAP_ANCHORS.length - 1].shipStop);
  });

  it('uses the landmark itself when its anchor configures no stop', () => {
    const stopless: MapAnchor[] = [{ key: 'a', match: [], x: 42, y: 24, labelSide: 'right' }];
    expect(resolveShipStop(stopless, { currentIndex: 0, doneCount: 0 })).toEqual({ x: 42, y: 24 });
  });

  it('falls back to the middle of the map when there are no anchors', () => {
    expect(resolveShipStop([], { currentIndex: -1, doneCount: 0 })).toEqual(MAP_SHIP_FALLBACK_STOP);
  });

  it('hands back a copy, so a caller cannot edit the configuration', () => {
    const stop = resolveShipStop(MAP_ANCHORS, { currentIndex: 0, doneCount: 0 });
    stop.x = -1;

    expect(MAP_ANCHORS[0].shipStop?.x).not.toBe(-1);
  });
});

describe('the configuration itself', () => {
  it('is frozen against accidental mutation', () => {
    expect(Object.isFrozen(MAP_ANCHORS)).toBe(true);
    expect(() => {
      (MAP_ANCHORS as MapAnchor[]).push({ key: 'x', match: [], x: 0, y: 0, labelSide: 'right' });
    }).toThrow();
  });

  it('survives a full resolve pass unchanged', () => {
    const before = JSON.stringify(MAP_ANCHORS);

    assignMapAnchors(REAL_STATIONS);
    assignMapAnchors(Array.from({ length: 9 }, (_, i) => ({ id: i, title_ar: `م${i}` })));
    resolveShipStop(MAP_ANCHORS, { currentIndex: 2, doneCount: 2 });

    expect(JSON.stringify(MAP_ANCHORS)).toBe(before);
  });

  it('keeps every coordinate on the artwork and every key unique', () => {
    const keys = new Set<string>();

    for (const a of MAP_ANCHORS) {
      expect(keys.has(a.key), `duplicate key ${a.key}`).toBe(false);
      keys.add(a.key);

      expect(a.x, a.key).toBeGreaterThanOrEqual(0);
      expect(a.x, a.key).toBeLessThanOrEqual(100);
      expect(a.y, a.key).toBeGreaterThanOrEqual(0);
      expect(a.y, a.key).toBeLessThanOrEqual(100);

      if (a.shipStop) {
        expect(a.shipStop.x, a.key).toBeGreaterThanOrEqual(0);
        expect(a.shipStop.x, a.key).toBeLessThanOrEqual(100);
        expect(a.shipStop.y, a.key).toBeGreaterThanOrEqual(0);
        expect(a.shipStop.y, a.key).toBeLessThanOrEqual(100);
      }
    }
  });
});
