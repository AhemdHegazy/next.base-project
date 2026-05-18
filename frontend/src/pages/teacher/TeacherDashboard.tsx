import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { GraduationCap, Star, CheckCircle } from 'lucide-react'
import { teacherApi } from '@/api/teacher'
import { Card, CardContent } from '@/components/ui/card'

export default function TeacherDashboard() {
  const { t } = useTranslation()

  const { data: students } = useQuery({
    queryKey: ['teacher-students-all'],
    queryFn: () => teacherApi.students.list({ per_page: 500 }).then((r) => r.data.data as { id: number }[]),
  })

  const { data: report } = useQuery({
    queryKey: ['teacher-reports'],
    queryFn: () => teacherApi.reports.list().then((r) => r.data.data),
  })

  const studentCount = students?.length ?? 0
  const avgGrade = report?.avg_grade != null ? Number(report.avg_grade).toFixed(1) : '—'
  const gradedActivities = report?.graded_count ?? '—'

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.dashboard')}</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="p-3 rounded-lg bg-blue-500">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{studentCount}</p>
              <p className="text-sm text-muted-foreground">{t('nav.students')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="p-3 rounded-lg bg-yellow-500">
              <Star className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{avgGrade}</p>
              <p className="text-sm text-muted-foreground">{t('reports.avgGrade')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="p-3 rounded-lg bg-green-500">
              <CheckCircle className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{gradedActivities}</p>
              <p className="text-sm text-muted-foreground">{t('teacher.gradedActivities')}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
