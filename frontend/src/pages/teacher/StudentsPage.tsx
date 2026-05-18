import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import { teacherApi } from '@/api/teacher'
import DataTable from '@/components/shared/DataTable'
import { Button } from '@/components/ui/button'

interface Student {
  id: number
  name: string
  email: string
  school?: { name_ar: string }
  completion_percent?: number
}

export default function TeacherStudentsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-students', page, search],
    queryFn: () => teacherApi.students.list({ page, search }).then((r) => r.data),
  })

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.myStudents')}</h1>
      <DataTable<Student>
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        onSearch={setSearch}
        onPage={setPage}
        columns={[
          { key: 'name', header: t('users.name') },
          { key: 'email', header: t('users.email') },
          { key: 'school', header: t('nav.schools'), render: (row) => row.school?.name_ar ?? '—' },
          {
            key: 'completion_percent',
            header: t('journey.progress'),
            render: (row) => (
              <div className="flex items-center gap-2">
                <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${row.completion_percent ?? 0}%` }}
                  />
                </div>
                <span className="text-xs text-muted-foreground">{row.completion_percent ?? 0}%</span>
              </div>
            ),
          },
        ]}
        actions={(row) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/teacher/journey?student=${row.id}`)}
          >
            <ClipboardList className="h-4 w-4 me-1" />
            {t('nav.gradeEntry')}
          </Button>
        )}
      />
    </div>
  )
}
