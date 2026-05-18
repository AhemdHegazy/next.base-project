import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { managerApi } from '@/api/manager'
import DataTable from '@/components/shared/DataTable'
import StatusBadge from '@/components/shared/StatusBadge'

interface Teacher {
  id: number
  name: string
  email: string
  is_active: boolean
  school?: { name_ar: string }
  students_count?: number
}

export default function ManagerTeachersPage() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['manager-teachers', page, search],
    queryFn: () => managerApi.teachers.list({ page, search }).then((r) => r.data),
  })

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.teachers')}</h1>
      <DataTable<Teacher>
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        onSearch={setSearch}
        onPage={setPage}
        columns={[
          { key: 'name', header: t('users.name') },
          { key: 'email', header: t('users.email') },
          { key: 'school', header: t('nav.schools'), render: (row) => row.school?.name_ar ?? '—' },
          { key: 'students_count', header: t('nav.students') },
          { key: 'is_active', header: t('users.status'), render: (row) => <StatusBadge active={row.is_active} /> },
        ]}
      />
    </div>
  )
}
