import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser } from '@/services/authService';
import { Loader2 } from 'lucide-react';

interface TeacherRouteGuardProps {
  children: ReactNode;
}

export function TeacherRouteGuard({ children }: TeacherRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [isTeacher, setIsTeacher] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkTeacherRole = async () => {
      if (!user) {
        setChecking(false);
        return;
      }

      try {
        const { user: currentUser, error } = await getCurrentUser();

        if (error || !currentUser) {
          setIsTeacher(false);
          return;
        }

        const userRole = (currentUser as any).role as string;
        setIsTeacher(userRole === 'teacher');
      } catch (error) {
        console.error('Error checking teacher role:', error);
        setIsTeacher(false);
      } finally {
        setChecking(false);
      }
    };

    if (!authLoading) {
      checkTeacherRole();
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
    navigate('/teacher/login', { replace: true });
    return null;
  }

  // Not a teacher
  if (!isTeacher) {
    navigate('/teacher/login', { replace: true });
    return null;
  }

  return <>{children}</>;
}
