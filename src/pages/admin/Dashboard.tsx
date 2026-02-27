import { useEffect, useState } from 'react';
import { Users, TrendingUp, Activity, UserCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { getDashboardStats, type DashboardStats } from '@/services/adminGateway';

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const dashboardStats = await getDashboardStats();
        setStats(dashboardStats);
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  const statCards = [
    { 
      title: 'Total Users', 
      value: stats?.totalUsers, 
      icon: Users, 
      color: 'text-info',
      bgColor: 'bg-info/10'
    },
    { 
      title: 'Total Admins', 
      value: stats?.totalAdmins, 
      icon: UserCircle, 
      color: 'text-primary',
      bgColor: 'bg-primary/10'
    },
    { 
      title: 'Users Today', 
      value: stats?.usersToday, 
      icon: TrendingUp, 
      color: 'text-success',
      bgColor: 'bg-success/10'
    },
    { 
      title: 'Users This Week', 
      value: stats?.usersThisWeek, 
      icon: Activity, 
      color: 'text-warning',
      bgColor: 'bg-warning/10'
    },
  ];

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
          {statCards.map((stat) => (
            <Card key={stat.title} className="relative overflow-hidden w-full">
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
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <div className="space-y-1">
                    <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                    {stat.badge && (
                      <p className="text-xs text-warning font-medium">{stat.badge}</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Quick Actions */}
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-base">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3 w-full">
            <a 
              href="/admin/users" 
              className="p-4 rounded-lg bg-info/10 hover:bg-info/20 transition-colors text-center"
            >
              <Users className="h-6 w-6 mx-auto mb-2 text-info" />
              <p className="text-sm font-medium text-foreground">Manage Users</p>
            </a>
            <a 
              href="/admin/admin-users" 
              className="p-4 rounded-lg bg-primary/10 hover:bg-primary/20 transition-colors text-center"
            >
              <UserCircle className="h-6 w-6 mx-auto mb-2 text-primary" />
              <p className="text-sm font-medium text-foreground">Manage Admins</p>
            </a>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
