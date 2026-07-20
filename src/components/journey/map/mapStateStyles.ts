/**
 * How each map state looks — in one place, so the pin, the nameplate and the
 * legend cannot drift apart and start describing different things.
 *
 * Every state carries an icon as well as a colour: colour alone is not a
 * distinction a colour-blind student, or a printed page, can read.
 */

import { Check, Clock, Flag, Lock, Minus, type LucideIcon } from 'lucide-react';
import type { JourneyMapStationState } from './mapStationState';

export interface MapStateStyle {
  Icon: LucideIcon;
  /** The pin disc. */
  pin: string;
  /** The nameplate under/beside the pin. */
  plate: string;
  /** The legend's small square. */
  swatch: string;
}

export const MAP_STATE_STYLE: Record<JourneyMapStationState, MapStateStyle> = {
  completed: {
    Icon: Check,
    pin: 'border-white/80 bg-emerald-600 text-white',
    plate: 'bg-slate-900/70 text-emerald-200',
    swatch: 'border-white/70 bg-emerald-600 text-white',
  },
  current: {
    Icon: Flag,
    pin: 'border-white bg-primary text-primary-foreground transition-transform duration-200 hover:scale-110 motion-reduce:transform-none',
    plate: 'bg-slate-900/85 text-amber-300 ring-1 ring-amber-300/40',
    swatch: 'border-white/70 bg-primary text-primary-foreground',
  },
  awaiting: {
    Icon: Clock,
    pin: 'border-white/80 bg-amber-500 text-white',
    plate: 'bg-slate-900/80 text-amber-200 ring-1 ring-amber-400/30',
    swatch: 'border-white/70 bg-amber-500 text-white',
  },
  locked: {
    Icon: Lock,
    pin: 'border-white/70 bg-slate-400 text-white/90',
    plate: 'bg-slate-700/60 text-white/70',
    swatch: 'border-white/70 bg-slate-400 text-white/90',
  },
  unavailable: {
    Icon: Minus,
    // Dashed, and never a padlock: nothing is being withheld here — there is
    // simply nothing in the station to show.
    pin: 'border-dashed border-white/60 bg-slate-500/50 text-white/70',
    plate: 'border border-dashed border-white/30 bg-slate-700/40 text-white/60',
    swatch: 'border-dashed border-white/60 bg-slate-500/50 text-white/70',
  },
};
