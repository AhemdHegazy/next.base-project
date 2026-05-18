import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Pencil, Trash2, Plus } from 'lucide-react'
import { managerApi } from '@/api/manager'
import DataTable from '@/components/shared/DataTable'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import FormField from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const schema = z.object({
  name_ar: z.string().min(1),
  name_en: z.string().min(1),
})
type FormValues = z.infer<typeof schema>

interface Department { id: number; name_ar: string; name_en: string; schools_count?: number }

export default function ManagerDepartmentsPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Department | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['manager-departments', page, search],
    queryFn: () => managerApi.departments.list({ page, search }).then((r) => r.data),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['manager-departments'] })

  const createMut = useMutation({
    mutationFn: (d: FormValues) => managerApi.departments.create(d),
    onSuccess: () => { toast.success(t('common.success')); setCreating(false); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const updateMut = useMutation({
    mutationFn: (d: FormValues) => managerApi.departments.update(editing!.id, d),
    onSuccess: () => { toast.success(t('common.success')); setEditing(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const deleteMut = useMutation({
    mutationFn: () => managerApi.departments.remove(deleteId!),
    onSuccess: () => { toast.success(t('common.success')); setDeleteId(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const Form = ({ defaultValues, onSubmit, loading }: {
    defaultValues?: Partial<FormValues>
    onSubmit: (d: FormValues) => void
    loading: boolean
  }) => {
    const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
      resolver: zodResolver(schema), defaultValues,
    })
    return (
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-4">
        <FormField label={t('users.name') + ' (AR)'} error={errors.name_ar?.message} required>
          <Input {...register('name_ar')} />
        </FormField>
        <FormField label={t('users.name') + ' (EN)'} error={errors.name_en?.message} required>
          <Input {...register('name_en')} dir="ltr" />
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
        <h1 className="text-2xl font-bold">{t('nav.departments')}</h1>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 me-2" /> {t('common.create')}
        </Button>
      </div>

      <DataTable<Department>
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        onSearch={setSearch}
        onPage={setPage}
        columns={[
          { key: 'name_ar', header: t('users.name') + ' AR' },
          { key: 'name_en', header: t('users.name') + ' EN' },
          { key: 'schools_count', header: t('nav.schools') },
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
          <DialogHeader><DialogTitle>{t('common.create')} {t('nav.departments')}</DialogTitle></DialogHeader>
          <Form onSubmit={createMut.mutate} loading={createMut.isPending} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('common.edit')} {t('nav.departments')}</DialogTitle></DialogHeader>
          {editing && (
            <Form
              defaultValues={{ name_ar: editing.name_ar, name_en: editing.name_en }}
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
