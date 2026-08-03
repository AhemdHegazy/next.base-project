import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser } from '@/services/authService';
import { Loader2 } from 'lucide-react';

interface ManagerRouteGuardProps {
  children: ReactNode;
}

export function ManagerRouteGuard({ children }: ManagerRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [isManager, setIsManager] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkManagerRole = async () => {
      if (!user) {
        setChecking(false);
        return;
      }

      try {
        const { user: currentUser, error } = await getCurrentUser();

        if (error || !currentUser) {
          setIsManager(false);
          return;
        }

        const userRole = (currentUser as any).role as string;
        setIsManager(userRole === 'manager');
      } catch (error) {
        console.error('Error checking manager role:', error);
        setIsManager(false);
      } finally {
        setChecking(false);
      }
    };

    if (!authLoading) {
      checkManagerRole();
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
    navigate('/manager/login', { replace: true });
    return null;
  }

  // Not a manager
  if (!isManager) {
    navigate('/manager/login', { replace: true });
    return null;
  }

  return <>{children}</>;
}
