import { ReactNode, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  LogOut,
  Menu,
  X,
  ChevronRight,
  Shield,
  ChevronDown,
  Cog
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

interface AdminLayoutProps {
  children: ReactNode;
  title?: string;
}

// Main navigation items
const mainNavItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/admin' },
  { icon: Users, label: 'Users', path: '/admin/users' },
];

// System Settings dropdown items (system-level content management)
const systemSettingsItems = [
  { icon: Shield, label: 'Admins', path: '/admin/admin-users' },
];


// System Settings Dropdown Component
function SystemSettingsDropdown({ 
  location, 
  onNavigate 
}: { 
  location: ReturnType<typeof useLocation>; 
  onNavigate: (path: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  
  // Check if any system settings item is active
  const hasActiveSystemSetting = systemSettingsItems.some(item => 
    location.pathname === item.path || 
    (item.path !== '/admin' && location.pathname.startsWith(item.path))
  );

  // Auto-open if a system settings item is active
  useEffect(() => {
    if (hasActiveSystemSetting) {
      setIsOpen(true);
    }
  }, [hasActiveSystemSetting]);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger
        className={cn(
          'w-full flex items-center justify-between rounded-lg text-sm font-medium transition-all duration-200 px-3 py-2.5',
          hasActiveSystemSetting
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        )}
      >
        <div className="flex items-center gap-3">
          <Cog className="h-5 w-5 flex-shrink-0" />
          <span>System Settings</span>
        </div>
        <ChevronDown className={cn(
          "h-4 w-4 transition-transform duration-200",
          isOpen && "rotate-180"
        )} />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1 space-y-1 pl-8">
        {systemSettingsItems.map((item) => {
          const isActive = location.pathname === item.path || 
            (item.path !== '/admin' && location.pathname.startsWith(item.path));
          
          return (
            <button
              key={item.path}
              onClick={() => onNavigate(item.path)}
              className={cn(
                'w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200 px-3 py-2',
                isActive 
                  ? 'bg-primary/10 text-primary font-medium' 
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className="h-4 w-4 flex-shrink-0" />
              {item.label}
            </button>
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
}

function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="flex flex-col h-full bg-card border-r border-border">
      {/* Logo */}
      <div className={cn(
        "flex items-center border-b border-border",
        collapsed ? "h-16 justify-center px-2" : "h-16 px-6"
      )}>
        {collapsed ? (
          <span className="text-xl font-display font-bold text-primary">Y</span>
        ) : (
          <h1 className="text-xl font-display font-bold">
            BaseProject <span className="text-primary">Admin</span>
          </h1>
        )}
      </div>

      {/* Nav Items */}
      <ScrollArea className="flex-1 py-4">
        <nav className={cn("space-y-1", collapsed ? "px-2" : "px-3")}>
          {/* Main Navigation Items */}
          {mainNavItems.map((item) => {
            const isActive = location.pathname === item.path || 
              (item.path !== '/admin' && location.pathname.startsWith(item.path));
            
            return (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200',
                  collapsed ? 'justify-center p-3' : 'px-3 py-2.5',
                  isActive 
                    ? 'bg-primary text-primary-foreground shadow-sm' 
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <item.icon className="h-5 w-5 flex-shrink-0" />
                {!collapsed && item.label}
              </button>
            );
          })}

          {/* Divider */}
          {!collapsed && <div className="h-px bg-border my-2" />}

          {/* System Settings Dropdown */}
          {collapsed ? (
            // Collapsed: Show as single button (opens first item or shows tooltip)
            <button
              onClick={() => handleNavigate(systemSettingsItems[0].path)}
              title="System Settings"
              className="w-full flex items-center justify-center p-3 rounded-lg text-sm font-medium transition-all duration-200 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Cog className="h-5 w-5 flex-shrink-0" />
            </button>
          ) : (
            <SystemSettingsDropdown 
              location={location} 
              onNavigate={handleNavigate}
            />
          )}
        </nav>
      </ScrollArea>

      {/* Sign Out */}
      <div className={cn("border-t border-border", collapsed ? "p-2" : "p-4")}>
        <Button
          variant="ghost"
          className={cn(
            "w-full text-muted-foreground hover:text-destructive hover:bg-destructive/10",
            collapsed ? "justify-center p-3" : "justify-start gap-3"
          )}
          onClick={handleSignOut}
          title={collapsed ? "Sign Out" : undefined}
        >
          <LogOut className="h-5 w-5" />
          {!collapsed && "Sign Out"}
        </Button>
      </div>
    </div>
  );
}

export function AdminLayout({ children, title }: AdminLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Generate breadcrumbs from path
  const pathSegments = location.pathname.split('/').filter(Boolean);
  const breadcrumbs = pathSegments.map((segment, index) => ({
    label: segment.charAt(0).toUpperCase() + segment.slice(1),
    path: '/' + pathSegments.slice(0, index + 1).join('/'),
    isLast: index === pathSegments.length - 1
  }));

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Desktop Sidebar */}
      <aside 
        className={cn(
          "hidden lg:flex flex-col fixed h-full z-40 transition-all duration-300",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
        {/* Collapse Toggle */}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="absolute -right-3 top-20 w-6 h-6 bg-card border border-border rounded-full flex items-center justify-center shadow-sm hover:bg-muted transition-colors"
        >
          <ChevronRight className={cn(
            "h-3 w-3 text-muted-foreground transition-transform",
            sidebarCollapsed ? "" : "rotate-180"
          )} />
        </button>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-40"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside 
        className={cn(
          "lg:hidden fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <SidebarNav onNavigate={() => setMobileMenuOpen(false)} />
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="absolute top-4 right-4 p-2 hover:bg-muted rounded-lg"
        >
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </aside>

      {/* Main Content */}
      <div className={cn(
        "flex-1 flex flex-col min-h-screen transition-all duration-300 w-full overflow-x-hidden",
        sidebarCollapsed ? "lg:ml-16" : "lg:ml-64"
      )}>
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full">
          <div className="flex items-center justify-between h-16 px-4 lg:px-6 w-full max-w-full">
            <div className="flex items-center gap-4">
              {/* Mobile Menu Toggle */}
              <Button 
                variant="ghost" 
                size="icon" 
                className="lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </Button>
              
              {/* Breadcrumbs */}
              <nav className="hidden sm:flex items-center gap-1 text-sm">
                {breadcrumbs.map((crumb, index) => (
                  <div key={crumb.path} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    {crumb.isLast ? (
                      <span className="font-medium text-foreground">
                        {crumb.label}
                      </span>
                    ) : (
                      <button
                        onClick={() => navigate(crumb.path)}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {crumb.label}
                      </button>
                    )}
                  </div>
                ))}
              </nav>

              {/* Mobile Title */}
              {title && (
                <h1 className="sm:hidden text-lg font-display font-semibold text-foreground">
                  {title}
                </h1>
              )}
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:block">
                Admin Panel
              </span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 w-full overflow-x-hidden">
          <div className="max-w-7xl mx-auto w-full">
            {title && (
              <div className="mb-6 hidden sm:block">
                <h1 className="text-2xl font-display font-bold text-foreground">{title}</h1>
              </div>
            )}
            {children}
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-border py-4 px-6">
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} BaseProject Admin. All rights reserved.
          </p>
        </footer>
      </div>
    </div>
  );
}
