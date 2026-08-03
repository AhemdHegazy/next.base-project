import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { AchievementProvider } from '@/contexts/AchievementContext';
import { getCurrentUser } from '@/services/authService';
import { Loader2 } from 'lucide-react';

interface StudentRouteGuardProps {
  children: ReactNode;
}

export function StudentRouteGuard({ children }: StudentRouteGuardProps) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [isStudent, setIsStudent] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkStudentRole = async () => {
      if (!user) {
        setChecking(false);
        return;
      }

      try {
        const { user: currentUser, error } = await getCurrentUser();

        if (error || !currentUser) {
          setIsStudent(false);
          return;
        }

        setIsStudent(currentUser.role === 'student');
      } catch (error) {
        console.error('Error checking student role:', error);
        setIsStudent(false);
      } finally {
        setChecking(false);
      }
    };

    if (!authLoading) {
      checkStudentRole();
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
    navigate('/login', { replace: true });
    return null;
  }

  // Not a student
  if (!isStudent) {
    navigate('/login', { replace: true });
    return null;
  }

  // Verified student: wrap the page (and its StudentLayout header/sidebar) in the
  // achievement status so every student surface reads one passport/badge source of
  // truth. Mounted here — never for admin/manager/teacher — so it only fetches for
  // students. Not in AuthProvider (that spans all roles).
  return (
    <AchievementProvider>
      {children}
    </AchievementProvider>
  );
}
