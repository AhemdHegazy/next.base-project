/**
 * Role-based route guard for the RegD ERP.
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
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export type AllowedRole = 'admin' | 'manager' | 'user';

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

  // Authenticated but the role isn't on the allow-list — send them to
  // their safe landing page. /me works for every role: admins and
  // managers can navigate back into /admin from there.
  const role = user.role as AllowedRole | undefined;
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/me" replace />;
  }

  return <>{children}</>;
}
