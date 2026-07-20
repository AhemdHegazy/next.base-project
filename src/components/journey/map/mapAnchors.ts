/**
 * Where each station sits on public/journey/map/worldmap-phases.png, and the
 * pure functions that pair a station with its place.
 *
 * COORDINATE SEMANTICS — read before touching a number.
 *
 *   `x` is a percentage from the artwork's LEFT edge.
 *   `y` is a percentage from the artwork's TOP edge.
 *
 * They are applied as CSS `left`/`top`, which are physical properties: they do
 * not flip under `dir="rtl"`, and they must not. The artwork is a drawing, not
 * text — mirroring it would put the lighthouse in the wrong sea. The page around
 * the map is RTL; the map's interior is not.
 *
 * These anchors pin STATIONS (المحطات), not phases: the artwork's four landmarks
 * are the four stations of المرحلة الثانية — the chest + binoculars (الأكتشاف
 * والحافزية), the teacher + reader (الفهم والاكتساب), the compass + council
 * (الأنعكاس والتأثير), and the lighthouse (قمرة المعرفة بالمهارات). The dotted
 * trail runs between them, and the ship's stops follow it.
 *
 * Tuned to the current PNG. Swap the artwork and every number here needs a
 * re-tune — see docs/moather-mahary/PHASE-1-MAP-REPORT.md for how they were
 * measured.
 *
 * By decision (T24) these stay frontend configuration: no map_x/map_y columns,
 * no admin editor, because the artwork is stable.
 */

export type MapLabelSide = 'left' | 'right';

/** A mooring on the dotted trail, in the same percentage space as an anchor. */
export interface MapShipStop {
  x: number;
  y: number;
  /** Degrees, clockwise. Layered on top of the bob animation's own tilt. */
  rotation?: number;
  /** Multiplier on the ship's base width. 1 = as configured. */
  scale?: number;
}

export interface MapAnchor {
  /** Stable identifier for logs, tests and React keys. Never shown to a student. */
  key: string;
  /**
   * Exact station id, when a deployment wants to pin one. Left unset by default:
   * ids are per-database, so hard-coding them here would be wrong everywhere but
   * one environment.
   */
  stationId?: number;
  /** The station's `order` within its phase — stable across environments. */
  stationOrder?: number;
  /** Title fragments, matched alef-normalized. A hint, never the sole identifier. */
  match: string[];
  x: number;
  y: number;
  /** Which side of the pin the nameplate sits on, so it never runs off the artwork. */
  labelSide: MapLabelSide;
  shipStop?: MapShipStop;
}

/** Reserved for a later focus/zoom control (T06+). Nothing consumes it yet. */
export interface MapFocusRegion {
  x: number;
  y: number;
  zoom?: number;
}

/** The minimum a station has to expose to be placed on the map. */
export interface MapStationLike {
  id: number;
  order?: number;
  title_ar?: string | null;
}

/** How a station ended up at its anchor — surfaced for tests and dev warnings. */
export type MapAnchorMatch = 'station-id' | 'station-order' | 'title' | 'fallback';

export interface MapAnchorAssignment {
  station: MapStationLike;
  anchor: MapAnchor;
  via: MapAnchorMatch;
}

export const MAP_ANCHORS: readonly MapAnchor[] = Object.freeze([
  {
    key: 'discovery',
    stationOrder: 1,
    match: ['اكتشاف', 'حافزية'],
    // Under the treasure chest and up-left of the binoculars, in the green they
    // frame. Pushed left of the obvious midpoint so the nameplate, which runs
    // right, stops short of the ship drawn into the artwork at x≈29.
    x: 9,
    y: 14,
    labelSide: 'right',
    // The upper river, downstream of the drawn ship so the two never stack.
    shipStop: { x: 33, y: 32 },
  },
  {
    key: 'understanding',
    stationOrder: 2,
    match: ['فهم', 'اكتساب'],
    // Below the teacher's board and below the reader, past the trail's arrowhead.
    // The nameplate runs right into open green: left would cross the reader.
    x: 67,
    y: 21,
    labelSide: 'right',
    // No water reaches this corner of the artwork, so the ship holds the main
    // channel mid-map — clear of the title block baked into the artwork.
    shipStop: { x: 52, y: 58 },
  },
  {
    key: 'reflection',
    stationOrder: 3,
    match: ['انعكاس', 'تاثير'],
    // Between the compass above and the council table to its left, clear of the
    // trail's arrowhead, which the old spot's nameplate ran straight over.
    x: 28,
    y: 84,
    labelSide: 'right',
    // The channel off the compass's shoulder.
    shipStop: { x: 45, y: 70 },
  },
  {
    key: 'lighthouse',
    stationOrder: 4,
    match: ['قمرة', 'معرفة'],
    // Moored beside the lighthouse rather than on it, so the tower stays visible.
    x: 56,
    y: 70,
    labelSide: 'left',
    // Open sea on the lighthouse's seaward side — the journey's last leg.
    shipStop: { x: 70, y: 76 },
  },
] satisfies MapAnchor[]);

/**
 * Where synthesized anchors go when a journey has more stations than the artwork
 * has landmarks. Down the middle, evenly spaced, wrapping — ugly by design, so a
 * mis-configured journey looks wrong instead of looking fine.
 */
export const MAP_FALLBACK_ANCHOR = Object.freeze({
  x: 48,
  startY: 18,
  stepY: 20,
  spanY: 62,
  labelSide: 'right' as MapLabelSide,
});

/** Used only when a journey has no anchors at all — the ship still needs a place. */
export const MAP_SHIP_FALLBACK_STOP: MapShipStop = Object.freeze({ x: 50, y: 50 });

/** Map-only visual constants, kept out of the component's class strings. */
export const MAP_VISUALS = Object.freeze({
  /**
   * The ship's width as a percentage of the artwork's width, so it scales with
   * the map. Deliberately under the ~10% of the two ships drawn into the
   * artwork: same vessel, but clearly the marker rather than a third fixture.
   */
  shipWidthPercent: 7,
  /** Pointer parallax, in px at the artwork's edges. */
  tiltRangePx: 10,
  /** Slight overscan so the parallax never exposes an edge. */
  parallaxScale: 1.04,
});

/**
 * The data spells these titles with hamza (الأكتشاف, الأنعكاس) while the artwork
 * and everyday writing often drop it. Fold every alef form to a bare ا and drop
 * whitespace before matching, so a title can't miss its landmark over a spelling
 * variant.
 */
export function normalizeArabicMapLabel(value: string | null | undefined): string {
  return (value ?? '').replace(/[أإآا]/g, 'ا').replace(/\s+/g, '');
}

/**
 * The anchor for one station, by the agreed priority:
 *
 *   1. `stationId`, when an anchor configures one
 *   2. `stationOrder`, when an anchor configures one
 *   3. normalized title aliases
 *
 * Returns null when nothing matches — the caller decides on the fallback, so the
 * priority and the fallback stay separable (and separately testable).
 *
 * `taken` holds anchor keys already claimed by an earlier station, so two
 * stations can never land on the same landmark.
 */
export function resolveMapAnchor(
  station: MapStationLike,
  anchors: readonly MapAnchor[] = MAP_ANCHORS,
  taken: ReadonlySet<string> = new Set(),
): { anchor: MapAnchor; via: MapAnchorMatch } | null {
  const free = anchors.filter((a) => !taken.has(a.key));

  const byId = free.find((a) => a.stationId != null && a.stationId === station.id);
  if (byId) return { anchor: byId, via: 'station-id' };

  const byOrder = station.order != null
    ? free.find((a) => a.stationOrder != null && a.stationOrder === station.order)
    : undefined;
  if (byOrder) return { anchor: byOrder, via: 'station-order' };

  const title = normalizeArabicMapLabel(station.title_ar);
  if (title !== '') {
    const byTitle = free.find((a) => a.match.some((m) => title.includes(normalizeArabicMapLabel(m))));
    if (byTitle) return { anchor: byTitle, via: 'title' };
  }

  return null;
}

/**
 * A place for a station the artwork has no landmark for. Deterministic: the same
 * index always yields the same spot, with no dependence on what else is on the map.
 */
export function buildFallbackAnchor(station: MapStationLike, index: number): MapAnchor {
  const { x, startY, stepY, spanY, labelSide } = MAP_FALLBACK_ANCHOR;

  return {
    key: `fallback-${station.id}`,
    match: [],
    x,
    y: startY + ((index * stepY) % spanY),
    labelSide,
  };
}

/**
 * Places every station, in two passes so priority actually holds: first each
 * station that a configured anchor claims, then the leftovers.
 *
 * A single pass would let an early unmatched station take the landmark a later
 * station matches by name.
 */
export function assignMapAnchors(
  stations: readonly MapStationLike[],
  anchors: readonly MapAnchor[] = MAP_ANCHORS,
): MapAnchorAssignment[] {
  const taken = new Set<string>();
  const matched = new Map<number, { anchor: MapAnchor; via: MapAnchorMatch }>();

  stations.forEach((station, i) => {
    const hit = resolveMapAnchor(station, anchors, taken);
    if (hit) {
      taken.add(hit.anchor.key);
      matched.set(i, hit);
    }
  });

  return stations.map((station, i) => {
    const hit = matched.get(i);
    if (hit) return { station, anchor: hit.anchor, via: hit.via };

    // Nothing claimed it: hand it the first unclaimed landmark, and only if the
    // artwork has run out, a synthesized spot down the middle.
    const spare = anchors.find((a) => !taken.has(a.key));
    if (spare) {
      taken.add(spare.key);
      return { station, anchor: spare, via: 'fallback' };
    }

    return { station, anchor: buildFallbackAnchor(station, i), via: 'fallback' };
  });
}

/**
 * Where the ship moors.
 *
 * It sits at the station the student is on; with none current — every station
 * finished, or none started — it holds at the last station they completed. A
 * landmark with no configured stop keeps the ship at the landmark itself.
 */
export function resolveShipStop(
  anchors: readonly MapAnchor[],
  { currentIndex, doneCount }: { currentIndex: number; doneCount: number },
): MapShipStop {
  if (anchors.length === 0) return { ...MAP_SHIP_FALLBACK_STOP };

  const wanted = currentIndex === -1 ? doneCount - 1 : currentIndex;
  const index = Math.min(Math.max(wanted, 0), anchors.length - 1);
  const anchor = anchors[index];

  return { ...(anchor.shipStop ?? { x: anchor.x, y: anchor.y }) };
}

/**
 * One warning per station that had to fall back, in development only.
 *
 * Module-scoped so a re-render cannot spam the console; the map re-renders on
 * every pointer move.
 */
const warned = new Set<string>();

export function warnOnMapFallback(assignments: readonly MapAnchorAssignment[]): void {
  if (!import.meta.env.DEV) return;

  for (const { station, anchor, via } of assignments) {
    if (via !== 'fallback') continue;

    const id = `${station.id}:${anchor.key}`;
    if (warned.has(id)) continue;
    warned.add(id);

    console.warn(
      `[JourneyWorldMap] لا يوجد موضع مُهيّأ للمحطة «${station.title_ar ?? station.id}» ` +
      `(id ${station.id}, order ${station.order ?? '—'}). ` +
      `وُضعت مؤقتًا عند «${anchor.key}». أضِف stationOrder أو مرادفًا للعنوان في mapAnchors.ts.`,
    );
  }
}
