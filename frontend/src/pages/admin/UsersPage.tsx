import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Pencil, Trash2, Plus, ToggleLeft, ToggleRight } from 'lucide-react'
import { adminApi } from '@/api/admin'
import DataTable from '@/components/shared/DataTable'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import FormField from '@/components/shared/FormField'
import StatusBadge from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type UserRole = 'manager' | 'teacher' | 'student'

const createSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  area_id: z.number().int().positive().optional(),
  school_id: z.number().int().positive().optional(),
})

const editSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8).optional().or(z.literal('')),
  area_id: z.number().int().positive().optional(),
  school_id: z.number().int().positive().optional(),
})

type CreateFormValues = z.infer<typeof createSchema>
type EditFormValues = z.infer<typeof editSchema>

interface Area { id: number; name_ar: string }
interface School { id: number; name_ar: string }
interface User {
  id: number
  name: string
  email: string
  is_active: boolean
  role: UserRole
  area?: Area
  school?: School
}

interface Props { role: UserRole }

export default function UsersPage({ role }: Props) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<User | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const queryKey = ['admin-users', role, page, search]

  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => adminApi.users.list({ role, page, search }).then((r) => r.data),
  })

  const { data: areasData } = useQuery({
    queryKey: ['admin-areas-all'],
    queryFn: () => adminApi.areas.list({ per_page: 100 }).then((r) => r.data.data as Area[]),
    enabled: role === 'manager' || role === 'teacher',
  })

  const { data: schoolsData } = useQuery({
    queryKey: ['admin-schools-all'],
    queryFn: () => adminApi.schools.list({ per_page: 500 }).then((r) => r.data.data as School[]),
    enabled: role === 'teacher' || role === 'student',
  })

  const areas = areasData ?? []
  const schools = schoolsData ?? []

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-users', role] })

  const createMut = useMutation({
    mutationFn: (d: CreateFormValues) => adminApi.users.create({ ...d, role }),
    onSuccess: () => { toast.success(t('common.success')); setCreating(false); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const updateMut = useMutation({
    mutationFn: (d: EditFormValues) => {
      const payload: Record<string, unknown> = { name: d.name, email: d.email }
      if (d.password) payload.password = d.password
      if (d.area_id) payload.area_id = d.area_id
      if (d.school_id) payload.school_id = d.school_id
      return adminApi.users.update(editing!.id, payload)
    },
    onSuccess: () => { toast.success(t('common.success')); setEditing(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const deleteMut = useMutation({
    mutationFn: () => adminApi.users.remove(deleteId!),
    onSuccess: () => { toast.success(t('common.success')); setDeleteId(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const toggleActiveMut = useMutation({
    mutationFn: (user: User) =>
      user.is_active ? adminApi.users.deactivate(user.id) : adminApi.users.activate(user.id),
    onSuccess: () => { toast.success(t('common.success')); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const CreateForm = () => {
    const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<CreateFormValues>({
      resolver: zodResolver(createSchema),
    })
    const areaId = watch('area_id')
    const schoolId = watch('school_id')
    return (
      <form onSubmit={handleSubmit((d) => createMut.mutate(d))} className="space-y-4 mt-4">
        <FormField label={t('users.name')} error={errors.name?.message} required>
          <Input {...register('name')} />
        </FormField>
        <FormField label={t('users.email')} error={errors.email?.message} required>
          <Input {...register('email')} type="email" dir="ltr" />
        </FormField>
        <FormField label={t('users.password')} error={errors.password?.message} required>
          <Input {...register('password')} type="password" dir="ltr" />
        </FormField>
        {(role === 'manager' || role === 'teacher') && (
          <FormField label={t('nav.areas')} error={errors.area_id?.message}>
            <Select value={areaId ? String(areaId) : ''} onValueChange={(v) => setValue('area_id', Number(v))}>
              <SelectTrigger><SelectValue placeholder={t('common.search')} /></SelectTrigger>
              <SelectContent>
                {areas.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name_ar}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
        )}
        {(role === 'teacher' || role === 'student') && (
          <FormField label={t('nav.schools')} error={errors.school_id?.message}>
            <Select value={schoolId ? String(schoolId) : ''} onValueChange={(v) => setValue('school_id', Number(v))}>
              <SelectTrigger><SelectValue placeholder={t('common.search')} /></SelectTrigger>
              <SelectContent>
                {schools.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
        )}
        <Button type="submit" className="w-full" disabled={createMut.isPending}>
          {createMut.isPending ? t('common.loading') : t('common.save')}
        </Button>
      </form>
    )
  }

  const EditForm = ({ user }: { user: User }) => {
    const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<EditFormValues>({
      resolver: zodResolver(editSchema),
      defaultValues: { name: user.name, email: user.email, area_id: user.area?.id, school_id: user.school?.id },
    })
    const areaId = watch('area_id')
    const schoolId = watch('school_id')
    return (
      <form onSubmit={handleSubmit((d) => updateMut.mutate(d))} className="space-y-4 mt-4">
        <FormField label={t('users.name')} error={errors.name?.message} required>
          <Input {...register('name')} />
        </FormField>
        <FormField label={t('users.email')} error={errors.email?.message} required>
          <Input {...register('email')} type="email" dir="ltr" />
        </FormField>
        <FormField label={t('users.password')} error={errors.password?.message}>
          <Input {...register('password')} type="password" dir="ltr" placeholder={t('users.leaveBlank')} />
        </FormField>
        {(role === 'manager' || role === 'teacher') && (
          <FormField label={t('nav.areas')} error={errors.area_id?.message}>
            <Select value={areaId ? String(areaId) : ''} onValueChange={(v) => setValue('area_id', Number(v))}>
              <SelectTrigger><SelectValue placeholder={t('common.search')} /></SelectTrigger>
              <SelectContent>
                {areas.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name_ar}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
        )}
        {(role === 'teacher' || role === 'student') && (
          <FormField label={t('nav.schools')} error={errors.school_id?.message}>
            <Select value={schoolId ? String(schoolId) : ''} onValueChange={(v) => setValue('school_id', Number(v))}>
              <SelectTrigger><SelectValue placeholder={t('common.search')} /></SelectTrigger>
              <SelectContent>
                {schools.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
        )}
        <Button type="submit" className="w-full" disabled={updateMut.isPending}>
          {updateMut.isPending ? t('common.loading') : t('common.save')}
        </Button>
      </form>
    )
  }

  const roleLabel = t(`nav.${role}s`)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{roleLabel}</h1>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 me-2" /> {t('common.create')}
        </Button>
      </div>

      <DataTable<User>
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        onSearch={setSearch}
        onPage={setPage}
        columns={[
          { key: 'name', header: t('users.name') },
          { key: 'email', header: t('users.email') },
          ...(role === 'manager' ? [{ key: 'area', header: t('nav.areas'), render: (row: User) => row.area?.name_ar ?? '—' }] : []),
          ...(role === 'teacher' || role === 'student' ? [{ key: 'school', header: t('nav.schools'), render: (row: User) => row.school?.name_ar ?? '—' }] : []),
          { key: 'is_active', header: t('users.status'), render: (row: User) => <StatusBadge active={row.is_active} /> },
        ]}
        actions={(row) => (
          <div className="flex gap-2">
            <Button size="icon" variant="ghost" onClick={() => toggleActiveMut.mutate(row)} title={row.is_active ? t('users.deactivate') : t('users.activate')}>
              {row.is_active
                ? <ToggleRight className="h-4 w-4 text-green-600" />
                : <ToggleLeft className="h-4 w-4 text-muted-foreground" />}
            </Button>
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
          <DialogHeader><DialogTitle>{t('common.create')} {roleLabel}</DialogTitle></DialogHeader>
          <CreateForm />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('common.edit')} {roleLabel}</DialogTitle></DialogHeader>
          {editing && <EditForm user={editing} />}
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
