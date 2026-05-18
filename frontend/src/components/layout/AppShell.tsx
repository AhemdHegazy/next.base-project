import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, MapPin, Building2, School, Users, UserCheck,
  GraduationCap, Link2, Activity, BarChart3, LogOut, Menu, X,
} from 'lucide-react'
import { useAuthStore, type Role } from '@/stores/auth'
import { authApi } from '@/api/auth'
import LangToggle from '@/components/shared/LangToggle'
import { Button } from '@/components/ui/button'

interface NavItem {
  key: string
  href: string
  icon: React.ElementType
}

const NAV_ITEMS: Record<Role, NavItem[]> = {
  admin: [
    { key: 'nav.dashboard',   href: '/admin',            icon: LayoutDashboard },
    { key: 'nav.areas',       href: '/admin/areas',       icon: MapPin },
    { key: 'nav.departments', href: '/admin/departments', icon: Building2 },
    { key: 'nav.schools',     href: '/admin/schools',     icon: School },
    { key: 'nav.managers',    href: '/admin/managers',    icon: UserCheck },
    { key: 'nav.teachers',    href: '/admin/teachers',    icon: Users },
    { key: 'nav.students',    href: '/admin/students',    icon: GraduationCap },
    { key: 'nav.assignments', href: '/admin/assignments', icon: Link2 },
    { key: 'nav.activities',  href: '/admin/activities',  icon: Activity },
    { key: 'nav.reports',     href: '/admin/reports',     icon: BarChart3 },
  ],
  manager: [
    { key: 'nav.dashboard',   href: '/manager',              icon: LayoutDashboard },
    { key: 'nav.departments', href: '/manager/departments',  icon: Building2 },
    { key: 'nav.schools',     href: '/manager/schools',      icon: School },
    { key: 'nav.teachers',    href: '/manager/teachers',     icon: Users },
    { key: 'nav.students',    href: '/manager/students',     icon: GraduationCap },
    { key: 'nav.reports',     href: '/manager/reports',      icon: BarChart3 },
  ],
  teacher: [
    { key: 'nav.dashboard',   href: '/teacher',         icon: LayoutDashboard },
    { key: 'nav.myStudents',  href: '/teacher/students', icon: GraduationCap },
    { key: 'nav.journey',     href: '/teacher/journey',  icon: Activity },
    { key: 'nav.reports',     href: '/teacher/reports',  icon: BarChart3 },
  ],
  student: [
    { key: 'nav.dashboard',  href: '/student',         icon: LayoutDashboard },
    { key: 'nav.journey',    href: '/student/journey', icon: Activity },
    { key: 'nav.grades',     href: '/student/grades',  icon: BarChart3 },
    { key: 'nav.myTeacher',  href: '/student/teacher', icon: Users },
  ],
}

export default function AppShell() {
  const { t } = useTranslation()
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const role = user?.role ?? 'student'
  const items = NAV_ITEMS[role]

  const handleLogout = async () => {
    try { await authApi.logout() } catch { /* ignore */ }
    clearAuth()
    navigate('/login', { replace: true })
  }

  const Sidebar = (
    <aside className="flex flex-col h-full bg-primary text-primary-foreground w-64 min-w-[256px]">
      <div className="flex items-center gap-2 p-4 border-b border-primary-foreground/20">
        <img src="/branding/logo-w.png" alt="" className="h-8 object-contain" />
      </div>
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.href}
            to={item.href}
            end={item.href.split('/').length === 2}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-primary-foreground/20 font-semibold'
                  : 'hover:bg-primary-foreground/10'
              }`
            }
            onClick={() => setSidebarOpen(false)}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {t(item.key)}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-primary-foreground/20">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 text-sm rounded-lg hover:bg-primary-foreground/10 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          {t('auth.logout')}
        </button>
      </div>
    </aside>
  )

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <div className="hidden md:flex">{Sidebar}</div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute start-0 top-0 h-full z-50">{Sidebar}</div>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Topbar */}
        <header className="h-14 border-b flex items-center justify-between px-4 bg-background shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          <div className="hidden md:block" />
          <div className="flex items-center gap-3">
            <LangToggle />
            <span className="text-sm text-muted-foreground">{user?.name}</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
