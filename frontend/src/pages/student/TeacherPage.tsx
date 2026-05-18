import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Mail, MapPin, School } from 'lucide-react'
import { studentApi } from '@/api/student'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface Teacher {
  id: number
  name: string
  email: string
  area?: { name_ar: string }
  school?: { name_ar: string }
}

export default function StudentTeacherPage() {
  const { t } = useTranslation()

  const { data, isLoading } = useQuery({
    queryKey: ['student-teacher'],
    queryFn: () => studentApi.teacher().then((r) => r.data.data as Teacher | null),
  })

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t('nav.myTeacher')}</h1>
        <p className="py-12 text-center text-muted-foreground">{t('student.noTeacher')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.myTeacher')}</h1>

      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>{data.name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3 text-sm">
            <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
            <span dir="ltr">{data.email}</span>
          </div>
          {data.area && (
            <div className="flex items-center gap-3 text-sm">
              <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{data.area.name_ar}</span>
            </div>
          )}
          {data.school && (
            <div className="flex items-center gap-3 text-sm">
              <School className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{data.school.name_ar}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
