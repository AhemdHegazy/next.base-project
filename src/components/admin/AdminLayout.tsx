import React, { ReactNode, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Shield,
  MapPin,
  Building2,
  School,
  BarChart3,
  GraduationCap,
  Briefcase,
  MapPinned,
  ScrollText,
  KeyRound,
  ClipboardCheck,
  Tag,
  TrendingUp,
  Lightbulb,
  Map,
  ClipboardList,
  Library,
  Compass,
  Shapes,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { UserMenu } from '@/components/shared/UserMenu';
import { NotificationBell } from '@/components/shared/NotificationBell';
import { LogoutConfirmDialog } from '@/components/shared/LogoutConfirmDialog';
import { SEO } from '@/components/SEO';

interface AdminLayoutProps {
  children: ReactNode;
  title?: string;
}

const topNavItems = [
  { icon: LayoutDashboard, label: 'الرئيسية', path: '/admin' },
];

const geoItems = [
  { icon: MapPin,    label: 'المناطق', path: '/admin/areas' },
  { icon: MapPinned, label: 'الأحياء', path: '/admin/districts' },
];

const midNavItems = [
  { icon: Building2, label: 'الإدارات التعليمية', path: '/admin/departments' },
  { icon: School,    label: 'المدارس',             path: '/admin/schools' },
];

const usersItems = [
  { icon: Briefcase,    label: 'المنسقون', path: '/admin/managers' },
  { icon: GraduationCap, label: 'الميسرون', path: '/admin/teachers' },
  { icon: Users,         label: 'الطلاب',   path: '/admin/students' },
];

const bottomNavItems = [
  { icon: BarChart3,     label: 'التقارير',  path: '/admin/reports' },
  { icon: FileText,      label: 'روابط التقارير', path: '/admin/report-links' },
  { icon: ScrollText,    label: 'السجلات',   path: '/admin/logs' },
];

const systemSettingsItems = [
  { icon: Shield,   label: 'المشرفون',   path: '/admin/admin-users' },
  { icon: KeyRound, label: 'الصلاحيات',  path: '/admin/roles' },
];

const assessmentSystemItems = [
  { icon: ClipboardCheck, label: 'الاختبارات',  path: '/admin/assessments' },
  { icon: Shapes,         label: 'مجالات المهارات', path: '/admin/categories' },
  { icon: Tag,            label: 'المهارات',    path: '/admin/skills' },
  { icon: Compass,        label: 'المسارات والأدوار', path: '/admin/career-paths' },
  { icon: TrendingUp,     label: 'المستويات',   path: '/admin/levels' },
  { icon: Lightbulb,      label: 'التوصيات',    path: '/admin/recommendations' },
  { icon: ClipboardList,  label: 'خطط المهارات', path: '/admin/skill-plans' },
  { icon: Library,        label: 'الورش',       path: '/admin/workshops' },
];

const journeyItems = [
  { icon: Map,     label: 'الرحلات',       path: '/admin/journeys' },
  { icon: BarChart3, label: 'متابعة الرحلة', path: '/admin/journey-overview' },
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
          {/* Helpers to render nav items and grouped sections */}
          {(() => {
            const renderItem = (item: { icon: React.ElementType; label: string; path: string }) => {
              const isActive =
                location.pathname === item.path ||
                (item.path !== '/admin' && location.pathname.startsWith(item.path));
              return (
                <button
                  key={item.path}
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

            const renderSection = (
              label: string,
              items: { icon: React.ElementType; label: string; path: string }[],
            ) => (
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
                {renderSection('البنية التعليمية', midNavItems)}
                {renderSection('المستخدمون', usersItems)}
                {renderSection('منظومة التقييم', assessmentSystemItems)}
                {renderSection('الرحلات', journeyItems)}
                {renderSection('التقارير والسجلات', bottomNavItems)}
                {renderSection('المعلومات الجغرافية', geoItems)}
                {renderSection('إعدادات النظام', systemSettingsItems)}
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

export function AdminLayout({ children, title }: AdminLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen]     = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutLoading, setLogoutLoading]       = useState(false);
  const { signOut } = useAuth();

  useEffect(() => {
    document.body.dataset.role = 'admin';
    return () => { delete document.body.dataset.role; };
  }, []);

  const handleToggle = () => {
    if (window.innerWidth >= 1024) setSidebarCollapsed(v => !v);
    else setMobileMenuOpen(v => !v);
  };

  const handleLogout = async () => {
    setLogoutLoading(true);
    try { await signOut(); } finally { setLogoutLoading(false); setLogoutDialogOpen(false); }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 flex" data-role="admin">
      <SEO title={title} />

      {/* Desktop Sidebar */}
      <aside className={cn(
        'hidden lg:flex flex-col fixed right-0 top-0 h-full z-40 transition-all duration-300',
        sidebarCollapsed ? 'w-16' : 'w-64'
      )}>
        <SidebarNav
          collapsed={sidebarCollapsed}
          onLogoutRequest={() => setLogoutDialogOpen(true)}
        />
      </aside>

      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-40"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside className={cn(
        'lg:hidden fixed inset-y-0 right-0 w-64 z-50 transform transition-transform duration-300',
        mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
      )}>
        <SidebarNav
          onNavigate={() => setMobileMenuOpen(false)}
          onLogoutRequest={() => { setMobileMenuOpen(false); setLogoutDialogOpen(true); }}
        />
      </aside>

      {/* Main Content */}
      <div className={cn(
        'flex-1 flex flex-col min-h-screen transition-all duration-300 w-full overflow-x-hidden',
        sidebarCollapsed ? 'lg:mr-16' : 'lg:mr-64'
      )}>
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full">
          <div className="flex items-center justify-between h-16 px-4 lg:px-6 w-full">
            {/* RIGHT in RTL — sidebar toggle */}
            <Button variant="ghost" size="icon" onClick={handleToggle} className="h-9 w-9">
              {sidebarCollapsed
                ? <ChevronLeft className="h-5 w-5" />
                : <ChevronRight className="h-5 w-5" />}
            </Button>

            {/* LEFT in RTL — user identity */}
            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <NotificationBell />
              <UserMenu onLogoutRequest={() => setLogoutDialogOpen(true)} />
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 w-full overflow-x-hidden">
          <div className="max-w-7xl mx-auto w-full">
            {title && (
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-foreground text-right">{title}</h1>
              </div>
            )}
            {children}
          </div>
        </main>

        <footer className="border-t border-border py-5  px-6">
          <p className="text-xs text-muted-foreground text-center">
          © {new Date().getFullYear()} جميع الحقوق محفوظة. لرحلة المؤثر المهاري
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
