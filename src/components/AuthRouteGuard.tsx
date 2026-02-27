/**
 * Auth Route Guard
 * 
 * Ensures /auth is only accessible to guests (non-authenticated users).
 * Authenticated users are redirected based on their role.
 * 
 * Rules:
 * - Guests → allow access to /auth
 * - Authenticated admins → redirect to /admin
 * - Authenticated users → redirect to /admin (default protected area)
 */

import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

interface AuthRouteGuardProps {
  children: React.ReactNode;
}

export function AuthRouteGuard({ children }: AuthRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();

  // Show loading while auth session is loading
  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // If not authenticated, allow access to auth page
  if (!user) {
    return <>{children}</>;
  }

  // ROLE-BASED ROUTING
  if (user.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  // Regular users - redirect to admin (default protected area)
  if (user.role === 'user') {
    return <Navigate to="/admin" replace />;
  }

  // Fallback - redirect to admin
  return <Navigate to="/admin" replace />;
}
