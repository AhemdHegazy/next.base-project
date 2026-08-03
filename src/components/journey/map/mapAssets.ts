/**
 * The journey map's artwork, in one typed place.
 *
 * Small on purpose: the project has no asset manifest yet, and Phase 1 is not the
 * place to introduce one. These are the files the map component loads at runtime;
 * everything else about the map lives in `mapAnchors.ts`.
 */

export interface MapArtwork {
  src: string;
  /** Empty for decoration; the map itself is content and carries a real label. */
  alt: string;
}

/** The world map the hotspots are pinned to. 3000 × 1688 px (≈16:9). */
export const MAP_ARTWORK: MapArtwork = {
  src: '/journey/map/worldmap-phases.png',
  alt: 'خريطة رحلة المعرفة بمهارات المستقبل',
};

/**
 * The ship that marks where the student is.
 *
 * Vector, so it stays sharp at any density, and it is the journey's own ship:
 * lifted from the source deck's `image8.svg` — the same drawing that appears
 * twice on the map artwork — with only its pale-blue water blob removed.
 */
export const SHIP_ARTWORK: MapArtwork = {
  src: '/journey/map/journey-ship.svg',
  alt: '',
};
