/**
 * Hotspot descriptors — the single source of truth for WHERE an activity's
 * editable fields sit on its slide image.
 *
 * The governing idea: the image is not a background, it's the interface. Each
 * field is a transparent input positioned in PERCENTAGES over the slide, so it
 * scales with the image instead of drifting when the viewport changes. No step
 * component hardcodes a position — `ImageActivity` reads only this file, so the
 * same pattern repeats across all nine activity types by adding sheets here.
 *
 * The numbers come from `/dev/hotspot-editor` (dev only): draw the box on the
 * slide, copy the values, paste them below.
 */

export interface HotspotBox {
  /** Distance from the TOP edge of the image, e.g. '18%'. */
  top: string;
  /** Distance from the RIGHT edge — RTL origin — e.g. '35%'. */
  right: string;
  width: string;
  height: string;
}

export interface HotspotField {
  /** Matches the key the server reads in content_json / config.fields. */
  key: string;
  type: 'textarea' | 'text';
  box: HotspotBox;
  placeholder?: string;
  /** Word count where the counter turns green and the encouragement fires. */
  targetWords?: number;
}

export interface ActivitySheet {
  /** URL under /public (served at the site root). */
  image: string;
  /** CSS aspect-ratio of the frame; the source slides are 3000×1688 → 16 / 9. */
  aspectRatio: string;
  fields: HotspotField[];
}

/** The «رحلة المؤثر» slides, copied into /public for both the app and the editor. */
export const JOURNEY_SLIDES = Array.from({ length: 10 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return { id: `slide-${n}`, src: `/journey/rhla-almuathir/slide-${n}.png` };
});

/**
 * Per-type sheets. `community_forum` is the prototype: a single expectations
 * field on the taped cream paper of slide-03.
 *
 * ⚠️ PLACEHOLDER BOX — dial the real position in via /dev/hotspot-editor and
 * replace the `box` below with the copied values.
 */
export const activityHotspots: Record<string, ActivitySheet> = {
  community_forum: {
    image: '/journey/rhla-almuathir/slide-03.png',
    aspectRatio: '16 / 9',
    fields: [
      {
        key: 'community_expectations',
        type: 'textarea',
        box: { top: '18%', right: '35%', width: '28%', height: '55%' },
        placeholder: 'اكتب توقعاتك من المجتمع…',
        targetWords: 50,
      },
    ],
  },
};

export function getActivitySheet(type: string): ActivitySheet | null {
  return activityHotspots[type] ?? null;
}
