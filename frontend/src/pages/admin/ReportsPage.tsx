import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { MapPin, Building2, School, Users, UserCheck, GraduationCap } from 'lucide-react'
import { adminApi } from '@/api/admin'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface AreaStat {
  id: number
  name_ar: string
  departments_count: number
  schools_count: number
  teachers_count: number
  students_count: number
}

interface TeacherStat {
  id: number
  name: string
  students_count: number
  avg_grade: number | null
}

export default function ReportsPage() {
  const { t } = useTranslation()

  const { data: overview } = useQuery({
    queryKey: ['admin-reports-overview'],
    queryFn: () => adminApi.reports.overview().then((r) => r.data.data),
  })

  const { data: byArea } = useQuery({
    queryKey: ['admin-reports-by-area'],
    queryFn: () => adminApi.reports.byArea().then((r) => r.data.data as AreaStat[]),
  })

  const { data: byTeacher } = useQuery({
    queryKey: ['admin-reports-by-teacher'],
    queryFn: () => adminApi.reports.byTeacher().then((r) => r.data.data as TeacherStat[]),
  })

  const totals = overview?.totals

  const statCards = [
    { icon: MapPin,        label: t('nav.areas'),       value: totals?.areas,       color: 'bg-blue-500' },
    { icon: Building2,     label: t('nav.departments'), value: totals?.departments,  color: 'bg-purple-500' },
    { icon: School,        label: t('nav.schools'),     value: totals?.schools,      color: 'bg-green-500' },
    { icon: UserCheck,     label: t('nav.managers'),    value: totals?.managers,     color: 'bg-yellow-500' },
    { icon: Users,         label: t('nav.teachers'),    value: totals?.teachers,     color: 'bg-orange-500' },
    { icon: GraduationCap, label: t('nav.students'),    value: totals?.students,     color: 'bg-red-500' },
  ]

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">{t('nav.reports')}</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((s) => (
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

      {/* By Area */}
      {byArea && byArea.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t('reports.byArea')}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.areas')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.departments')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.schools')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.teachers')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.students')}</th>
                </tr>
              </thead>
              <tbody>
                {byArea.map((row) => (
                  <tr key={row.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 font-medium">{row.name_ar}</td>
                    <td className="py-2">{row.departments_count}</td>
                    <td className="py-2">{row.schools_count}</td>
                    <td className="py-2">{row.teachers_count}</td>
                    <td className="py-2">{row.students_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* By Teacher */}
      {byTeacher && byTeacher.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t('reports.byTeacher')}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('users.name')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('nav.students')}</th>
                  <th className="pb-2 text-start font-medium text-muted-foreground">{t('reports.avgGrade')}</th>
                </tr>
              </thead>
              <tbody>
                {byTeacher.map((row) => (
                  <tr key={row.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 font-medium">{row.name}</td>
                    <td className="py-2">{row.students_count}</td>
                    <td className="py-2">{row.avg_grade != null ? Number(row.avg_grade).toFixed(1) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
