import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { usePermission } from '@/hooks/usePermission';
import type { AccessPermissionKey } from '@/types/access';

interface PermissionRouteProps {
  permission: AccessPermissionKey;
  /** Roles that skip the grant check (e.g. managers on the employee directory). */
  skipRoles?: Array<'admin' | 'manager' | 'accountant' | 'user'>;
  children: ReactNode;
}

/**
 * Hide a page when the signed-in user lacks the named Access grant.
 * Redirects to the role home rather than rendering a 403 shell.
 */
export function PermissionRoute({ permission, skipRoles, children }: PermissionRouteProps) {
  const { user } = useAuth();
  const allowed = usePermission(permission);

  if (user && skipRoles?.includes(user.role ?? 'user')) {
    return <>{children}</>;
  }

  if (!allowed) {
    const home =
      user?.role === 'accountant'
        ? '/accountant'
        : user?.role === 'manager'
          ? '/manager/dashboard'
          : '/admin';
    return <Navigate to={home} replace />;
  }

  return <>{children}</>;
}
