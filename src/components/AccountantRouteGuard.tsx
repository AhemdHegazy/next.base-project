/**
 * Route guard for the accountant shell.
 *
 * Mirrors AdminRouteGuard but for the accountant role. Lives at its own
 * path because the bounce destination differs:
 *
 *   - Not authenticated   → /auth (unified login screen)
 *   - Wrong role          → /                  (public landing — admins
 *                                                and managers have their
 *                                                own shells; engineers
 *                                                land at /me)
 *   - Authenticated + accountant → render children
 */

import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface AccountantRouteGuardProps {
  children: ReactNode;
}

export function AccountantRouteGuard({ children }: AccountantRouteGuardProps) {
  const { user, loading } = useAuth();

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

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (user.role !== 'accountant') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
