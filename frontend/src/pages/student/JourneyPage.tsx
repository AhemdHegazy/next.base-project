import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CheckCircle, Circle } from 'lucide-react'
import { studentApi } from '@/api/student'
import { Badge } from '@/components/ui/badge'

interface Grade { score: number; notes?: string; graded_at: string }
interface Activity {
  id: number
  title_ar: string
  title_en: string
  duration_minutes: number
  station: number
  grade?: Grade
}
interface Station {
  station: number
  activities: Activity[]
}

const SCORE_LABELS: Record<number, string> = { 10: 'ممتاز', 9: 'جيد جداً', 8: 'جيد' }
const SCORE_COLORS: Record<number, string> = {
  10: 'text-green-600 border-green-300 bg-green-50',
  9: 'text-yellow-600 border-yellow-300 bg-yellow-50',
  8: 'text-orange-600 border-orange-300 bg-orange-50',
}

export default function StudentJourneyPage() {
  const { t } = useTranslation()

  const { data, isLoading } = useQuery({
    queryKey: ['student-journey'],
    queryFn: () => studentApi.journey().then((r) => r.data.data as Station[]),
  })

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  const stations = data ?? []

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">{t('journey.title')}</h1>

      {stations.map((s) => {
        const gradedCount = s.activities.filter((a) => a.grade).length
        return (
          <div key={s.station} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t('journey.station')} {s.station}</h2>
              <span className="text-sm text-muted-foreground">{gradedCount} / {s.activities.length}</span>
            </div>

            <div className="rounded-lg border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground w-8"></th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.title')}</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.duration')}</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('grades.score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.activities.map((act) => (
                    <tr key={act.id} className="border-t hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        {act.grade
                          ? <CheckCircle className="h-4 w-4 text-green-500" />
                          : <Circle className="h-4 w-4 text-muted-foreground/40" />}
                      </td>
                      <td className="px-4 py-3">
                        <div>{act.title_ar}</div>
                        <div className="text-xs text-muted-foreground" dir="ltr">{act.title_en}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{act.duration_minutes} دقيقة</td>
                      <td className="px-4 py-3">
                        {act.grade ? (
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className={SCORE_COLORS[act.grade.score] ?? ''}
                            >
                              {act.grade.score} — {SCORE_LABELS[act.grade.score] ?? ''}
                            </Badge>
                            {act.grade.notes && (
                              <p className="text-xs text-muted-foreground">{act.grade.notes}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">{t('grades.notGraded')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      {stations.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">{t('common.noData')}</p>
      )}
    </div>
  )
}
