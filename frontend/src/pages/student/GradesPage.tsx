import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { studentApi } from '@/api/student'
import { Badge } from '@/components/ui/badge'

interface Grade {
  id: number
  activity_title: string
  station: number
  score: number
  notes?: string
  graded_at: string
}

const SCORE_COLORS: Record<number, string> = {
  10: 'text-green-600 border-green-300 bg-green-50',
  9: 'text-yellow-600 border-yellow-300 bg-yellow-50',
  8: 'text-orange-600 border-orange-300 bg-orange-50',
}

const SCORE_LABELS: Record<number, string> = { 10: 'ممتاز', 9: 'جيد جداً', 8: 'جيد' }

export default function StudentGradesPage() {
  const { t } = useTranslation()

  const { data, isLoading } = useQuery({
    queryKey: ['student-grades-detail'],
    queryFn: () => studentApi.grades().then((r) => r.data.data as Grade[]),
  })

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  const grades = data ?? []
  const avg = grades.length > 0
    ? (grades.reduce((sum, g) => sum + g.score, 0) / grades.length).toFixed(1)
    : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('nav.grades')}</h1>
        {avg && (
          <div className="text-sm text-muted-foreground">
            {t('reports.avgGrade')}: <span className="font-semibold text-foreground">{avg}</span>
          </div>
        )}
      </div>

      {grades.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t('grades.notGraded')}</p>
      ) : (
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.title')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('journey.station')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('grades.score')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('grades.notes')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('grades.gradedAt')}</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.id} className="border-t hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{g.activity_title}</td>
                  <td className="px-4 py-3">{g.station}</td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className={SCORE_COLORS[g.score] ?? ''}>
                      {g.score} — {SCORE_LABELS[g.score] ?? ''}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{g.notes ?? '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground" dir="ltr">
                    {new Date(g.graded_at).toLocaleDateString('ar-SA')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
