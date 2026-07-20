/**
 * Per-phase accent palette — the gold → green → teal → blue run of the program's
 * printed infographic ("رحلة المؤثر المهاري"). Cycled by phase index so any
 * number of phases stays legible.
 *
 * `raw` duplicates the Tailwind hue as a literal hex because some surfaces need a
 * colour *value* rather than a class — a conic-gradient progress ring, or a React
 * Flow edge `stroke`. Keep it in sync with the classes beside it.
 *
 * This mirrors the `PHASE_ACCENTS` living inside JourneyRoadmap.tsx. The roadmap
 * keeps its private copy on purpose: it is shared with the admin
 * (`JourneyMapPage`, structure mode) and must not be touched. JourneyFlow imports
 * from here instead of reaching into a sibling component.
 */
export const PHASE_ACCENTS = [
  {
    raw: '#f59e0b', // amber-500
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    soft: 'bg-amber-50/60 dark:bg-amber-950/20',
    border: 'border-amber-300/70',
    ring: 'ring-amber-400/40',
    rail: 'bg-amber-500',
    fill: 'border-amber-500 bg-amber-500',
  },
  {
    raw: '#10b981', // emerald-500
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    soft: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    border: 'border-emerald-300/70',
    ring: 'ring-emerald-400/40',
    rail: 'bg-emerald-500',
    fill: 'border-emerald-500 bg-emerald-500',
  },
  {
    raw: '#14b8a6', // teal-500
    dot: 'bg-teal-500',
    text: 'text-teal-700 dark:text-teal-400',
    soft: 'bg-teal-50/60 dark:bg-teal-950/20',
    border: 'border-teal-300/70',
    ring: 'ring-teal-400/40',
    rail: 'bg-teal-500',
    fill: 'border-teal-500 bg-teal-500',
  },
  {
    raw: '#0ea5e9', // sky-500
    dot: 'bg-sky-500',
    text: 'text-sky-700 dark:text-sky-400',
    soft: 'bg-sky-50/60 dark:bg-sky-950/20',
    border: 'border-sky-300/70',
    ring: 'ring-sky-400/40',
    rail: 'bg-sky-500',
    fill: 'border-sky-500 bg-sky-500',
  },
] as const;

export type Accent = (typeof PHASE_ACCENTS)[number];

export const accentFor = (index: number): Accent => PHASE_ACCENTS[index % PHASE_ACCENTS.length];
