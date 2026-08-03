/**
 * PR #9: Migrated to Laravel API - Supabase calls removed.
 */
import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser } from '@/services/authService';
import { Loader2 } from 'lucide-react';

interface AdminRouteGuardProps {
  children: ReactNode;
}

export function AdminRouteGuard({ children }: AdminRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkAdminRole = async () => {
      if (!user) {
        setChecking(false);
        return;
      }

      try {
        // PR #9: Get user role from Laravel /auth/me endpoint
        const { user: currentUser, error } = await getCurrentUser();
        
        if (error || !currentUser) {
          setIsAdmin(false);
          return;
        }

        // Laravel User model has a 'role' field
        const userRole = (currentUser as any).role as string;
        setIsAdmin(userRole === 'admin');
      } catch (error) {
        console.error('Error checking admin role:', error);
        setIsAdmin(false);
      } finally {
        setChecking(false);
      }
    };

    if (!authLoading) {
      checkAdminRole();
    }
  }, [user, authLoading]);

  // Still loading auth or checking role
  if (authLoading || checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground text-sm">جارٍ التحقق من الصلاحية…</p>
        </div>
      </div>
    );
  }

  // Not logged in
  if (!user) {
    navigate('/admin/login', { replace: true });
    return null;
  }

  // Not an admin
  if (!isAdmin) {
    navigate('/', { replace: true });
    return null;
  }

  return <>{children}</>;
}
