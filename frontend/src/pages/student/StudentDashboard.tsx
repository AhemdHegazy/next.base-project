import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Activity, Star, CheckCircle } from 'lucide-react'
import { studentApi } from '@/api/student'
import { Card, CardContent } from '@/components/ui/card'

export default function StudentDashboard() {
  const { t } = useTranslation()

  const { data: progress } = useQuery({
    queryKey: ['student-progress'],
    queryFn: () => studentApi.progress().then((r) => r.data.data),
  })

  const { data: grades } = useQuery({
    queryKey: ['student-grades'],
    queryFn: () => studentApi.grades().then((r) => r.data.data as { score: number }[]),
  })

  const completionPercent = progress?.completion_percent ?? 0
  const gradedCount = grades?.length ?? 0
  const avgGrade = gradedCount > 0
    ? (grades!.reduce((sum, g) => sum + g.score, 0) / gradedCount).toFixed(1)
    : '—'

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.dashboard')}</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="p-3 rounded-lg bg-blue-500">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{completionPercent}%</p>
              <p className="text-sm text-muted-foreground">{t('journey.progress')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="p-3 rounded-lg bg-green-500">
              <CheckCircle className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{gradedCount}</p>
              <p className="text-sm text-muted-foreground">{t('student.gradedCount')}</p>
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
      </div>

      {/* Overall progress bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">{t('journey.title')}</span>
            <span className="text-sm text-muted-foreground">{completionPercent}%</span>
          </div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
