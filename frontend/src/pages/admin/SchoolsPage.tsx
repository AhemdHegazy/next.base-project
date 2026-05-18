import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Pencil, Trash2, Plus } from 'lucide-react'
import { adminApi } from '@/api/admin'
import DataTable from '@/components/shared/DataTable'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import FormField from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const schema = z.object({
  name_ar: z.string().min(1),
  name_en: z.string().min(1),
  department_id: z.number().int().positive(),
})
type FormValues = z.infer<typeof schema>

interface Department { id: number; name_ar: string; name_en: string }
interface School { id: number; name_ar: string; name_en: string; department?: Department; teachers_count?: number; students_count?: number }

export default function SchoolsPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<School | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['admin-schools', page, search],
    queryFn: () => adminApi.schools.list({ page, search }).then((r) => r.data),
  })

  const { data: depsData } = useQuery({
    queryKey: ['admin-departments-all'],
    queryFn: () => adminApi.departments.list({ per_page: 200 }).then((r) => r.data.data as Department[]),
  })

  const departments = depsData ?? []

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-schools'] })

  const createMut = useMutation({
    mutationFn: (d: FormValues) => adminApi.schools.create(d),
    onSuccess: () => { toast.success(t('common.success')); setCreating(false); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const updateMut = useMutation({
    mutationFn: (d: FormValues) => adminApi.schools.update(editing!.id, d),
    onSuccess: () => { toast.success(t('common.success')); setEditing(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const deleteMut = useMutation({
    mutationFn: () => adminApi.schools.remove(deleteId!),
    onSuccess: () => { toast.success(t('common.success')); setDeleteId(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const Form = ({ defaultValues, onSubmit, loading }: {
    defaultValues?: Partial<FormValues>
    onSubmit: (d: FormValues) => void
    loading: boolean
  }) => {
    const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<FormValues>({
      resolver: zodResolver(schema), defaultValues,
    })
    const deptId = watch('department_id')
    return (
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-4">
        <FormField label={t('users.name') + ' (AR)'} error={errors.name_ar?.message} required>
          <Input {...register('name_ar')} />
        </FormField>
        <FormField label={t('users.name') + ' (EN)'} error={errors.name_en?.message} required>
          <Input {...register('name_en')} dir="ltr" />
        </FormField>
        <FormField label={t('nav.departments')} error={errors.department_id?.message} required>
          <Select
            value={deptId ? String(deptId) : ''}
            onValueChange={(v) => setValue('department_id', Number(v))}
          >
            <SelectTrigger><SelectValue placeholder={t('common.search')} /></SelectTrigger>
            <SelectContent>
              {departments.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>{d.name_ar}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? t('common.loading') : t('common.save')}
        </Button>
      </form>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('nav.schools')}</h1>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 me-2" /> {t('common.create')}
        </Button>
      </div>

      <DataTable<School>
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        onSearch={setSearch}
        onPage={setPage}
        columns={[
          { key: 'name_ar', header: t('users.name') + ' AR' },
          { key: 'name_en', header: t('users.name') + ' EN' },
          { key: 'department', header: t('nav.departments'), render: (row) => row.department?.name_ar ?? '—' },
          { key: 'teachers_count', header: t('nav.teachers') },
          { key: 'students_count', header: t('nav.students') },
        ]}
        actions={(row) => (
          <div className="flex gap-2">
            <Button size="icon" variant="ghost" onClick={() => setEditing(row)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => setDeleteId(row.id)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )}
      />

      <Dialog open={creating} onOpenChange={(o) => !o && setCreating(false)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('common.create')} {t('nav.schools')}</DialogTitle></DialogHeader>
          <Form onSubmit={createMut.mutate} loading={createMut.isPending} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('common.edit')} {t('nav.schools')}</DialogTitle></DialogHeader>
          {editing && (
            <Form
              defaultValues={{ name_ar: editing.name_ar, name_en: editing.name_en, department_id: editing.department?.id }}
              onSubmit={updateMut.mutate}
              loading={updateMut.isPending}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteId !== null}
        onConfirm={() => deleteMut.mutate()}
        onCancel={() => setDeleteId(null)}
        isLoading={deleteMut.isPending}
      />
    </div>
  )
}
