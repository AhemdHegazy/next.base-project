import { ReactNode } from 'react';
import { BottomNav } from './BottomNav';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from 'react-router-dom';
import { User } from 'lucide-react';

interface MobileLayoutProps {
  children: ReactNode;
  showHeader?: boolean;
  headerTitle?: string;
}

export function MobileLayout({ children, showHeader = false, headerTitle }: MobileLayoutProps) {
  const { user, profile } = useAuth();

  return (
    <div className="min-h-screen bg-background pb-20 overflow-x-hidden w-full">
      {showHeader && (
        <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-lg border-b border-border/50">
          <div className="flex items-center justify-between px-4 py-3 max-w-lg mx-auto">
            <h1 className="text-xl font-display font-bold">{headerTitle}</h1>
            <Link to={user ? '/profile' : '/auth'} className="flex-shrink-0">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Profile"
                  className="w-9 h-9 rounded-full object-cover border-2 border-border"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center border-2 border-border">
                  {user ? (
                    <span className="text-sm font-bold text-primary">
                      {profile?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || 'U'}
                    </span>
                  ) : (
                    <User className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
              )}
            </Link>
          </div>
        </header>
      )}
      <main className="max-w-lg mx-auto w-full overflow-x-hidden">{children}</main>
      <BottomNav />
    </div>
  );
}