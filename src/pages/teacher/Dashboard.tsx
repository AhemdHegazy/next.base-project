import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, CheckCircle2, Clock, Star, ArrowLeft } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { teacherApi } from '@/services/teacherApiService';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface StationStat {
  station: number;
  graded: number;
  total_students: number;
  total_activities: number;
}

interface TeacherStats {
  total_students: number;
  graded_students: number;
  pending_students: number;
  avg_score: number | null;
  by_station: StationStat[];
}

const STATION_COLORS = ['#6366f1', '#8b5cf6', '#a78bfa'];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<TeacherStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    teacherApi.stats.get()
      .then((res) => {
        const raw = res.data as { data?: TeacherStats } | TeacherStats;
        setStats(('data' in raw && raw.data) ? raw.data : raw as TeacherStats);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const chartData = stats?.by_station?.map((s) => {
    const maxGrades = (s.total_activities ?? 0) * (s.total_students ?? 0);
    return {
      name: `م ${s.station}`,
      نسبة: maxGrades > 0 ? Math.round((s.graded / maxGrades) * 100) : 0,
    };
  }) ?? [];

  const statCards = [
    {
      label: 'إجمالي الطلاب',
      value: stats?.total_students ?? '—',
      icon: Users,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'تم التقييم',
      value: stats?.graded_students ?? '—',
      icon: CheckCircle2,
      color: 'text-emerald-500',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'في الانتظار',
      value: stats?.pending_students ?? '—',
      icon: Clock,
      color: 'text-amber-500',
      bg: 'bg-amber-500/10',
    },
    {
      label: 'متوسط الدرجات',
      value: stats?.avg_score != null ? stats.avg_score.toFixed(1) : '—',
      icon: Star,
      color: 'text-sky-500',
      bg: 'bg-sky-500/10',
    },
  ];

  return (
    <TeacherLayout title="الرئيسية">
      {/* Welcome */}
      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-2xl">
            مرحباً بعودتك، {user?.name || 'ميسر'}!
          </CardTitle>
          <CardDescription className="text-base">
            أدِر طلابك وتابع رحلتهم التعليمية.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((c) => (
          <Card key={c.label}>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-lg ${c.bg} shrink-0`}>
                  <c.icon className={`h-5 w-5 ${c.color}`} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground leading-tight">{c.label}</p>
                  {loading ? (
                    <Skeleton className="h-7 w-12 mt-1" />
                  ) : (
                    <p className="text-2xl font-bold">{c.value}</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Chart + Quick Links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Progress by station chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">تقدم التقييم لكل محطة</CardTitle>
            <CardDescription>نسبة إكمال التقييمات بالمئة</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex gap-6 h-40 items-end px-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="flex-1" style={{ height: `${30 + i * 20}%` }} />
                ))}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={chartData} barSize={48}>
                  <XAxis dataKey="name" tick={{ fontSize: 13 }} />
                  <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} width={36} />
                  <Tooltip formatter={(v) => [`${v}%`, 'نسبة الإكمال']} />
                  <Bar dataKey="نسبة" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, idx) => (
                      <Cell key={idx} fill={STATION_COLORS[idx % STATION_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Quick links */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">روابط سريعة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => navigate('/teacher/students')}
            >
              <span>قائمة الطلاب</span>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => navigate('/teacher/reports')}
            >
              <span>التقارير</span>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => navigate('/teacher/profile')}
            >
              <span>الملف الشخصي</span>
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>
    </TeacherLayout>
  );
}
