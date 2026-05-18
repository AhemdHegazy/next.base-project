import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, School, Users, GraduationCap } from 'lucide-react'
import { managerApi } from '@/api/manager'
import { Card, CardContent } from '@/components/ui/card'

export default function ManagerReportsPage() {
  const { t } = useTranslation()

  const { data: overview } = useQuery({
    queryKey: ['manager-reports-overview'],
    queryFn: () => managerApi.reports.overview().then((r) => r.data.data),
  })

  const totals = overview?.totals

  const stats = [
    { icon: Building2,     label: t('nav.departments'), value: totals?.departments, color: 'bg-purple-500' },
    { icon: School,        label: t('nav.schools'),     value: totals?.schools,     color: 'bg-green-500' },
    { icon: Users,         label: t('nav.teachers'),    value: totals?.teachers,    color: 'bg-orange-500' },
    { icon: GraduationCap, label: t('nav.students'),    value: totals?.students,    color: 'bg-red-500' },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.reports')}</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-4 pt-6">
              <div className={`p-3 rounded-lg ${s.color}`}>
                <s.icon className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold">{s.value ?? '—'}</p>
                <p className="text-sm text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
