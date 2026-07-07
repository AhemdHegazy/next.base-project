import { useEffect, useState } from 'react';
import {
  Users, TrendingUp, Activity, UserCircle, MapPin, Map, Building2,
  BookOpen, Briefcase, GraduationCap, ClipboardList, Zap, BarChart2,
  FileText, Shield,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { getDashboardStats, type DashboardStats } from '@/services/adminGateway';

interface Overview {
  areas: number;
  departments: number;
  schools: number;
  managers: number;
  teachers: number;
  students: number;
}

const quickActions = [
  { href: '/admin/areas',       label: 'المناطق',      icon: MapPin,        color: 'text-emerald-600',  bg: 'bg-emerald-50 dark:bg-emerald-900/20',  hover: 'hover:bg-emerald-100 dark:hover:bg-emerald-900/40' },
  { href: '/admin/districts',   label: 'الأحياء',    icon: Map,           color: 'text-teal-600',     bg: 'bg-teal-50 dark:bg-teal-900/20',        hover: 'hover:bg-teal-100 dark:hover:bg-teal-900/40' },
  { href: '/admin/departments', label: 'الإدارات التعليمية',     icon: Building2,     color: 'text-sky-600',      bg: 'bg-sky-50 dark:bg-sky-900/20',          hover: 'hover:bg-sky-100 dark:hover:bg-sky-900/40' },
  { href: '/admin/schools',     label: 'المدارس',      icon: BookOpen,      color: 'text-blue-600',     bg: 'bg-blue-50 dark:bg-blue-900/20',        hover: 'hover:bg-blue-100 dark:hover:bg-blue-900/40' },
  { href: '/admin/managers',    label: 'المنسقون',     icon: Briefcase,     color: 'text-violet-600',   bg: 'bg-violet-50 dark:bg-violet-900/20',    hover: 'hover:bg-violet-100 dark:hover:bg-violet-900/40' },
  { href: '/admin/teachers',    label: 'الميسرون',     icon: GraduationCap, color: 'text-purple-600',   bg: 'bg-purple-50 dark:bg-purple-900/20',    hover: 'hover:bg-purple-100 dark:hover:bg-purple-900/40' },
  { href: '/admin/students',    label: 'الطلاب',       icon: Users,         color: 'text-pink-600',     bg: 'bg-pink-50 dark:bg-pink-900/20',        hover: 'hover:bg-pink-100 dark:hover:bg-pink-900/40' },
  { href: '/admin/assignments', label: 'المهام',       icon: ClipboardList, color: 'text-rose-600',     bg: 'bg-rose-50 dark:bg-rose-900/20',        hover: 'hover:bg-rose-100 dark:hover:bg-rose-900/40' },
  { href: '/admin/activities',  label: 'الأنشطة',     icon: Zap,           color: 'text-amber-600',    bg: 'bg-amber-50 dark:bg-amber-900/20',      hover: 'hover:bg-amber-100 dark:hover:bg-amber-900/40' },
  { href: '/admin/reports',     label: 'التقارير',    icon: BarChart2,     color: 'text-orange-600',   bg: 'bg-orange-50 dark:bg-orange-900/20',    hover: 'hover:bg-orange-100 dark:hover:bg-orange-900/40' },
  { href: '/admin/logs',        label: 'السجلات',     icon: FileText,      color: 'text-slate-600',    bg: 'bg-slate-50 dark:bg-slate-900/20',      hover: 'hover:bg-slate-100 dark:hover:bg-slate-900/40' },
  { href: '/admin/roles',       label: 'الأدوار',     icon: Shield,        color: 'text-indigo-600',   bg: 'bg-indigo-50 dark:bg-indigo-900/20',    hover: 'hover:bg-indigo-100 dark:hover:bg-indigo-900/40' },
  { href: '/admin/admin-users', label: 'المشرفون',    icon: UserCircle,    color: 'text-primary',      bg: 'bg-primary/10',                          hover: 'hover:bg-primary/20' },
];

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [dashStats, ovRes] = await Promise.all([
          getDashboardStats(),
          adminApi.reports.overview(),
        ]);
        setStats(dashStats);
        const payload = ovRes.data as { data: Overview };
        setOverview(payload.data ?? (ovRes.data as Overview));
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const statCards = [
    { title: 'إجمالي المستخدمين', value: stats?.totalUsers,    icon: Users,      color: 'text-sky-600',    bgColor: 'bg-sky-50 dark:bg-sky-900/20' },
    { title: 'إجمالي المشرفين',  value: stats?.totalAdmins,   icon: UserCircle, color: 'text-violet-600', bgColor: 'bg-violet-50 dark:bg-violet-900/20' },
    { title: 'مستخدمو اليوم',    value: stats?.usersToday,    icon: TrendingUp, color: 'text-emerald-600',bgColor: 'bg-emerald-50 dark:bg-emerald-900/20' },
    { title: 'مستخدمو الأسبوع', value: stats?.usersThisWeek, icon: Activity,   color: 'text-amber-600',  bgColor: 'bg-amber-50 dark:bg-amber-900/20' },
  ];

  const chartData = overview ? [
    { name: 'المنسقون',  value: overview.managers,  fill: '#8b5cf6' },
    { name: 'الميسرون', value: overview.teachers,   fill: '#6366f1' },
    { name: 'الطلاب',   value: overview.students,   fill: '#ec4899' },
  ] : [];

  const infraData = overview ? [
    { name: 'المناطق',  value: overview.areas,       fill: '#10b981' },
    { name: 'الإدارات التعليمية', value: overview.departments, fill: '#0ea5e9' },
    { name: 'المدارس',  value: overview.schools,     fill: '#f59e0b' },
  ] : [];

  return (
    <AdminLayout title="الرئيسية">
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {statCards.map((stat, idx) => (
            <Card key={stat.title} className="relative overflow-hidden w-full admin-card-in" style={{ animationDelay: `${idx * 60}ms` }}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                  <stat.icon className={`h-4 w-4 ${stat.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="admin-shimmer-row h-8 w-20" />
                ) : (
                  <p className="text-2xl font-bold text-foreground">{stat.value ?? '—'}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 admin-page-in" style={{ animationDelay: '120ms' }}>
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-base">توزيع المستخدمين</CardTitle>
            </CardHeader>
            <CardContent>
              {loading || chartData.length === 0 ? (
                <div className="h-48 flex items-center justify-center">
                  <div className="admin-shimmer-row w-full h-36 rounded-lg" />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chartData} barCategoryGap="35%">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} width={40} />
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                      labelStyle={{ color: 'hsl(var(--foreground))' }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-base">البنية التحتية</CardTitle>
            </CardHeader>
            <CardContent>
              {loading || infraData.length === 0 ? (
                <div className="h-48 flex items-center justify-center">
                  <div className="admin-shimmer-row w-full h-36 rounded-lg" />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={infraData} barCategoryGap="35%">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} width={40} />
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                      labelStyle={{ color: 'hsl(var(--foreground))' }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {infraData.map((entry, i) => (
                        <rect key={i} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="w-full admin-page-in" style={{ animationDelay: '200ms' }}>
          <CardHeader>
            <CardTitle className="text-base">إجراءات سريعة</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3">
              {quickActions.map((action, idx) => (
                <a
                  key={action.href}
                  href={action.href}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl ${action.bg} ${action.hover} transition-all duration-150 text-center group admin-card-in`}
                  style={{ animationDelay: `${220 + idx * 30}ms` }}
                >
                  <div className={`p-2 rounded-lg bg-white/60 dark:bg-black/20 group-hover:scale-110 transition-transform duration-150`}>
                    <action.icon className={`h-5 w-5 ${action.color}`} />
                  </div>
                  <p className="text-xs font-medium text-foreground leading-tight">{action.label}</p>
                </a>
              ))}
            </div>
          </CardContent>
        </Card>

      </div>
    </AdminLayout>
  );
}
