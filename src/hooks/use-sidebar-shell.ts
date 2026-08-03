import { useCallback, useEffect, useState } from 'react';
import { useIsCompact } from '@/hooks/use-mobile';

/**
 * The navigation state machine shared by all four role layouts
 * (admin / manager / teacher / student), consumed by `<SidebarShell>`.
 *
 * There are two distinct navigation modes and one button that drives both:
 *   >= 1024px  a fixed rail is mounted, and the button collapses/expands it
 *   <  1024px  the rail is not mounted at all, and the button opens a drawer
 *
 * The threshold lives in `useIsCompact` so it is the *same* value the `lg:`
 * classes in `<SidebarShell>` switch on — each layout previously re-read
 * `window.innerWidth` at click time, which was both duplicated four times and
 * blind to rotation.
 */
export function useSidebarShell() {
  const isCompact = useIsCompact();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  /**
   * Rotating the tablet out of portrait must not strand an open drawer.
   * The drawer is `lg:hidden`, so it *looks* closed in landscape while the state
   * still says open — and would then slide back into view, unasked, on rotating
   * back to portrait.
   */
  useEffect(() => {
    if (!isCompact) setDrawerOpen(false);
  }, [isCompact]);

  const toggle = useCallback(() => {
    if (isCompact) setDrawerOpen((v) => !v);
    else setCollapsed((v) => !v);
  }, [isCompact]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  return { isCompact, collapsed, drawerOpen, toggle, closeDrawer };
}
