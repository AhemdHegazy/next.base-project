import * as React from "react";

/**
 * The app's responsive tiers — one source of truth, matching Tailwind's own
 * `sm` / `lg` so a JS branch and a `sm:`/`lg:` class can never disagree:
 *
 *   < 640   phone            — single column, navigation in a drawer
 *   640–1023 compact/tablet  — HONOR Pad X9a *portrait* (~760px) lives here:
 *                              navigation in a drawer, 1–2 column grids,
 *                              wide tables scroll inside themselves
 *   >= 1024 desktop          — X9a *landscape* (~1254px) lives here: fixed
 *                              sidebar rail, full-width content
 *
 * The device crosses tiers when it rotates, so anything that switches layout
 * must switch on these — never on a hand-rolled pixel value.
 */
export const BREAKPOINTS = {
  /** Phone. Below Tailwind's `sm`. */
  mobile: 640,
  /** Drawer-navigation zone. Below Tailwind's `lg` — the sidebar's own switch. */
  compact: 1024,
} as const;

/**
 * Subscribes to a `max-width` query and returns whether it currently matches.
 *
 * Reads `matchMedia` during the initial state so the first paint is already
 * correct: returning `false` until an effect ran would flash the desktop
 * layout on every tablet load.
 */
function useMaxWidth(px: number): boolean {
  const query = `(max-width: ${px - 1}px)`;
  const [matches, setMatches] = React.useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  React.useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange(); // resize may have happened between render and effect
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** `< 640px` — a phone. Use for phone-only affordances, not for the sidebar. */
export function useIsMobile(): boolean {
  return useMaxWidth(BREAKPOINTS.mobile);
}

/**
 * `< 1024px` — the drawer-navigation zone: phones *and* tablet portrait.
 *
 * This is the one to branch on whenever a component must agree with the
 * sidebar: it is the same threshold as the `lg:` classes that swap the fixed
 * rail for the drawer.
 */
export function useIsCompact(): boolean {
  return useMaxWidth(BREAKPOINTS.compact);
}

/**
 * A touch-first device (no hover-capable pointer), regardless of width.
 *
 * Width alone cannot answer this: the X9a in landscape is 1254px wide — as wide
 * as a laptop — but is still driven by a finger, so panels that are static on
 * desktop need to become pannable there.
 */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = React.useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  );

  React.useEffect(() => {
    const mql = window.matchMedia("(pointer: coarse)");
    const onChange = () => setCoarse(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return coarse;
}
