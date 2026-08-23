/**
 * Auth Route Guard
 *
 * Wraps the public `/auth` page so it's only accessible to guests.
 * Already-authenticated users are routed to the right landing page
 * based on their role:
 *
 *  - admin   → /admin   (the admin layout with the full sidebar)
 *  - manager → /manager (the manager area + sidebar)
 *  - user (engineer) → /me    (the engineer's read-only profile page)
 *
 * The pre-Rigid-ERP version of this guard sent every authenticated
 * user to /admin regardless of role, which caused engineers to enter
 * an infinite redirect loop with `AdminRouteGuard`. Don't go back.
 */

import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface AuthRouteGuardProps {
  children: React.ReactNode;
}

export function AuthRouteGuard({ children }: AuthRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <>{children}</>;
  }

  if (user.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  if (user.role === 'manager') {
    return <Navigate to="/manager" replace />;
  }

  if (user.role === 'accountant') {
    return <Navigate to="/accountant" replace />;
  }

  // Engineers (`user` role) and any unknown role land on the
  // self-service profile.
  return <Navigate to="/me" replace />;
}
