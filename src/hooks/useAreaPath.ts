/**
 * Role-aware path builder for the management area.
 *
 * Admins and managers render the SAME page components but live under
 * different URL prefixes: `/admin/*` for admins, `/manager/*` for
 * managers. This hook is the single source of truth for that prefix so a
 * shared page can link to the right area without hard-coding `/admin`.
 *
 *   const { area } = useAreaPath();
 *   navigate(area('/employees/123'));   // admin → /admin/employees/123
 *                                        // manager → /manager/employees/123
 *
 * A few destinations don't follow the simple prefix-swap (the dashboard
 * landing, the self-profile page and the engineer's own timesheets), so
 * they're exposed as ready-made paths instead of via `area(...)`.
 *
 * IMPORTANT: keep this module's imports limited to `useAuth` — several
 * layout components import this hook, so pulling a layout in here would
 * create an import cycle.
 */
import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';

export interface AreaPath {
  /** `/manager` for managers, `/admin` otherwise. */
  base: string;
  /** Build a management subpath: `area('/employees/123')`. */
  area: (suffix: string) => string;
  /** Dashboard landing — `/manager/dashboard` vs `/admin`. */
  dashboardPath: string;
  /** Self profile page — `/manager` vs `/admin/me` (engineers: `/me`). */
  profilePath: string;
  /** Own (personal) timesheets list base — `/manager/my-timesheets` vs `/timesheets`. */
  myTimesheetsBase: string;
  /** Tasks list — `/tasks` for engineers, `/admin/tasks` or `/manager/tasks` otherwise. */
  tasksPath: string;
}

export function useAreaPath(): AreaPath {
  const { user } = useAuth();
  const role = user?.role;

  return useMemo(() => {
    const isManager = role === 'manager';
    const isAdmin = role === 'admin';
    const isAccountant = role === 'accountant';
    const base = isManager ? '/manager' : isAccountant ? '/accountant' : '/admin';

    return {
      base,
      area: (suffix: string) =>
        `${base}${suffix.startsWith('/') ? '' : '/'}${suffix}`,
      dashboardPath: isManager ? '/manager/dashboard' : isAccountant ? '/accountant' : '/admin',
      profilePath: isManager ? '/manager' : isAdmin ? '/admin/me' : isAccountant ? '/accountant/profile' : '/me',
      myTimesheetsBase: isManager ? '/manager/my-timesheets' : '/timesheets',
      tasksPath: role === 'user' ? '/tasks' : `${base}/tasks`,
    };
  }, [role]);
}
