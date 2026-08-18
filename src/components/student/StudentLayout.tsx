import { ElementType, ReactNode, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  LayoutDashboard,
  Map,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Library,
  BookOpen,
  BadgeCheck,
  Trophy,
  MessageCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/contexts/AuthContext';
import { useAchievement } from '@/contexts/AchievementContext';
import { cn } from '@/lib/utils';
import { identityThemeClass, studentRoleLabel } from '@/lib/identity-theme';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { UserMenu } from '@/components/shared/UserMenu';
import { NotificationBell } from '@/components/shared/NotificationBell';
import { ChatButton } from '@/components/chat/ChatButton';
import { LogoutConfirmDialog } from '@/components/shared/LogoutConfirmDialog';
import { TourReplayButton } from '@/components/onboarding/TourReplayButton';
import { CelebrationHost } from '@/components/student/CelebrationHost';
import { SidebarShell } from '@/components/layout/SidebarShell';
import { useSidebarShell } from '@/hooks/use-sidebar-shell';
import { SEO } from '@/components/SEO';

interface StudentLayoutProps {
  children: ReactNode;
  title?: string;
  hideTitle?: boolean;
  flush?: boolean;
}

type NavItem = { icon: ElementType; label: string; path: string; tour?: string };

const topNavItems: NavItem[] = [
  { icon: LayoutDashboard, label: 'الرئيسية', path: '/dashboard', tour: 'nav-home' },
];

const navSections: { label: string; items: NavItem[] }[] = [
  { label: 'رحلتي', items: [
    { icon: Map, label: 'الرحلة', path: '/journey', tour: 'nav-journey' },
    { icon: Trophy, label: 'الاحتفاءات', path: '/achievements', tour: 'nav-achievements' },
    { icon: MessageCircle, label: 'المحادثات', path: '/messages', tour: 'nav-messages' },
  ]},
  { label: 'المرفقات المساندة', items: [
    { icon: Library, label: 'المادة الإثرائية', path: '/workshops', tour: 'nav-workshops' },
    { icon: BookOpen, label: 'دليل الاستخدام', path: '/docs', tour: 'nav-docs' },
  ]},
];

function SidebarNav({ collapsed, onNavigate, onLogoutRequest, themeClass }: {
  collapsed?: boolean;
  onNavigate?: () => void;
  onLogoutRequest: () => void;
  /** Animated identity theme for passport/badge holders (empty for plain students). */
  themeClass?: string;
}) {
  const location = useLocation();
  const navigate  = useNavigate();

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  return (
    <div dir="rtl" className={cn('flex flex-col h-full bg-card border-l border-border', themeClass)}>
      {/* Logo */}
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

      {/* Nav Items */}
      <ScrollArea className="flex-1 py-4">
        <nav className={cn('space-y-1', collapsed ? 'px-2' : 'px-3')}>
          {(() => {
            const renderItem = (item: NavItem) => {
              const isJourneyContext =
                location.pathname.startsWith('/journey') ||
                location.pathname.startsWith('/assessment');
              const isActive =
                location.pathname === item.path ||
                (item.path === '/journey' && isJourneyContext) ||
                (item.path !== '/dashboard' && item.path !== '/journey' && location.pathname.startsWith(item.path));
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

      {/* Sign Out */}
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

export function StudentLayout({ children, title, hideTitle, flush }: StudentLayoutProps) {
  const { collapsed, drawerOpen, toggle, closeDrawer } = useSidebarShell();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutLoading, setLogoutLoading]       = useState(false);
  const { signOut } = useAuth();
  const navigate = useNavigate();

  // Identity from the shared achievement status (no new fetch). Derived from the
  // flags — not the acknowledged celebration_level — so the label/theme/thumbnails
  // appear the moment the artifact is issued, before the celebration is dismissed.
  const { hasPassport, hasBadge, coverImageUrl, badgeUrl } = useAchievement();
  const level = hasBadge ? 2 : hasPassport ? 1 : 0;
  const themeClass = identityThemeClass(level);
  const achievementsHref = '/achievements';

  const handleLogout = async () => {
    setLogoutLoading(true);
    try { await signOut(); } finally { setLogoutLoading(false); setLogoutDialogOpen(false); }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 flex" data-role="student">
      <SEO title={title} />

      {/* Fires whatever passport/badge celebration the server gate still owes, on
          whichever student page mounts first. Server-gated ⇒ once, cross-device. */}
      <CelebrationHost />


      <SidebarShell
        collapsed={collapsed}
        drawerOpen={drawerOpen}
        onCloseDrawer={closeDrawer}
        nav={({ collapsed: railCollapsed, onNavigate }) => (
          <SidebarNav
            collapsed={railCollapsed}
            onNavigate={onNavigate}
            onLogoutRequest={() => { onNavigate?.(); setLogoutDialogOpen(true); }}
            themeClass={themeClass}
          />
        )}
      />

      {/* Main Content */}
      <div className={cn(
        'flex-1 flex flex-col min-h-screen transition-all duration-300 w-full min-w-0 overflow-x-hidden',
        collapsed ? 'lg:mr-16' : 'lg:mr-64'
      )}>
        {/* Header */}
        <header className={cn('sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full', themeClass)}>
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

            {/* LEFT in RTL — user identity.
                This row carries the most controls of any role (tour, theme, bell,
                passport, badge, account), so the two purely-decorative ones — the
                tour replay and the earned-artifact thumbnails — fold away below
                `sm`. Both remain reachable: the tour from the dashboard, the
                artifacts from الاحتفاءات in the nav. */}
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

              {/* Earned artifacts — the passport cover and/or the badge image, both
                  when both are held. Clicking routes to the الاحتفاءات page (C4). */}
              {(hasPassport || hasBadge) && (
                <TooltipProvider delayDuration={200}>
                  {hasPassport && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => navigate(achievementsHref)}
                          aria-label="جواز المعرفة"
                          className="hidden sm:flex h-8 w-8 shrink-0 rounded-md overflow-hidden border shadow-sm items-center justify-center bg-muted"
                        >
                          {coverImageUrl
                            ? <img src={coverImageUrl} alt="جواز المعرفة" className="h-full w-full object-cover" />
                            : <BadgeCheck className="h-4 w-4 text-primary" />}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>جواز المعرفة</TooltipContent>
                    </Tooltip>
                  )}
                  {hasBadge && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => navigate(achievementsHref)}
                          aria-label="شارة المعرفة بمهارات المستقبل"
                          className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-md overflow-hidden border shadow-sm bg-amber-50"
                        >
                          {badgeUrl
                            ? <img src={badgeUrl} alt="شارة المعرفة بمهارات المستقبل" className="h-full w-full object-cover" />
                            : <Award className="h-4 w-4 text-amber-600" />}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>شارة المعرفة بمهارات المستقبل</TooltipContent>
                    </Tooltip>
                  )}
                </TooltipProvider>
              )}

              <span data-tour="tour-user-menu" className="inline-flex min-w-0">
                <UserMenu onLogoutRequest={() => setLogoutDialogOpen(true)} titleOverride={studentRoleLabel(level)} />
              </span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className={cn('flex-1 w-full min-w-0 overflow-x-hidden', !flush && 'p-3 sm:p-4 lg:p-6')}>
          {flush ? (
            children
          ) : (
            <div className="max-w-7xl mx-auto w-full min-w-0">
              {title && !hideTitle && (
                <div className="mb-4 sm:mb-6">
                  <h1 className="text-xl sm:text-2xl font-bold text-foreground text-right">{title}</h1>
                </div>
              )}
              {children}
            </div>
          )}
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
