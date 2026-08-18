import { ElementType, ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  Bell,
  UserCircle,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Map,
  Route,
  MessageCircle,
  Library,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { UserMenu } from '@/components/shared/UserMenu';
import { NotificationBell } from '@/components/shared/NotificationBell';
import { ChatButton } from '@/components/chat/ChatButton';
import { LogoutConfirmDialog } from '@/components/shared/LogoutConfirmDialog';
import { TourReplayButton } from '@/components/onboarding/TourReplayButton';
import { SidebarShell } from '@/components/layout/SidebarShell';
import { useSidebarShell } from '@/hooks/use-sidebar-shell';
import { SEO } from '@/components/SEO';

interface TeacherLayoutProps {
  children: ReactNode;
  title?: string;
}

type NavItem = { icon: ElementType; label: string; path: string; tour?: string };

const topNavItems: NavItem[] = [
  { icon: LayoutDashboard, label: 'الرئيسية', path: '/teacher', tour: 'nav-home' },
];

const navSections: { label: string; items: NavItem[] }[] = [
  { label: 'المتابعة', items: [
    { icon: Users,     label: 'الطلاب',   path: '/teacher/students', tour: 'nav-students' },
    { icon: Map,       label: 'الرحلة',   path: '/teacher/journey', tour: 'nav-journey' },
    { icon: Route,     label: 'معاينة الرحلة', path: '/teacher/roadmap', tour: 'nav-roadmap' },
    { icon: Library,   label: 'المادة الإثرائية', path: '/teacher/workshops', tour: 'nav-workshops' },
    { icon: BookOpen,  label: 'دليل الاستخدام', path: '/docs', tour: 'nav-docs' },
    { icon: MessageCircle, label: 'المحادثات', path: '/teacher/messages', tour: 'nav-messages' },
    { icon: BarChart3, label: 'التقارير', path: '/teacher/reports', tour: 'nav-reports' },
  ]},
  { label: 'الحساب', items: [
    { icon: Bell,       label: 'الإشعارات',    path: '/teacher/notifications', tour: 'nav-notifications' },
    { icon: UserCircle, label: 'الملف الشخصي', path: '/teacher/profile', tour: 'nav-profile' },
  ]},
];

function SidebarNav({ collapsed, onNavigate, onLogoutRequest }: {
  collapsed?: boolean;
  onNavigate?: () => void;
  onLogoutRequest: () => void;
}) {
  const location = useLocation();
  const navigate  = useNavigate();

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  return (
    <div dir="rtl" className="flex flex-col h-full bg-card border-l border-border">
      <div className={cn(
        'flex items-center border-b border-border',
        collapsed ? 'h-16 justify-center px-2' : 'h-16 px-6'
      )}>
        {collapsed ? (
          <img src="/branding/fav.png" alt="FS" className="h-8 w-8 object-contain" />
        ) : (
          <>
            <img src="/branding/logo.png"   alt="Future Skills" className="h-16 object-contain dark:hidden" />
            <img src="/branding/logo-w.png" alt="Future Skills" className="h-16 object-contain hidden dark:block" />
          </>
        )}
      </div>

      <ScrollArea className="flex-1 py-4">
        <nav className={cn('space-y-1', collapsed ? 'px-2' : 'px-3')}>
          {(() => {
            const renderItem = (item: NavItem) => {
              const isActive =
                location.pathname === item.path ||
                (item.path !== '/teacher' && location.pathname.startsWith(item.path));
              return (
                <button
                  key={item.path}
                  data-tour={item.tour}
                  onClick={() => handleNavigate(item.path)}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'w-full flex flex-row-reverse items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200',
                    collapsed ? 'justify-center p-3' : 'px-3 py-2.5',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <item.icon className="h-5 w-5 flex-shrink-0" />
                  {!collapsed && <span className="flex-1 text-right">{item.label}</span>}
                </button>
              );
            };

            const renderSection = (label: string, items: NavItem[]) => (
              <div key={label} className="pt-3 first:pt-0 space-y-1">
                {collapsed ? (
                  <div className="mx-2 mb-1 border-t border-border/60" />
                ) : (
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground/70 text-right">
                    {label}
                  </p>
                )}
                {items.map(renderItem)}
              </div>
            );

            return (
              <>
                {topNavItems.map(renderItem)}
                {navSections.map((s) => renderSection(s.label, s.items))}
              </>
            );
          })()}
        </nav>
      </ScrollArea>

      <div className={cn('border-t border-border', collapsed ? 'p-1' : 'px-3 py-2')}>
        <button
          onClick={onLogoutRequest}
          title={collapsed ? 'تسجيل الخروج' : undefined}
          className={cn(
            'w-full flex flex-row-reverse items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200 text-muted-foreground hover:text-destructive hover:bg-destructive/10',
            collapsed ? 'justify-center p-3' : 'px-3 py-2.5'
          )}
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          {!collapsed && <span className="flex-1 text-right">تسجيل الخروج</span>}
        </button>
      </div>
    </div>
  );
}

export function TeacherLayout({ children, title }: TeacherLayoutProps) {
  const { collapsed, drawerOpen, toggle, closeDrawer } = useSidebarShell();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutLoading, setLogoutLoading]       = useState(false);
  const { signOut } = useAuth();

  const handleLogout = async () => {
    setLogoutLoading(true);
    try { await signOut(); } finally { setLogoutLoading(false); setLogoutDialogOpen(false); }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 flex" data-role="teacher">
      <SEO title={title} />

      <SidebarShell
        collapsed={collapsed}
        drawerOpen={drawerOpen}
        onCloseDrawer={closeDrawer}
        nav={({ collapsed: railCollapsed, onNavigate }) => (
          <SidebarNav
            collapsed={railCollapsed}
            onNavigate={onNavigate}
            onLogoutRequest={() => { onNavigate?.(); setLogoutDialogOpen(true); }}
          />
        )}
      />

      {/* Main Content */}
      <div className={cn(
        'flex-1 flex flex-col min-h-screen transition-all duration-300 w-full min-w-0 overflow-x-hidden',
        collapsed ? 'lg:mr-16' : 'lg:mr-64'
      )}>
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full">
          <div className="flex items-center justify-between gap-2 h-16 px-3 sm:px-4 lg:px-6 w-full min-w-0">
            {/* RIGHT in RTL — sidebar toggle */}
            <Button
              data-tour="tour-sidebar-toggle"
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={drawerOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={drawerOpen}
              className="h-10 w-10 shrink-0"
            >
              {collapsed
                ? <ChevronLeft className="h-5 w-5" />
                : <ChevronRight className="h-5 w-5" />}
            </Button>

            {/* LEFT in RTL — user identity. The tour replay is the one secondary
                control that folds away on a phone, so the identity block and the
                bell always keep their room. */}
            <div className="flex items-center gap-0.5 sm:gap-1.5 min-w-0">
              <span className="hidden sm:inline-flex">
                <TourReplayButton />
              </span>
              <span data-tour="tour-theme" className="inline-flex shrink-0">
                <ThemeToggle />
              </span>
              <span data-tour="tour-chat" className="inline-flex shrink-0">
                <ChatButton />
              </span>
              <span data-tour="tour-notifications" className="inline-flex shrink-0">
                <NotificationBell />
              </span>
              <span data-tour="tour-user-menu" className="inline-flex min-w-0">
                <UserMenu onLogoutRequest={() => setLogoutDialogOpen(true)} />
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-6 w-full min-w-0 overflow-x-hidden">
          <div className="max-w-7xl mx-auto w-full min-w-0">
            {title && (
              <div className="mb-4 sm:mb-6">
                <h1 className="text-xl sm:text-2xl font-bold text-foreground text-right">{title}</h1>
              </div>
            )}
            {children}
          </div>
        </main>

        <footer className="border-t border-border py-5  px-6">
          <p className="text-xs text-muted-foreground pt-2text-center">
          © {new Date().getFullYear()} جميع الحقوق محفوظة. لرحلة المعرفة بمهارات المستقبل
          </p>
        </footer>
      </div>

      <LogoutConfirmDialog
        open={logoutDialogOpen}
        onClose={() => setLogoutDialogOpen(false)}
        onConfirm={handleLogout}
        loading={logoutLoading}
      />
    </div>
  );
}
