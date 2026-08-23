/**
 * Role-based route guard for the Rigid ERP.
 *
 * Despite the legacy "Admin" name, this guard is the single
 * authentication + authorization gate used across the whole app. The
 * `allowedRoles` prop controls who can pass:
 *
 *   <AdminRouteGuard>                                // admin only (default)
 *     <AdminDashboard />
 *   </AdminRouteGuard>
 *
 *   <AdminRouteGuard allowedRoles={['admin', 'manager']}>
 *     <EmployeesListPage />
 *   </AdminRouteGuard>
 *
 *   <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
 *     <MyProfilePage />
 *   </AdminRouteGuard>
 *
 * Behaviour:
 *  - Not authenticated         → /admin/login
 *  - Authenticated but wrong role → /me  (the engineer's safe landing)
 *  - Authenticated + allowed   → render children
 *
 * The "wrong role → /me" rule replaces the old "redirect to /" loop
 * that infinite-looped non-admin users on the root route.
 */

import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export type AllowedRole = 'admin' | 'manager' | 'user';

/**
 * Canonical area per role: managers live under `/manager/*`, admins under
 * `/admin/*`. These map a path from one area to the other so neither role
 * ever lingers on the other's prefix — a safety net for stray links and
 * bookmarks on top of the role-aware links the pages build via
 * `useAreaPath`. The maps are mutually exclusive targets, so there's no
 * redirect loop.
 */
// Registered `/manager/*` routes. An id segment is a uuid/numeric, which
// deliberately excludes the admin-only `new` / `edit` form segments — a
// manager who follows one of those (e.g. "Add employee") has no manager
// equivalent, so they're sent to their home instead of a dead route.
const MANAGER_ID = '[0-9a-fA-F][0-9a-fA-F-]{4,}|\\d+';
const MANAGER_ROUTES: RegExp[] = [
  /^\/manager$/,
  /^\/manager\/me$/,
  /^\/manager\/dashboard$/,
  /^\/manager\/employees$/,
  new RegExp(`^/manager/employees/(${MANAGER_ID})$`),
  /^\/manager\/projects$/,
  /^\/manager\/projects\/new$/,
  new RegExp(`^/manager/projects/(${MANAGER_ID})$`),
  new RegExp(`^/manager/projects/(${MANAGER_ID})/edit$`),
  /^\/manager\/clients$/,
  new RegExp(`^/manager/clients/(${MANAGER_ID})$`),
  /^\/manager\/timesheets$/,
  /^\/manager\/timesheets\/summary$/,
  new RegExp(`^/manager/timesheets/(${MANAGER_ID})/edit$`),
  /^\/manager\/my-timesheets$/,
  new RegExp(`^/manager/my-timesheets/(${MANAGER_ID})/edit$`),
  /^\/manager\/reports\/time-tracking$/,
  /^\/manager\/reports\/invoicing$/,
  /^\/manager\/tasks$/,
  /^\/manager\/leave$/,
  /^\/manager\/leave\/approvals$/,
  /^\/manager\/leave\/calendar$/,
  new RegExp(`^/manager/leave/requests/(${MANAGER_ID})$`),
];

function isManagerRoute(path: string): boolean {
  return MANAGER_ROUTES.some(re => re.test(path));
}

function toManagerPath(path: string): string {
  let candidate = path;
  if (path === '/admin') candidate = '/manager/dashboard';
  else if (path === '/me' || path.startsWith('/me/')) candidate = path.replace(/^\/me/, '/manager/me');
  else if (path === '/timesheets' || path.startsWith('/timesheets/'))
    candidate = path.replace(/^\/timesheets/, '/manager/my-timesheets');
  else if (path.startsWith('/admin')) candidate = path.replace(/^\/admin/, '/manager');

  // Admin-only destinations (Users, settings, new/edit forms, …) have no
  // manager twin — land the manager on their home instead of a dead route.
  return isManagerRoute(candidate) ? candidate : '/manager';
}

function toAdminPath(path: string): string {
  if (path === '/manager' || path === '/manager/dashboard') return '/admin';
  if (path === '/manager/me' || path.startsWith('/manager/me/'))
    return path.replace(/^\/manager\/me/, '/admin/me');
  if (path === '/manager/my-timesheets' || path.startsWith('/manager/my-timesheets'))
    return path.replace(/^\/manager\/my-timesheets/, '/timesheets');
  if (path.startsWith('/manager')) return path.replace(/^\/manager/, '/admin');
  return path;
}

function isAdminAreaPath(path: string): boolean {
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path === '/me' ||
    path.startsWith('/me/') ||
    path === '/timesheets' ||
    path.startsWith('/timesheets/')
  );
}

interface AdminRouteGuardProps {
  children: ReactNode;
  /**
   * Roles that may access the wrapped route. Defaults to `['admin']`
   * to preserve backwards compatibility with the dozen-or-so existing
   * call sites that wrap admin pages.
   */
  allowedRoles?: AllowedRole[];
}

export function AdminRouteGuard({
  children,
  allowedRoles = ['admin'],
}: AdminRouteGuardProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Auth context is still hydrating from the bootstrap query.
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground text-sm">Verifying access…</p>
        </div>
      </div>
    );
  }

  // Not signed in — bounce to the admin login. We don't have a separate
  // engineer login page; the same form handles every role.
  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  const role = user.role as AllowedRole | undefined;
  const path = location.pathname;

  // Canonicalize the URL area to the role's own prefix. A manager must
  // never sit on an `/admin/*` (or `/me` / `/timesheets`) URL, and an
  // admin must never sit on a `/manager/*` URL — even if they followed a
  // stray link or an old bookmark.
  if (role === 'manager' && isAdminAreaPath(path)) {
    return <Navigate to={toManagerPath(path)} replace />;
  }
  if (role === 'admin' && path.startsWith('/manager')) {
    return <Navigate to={toAdminPath(path)} replace />;
  }

  // Authenticated but the role isn't on the allow-list — send them to
  // their safe landing page. /me works for every role: admins and
  // managers can navigate back into their area from there.
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/me" replace />;
  }

  return <>{children}</>;
}
