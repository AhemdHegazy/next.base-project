import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { teacherApi } from '@/api/teacher'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

interface StudentReport {
  id: number
  name: string
  completion_percent: number
  grades: { activity_id: number; activity_title: string; score: number }[]
}

export default function TeacherReportsPage() {
  const { t } = useTranslation()

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-reports-detail'],
    queryFn: () => teacherApi.reports.list().then((r) => r.data.data),
  })

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  const students: StudentReport[] = data?.students ?? []
  const avgGrade = data?.avg_grade

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('nav.reports')}</h1>
        {avgGrade != null && (
          <div className="text-sm text-muted-foreground">
            {t('reports.avgGrade')}: <span className="font-semibold text-foreground">{Number(avgGrade).toFixed(1)}</span>
          </div>
        )}
      </div>

      {students.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t('common.noData')}</p>
      ) : (
        <div className="space-y-4">
          {students.map((student) => (
            <Card key={student.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{student.name}</CardTitle>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${student.completion_percent}%` }}
                      />
                    </div>
                    {student.completion_percent}%
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {student.grades.map((g) => (
                    <div key={g.activity_id} className="flex items-center gap-1 text-xs bg-muted rounded px-2 py-1">
                      <span className="text-muted-foreground">{g.activity_title}</span>
                      <Badge variant="outline" className="text-xs">{g.score}</Badge>
                    </div>
                  ))}
                  {student.grades.length === 0 && (
                    <span className="text-xs text-muted-foreground">{t('grades.notGraded')}</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
