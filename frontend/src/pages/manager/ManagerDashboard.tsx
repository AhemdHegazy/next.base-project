import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, School, Users, GraduationCap } from 'lucide-react'
import { managerApi } from '@/api/manager'
import { Card, CardContent } from '@/components/ui/card'

function StatCard({ icon: Icon, label, value, color }: {
  icon: React.ElementType; label: string; value?: number; color: string
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-6">
        <div className={`p-3 rounded-lg ${color}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value ?? '—'}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

export default function ManagerDashboard() {
  const { t } = useTranslation()

  const { data } = useQuery({
    queryKey: ['manager-reports-overview'],
    queryFn: () => managerApi.reports.overview().then((r) => r.data.data?.totals),
  })

  const stats = [
    { icon: Building2,    label: t('nav.departments'), value: data?.departments,  color: 'bg-purple-500' },
    { icon: School,       label: t('nav.schools'),     value: data?.schools,      color: 'bg-green-500' },
    { icon: Users,        label: t('nav.teachers'),    value: data?.teachers,     color: 'bg-orange-500' },
    { icon: GraduationCap,label: t('nav.students'),   value: data?.students,     color: 'bg-red-500' },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.dashboard')}</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((s) => <StatCard key={s.label} {...s} />)}
      </div>
    </div>
  )
}
