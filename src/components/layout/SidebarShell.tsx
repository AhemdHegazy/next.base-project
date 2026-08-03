import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SidebarShellProps {
  /**
   * The role's own navigation. `collapsed` is only ever true for the desktop
   * rail; the drawer always renders the full-width version, and passes
   * `onNavigate` so tapping a link closes it.
   */
  nav: (args: { collapsed: boolean; onNavigate?: () => void }) => ReactNode;
  collapsed: boolean;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

/**
 * The rail + backdrop + drawer trio, identical across the four role layouts.
 * Drive it with `useSidebarShell()`, which owns the breakpoint and the state.
 *
 * Content offset is *not* handled here — each layout keeps its own
 * `lg:mr-16`/`lg:mr-64` on the content column (RTL: the rail is pinned right).
 */
export function SidebarShell({ nav, collapsed, drawerOpen, onCloseDrawer }: SidebarShellProps) {
  return (
    <>
      {/* Desktop rail */}
      <aside
        className={cn(
          'hidden lg:flex flex-col fixed right-0 top-0 h-full z-40 transition-all duration-300',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        {nav({ collapsed })}
      </aside>

      {/* Drawer backdrop — on touch, tapping outside is the primary way out, so
          it stays mounted and fades rather than popping in and out. */}
      <div
        aria-hidden
        onClick={onCloseDrawer}
        className={cn(
          'lg:hidden fixed inset-0 z-40 bg-background/80 backdrop-blur-sm transition-opacity duration-300',
          drawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      {/* Drawer. Kept mounted so it slides both ways, but `invisible` while
          closed so its off-canvas copy of the nav is out of the tab order and
          hidden from assistive tech. */}
      <aside
        aria-hidden={!drawerOpen}
        className={cn(
          'lg:hidden fixed inset-y-0 right-0 w-64 max-w-[85vw] z-50 transform transition-transform duration-300',
          drawerOpen ? 'translate-x-0' : 'invisible translate-x-full',
        )}
      >
        {nav({ collapsed: false, onNavigate: onCloseDrawer })}
      </aside>
    </>
  );
}
