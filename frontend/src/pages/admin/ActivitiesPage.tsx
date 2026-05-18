import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Pencil, X, Check } from 'lucide-react'
import { adminApi } from '@/api/admin'
import FormField from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'

const schema = z.object({
  min_score: z.number().min(0).max(10),
  max_score: z.number().min(0).max(10),
}).refine((d) => d.min_score < d.max_score, {
  message: 'min_score must be less than max_score',
  path: ['min_score'],
})

type FormValues = z.infer<typeof schema>

interface RubricEntry { label: string; description: string }
interface Activity {
  id: number
  title_ar: string
  title_en: string
  station: number
  duration_minutes: number
  min_score: number
  max_score: number
  rubric_json: Record<string, RubricEntry>
}

export default function ActivitiesPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingRubricId, setEditingRubricId] = useState<number | null>(null)
  const [rubricText, setRubricText] = useState('')
  const [rubricError, setRubricError] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['admin-activities'],
    queryFn: () => adminApi.activities.list().then((r) => r.data.data as Activity[]),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-activities'] })

  const updateMut = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Record<string, unknown> }) => adminApi.activities.update(id, d),
    onSuccess: () => { toast.success(t('common.success')); setEditingId(null); setEditingRubricId(null); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const ScoreForm = ({ activity }: { activity: Activity }) => {
    const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
      resolver: zodResolver(schema),
      defaultValues: { min_score: activity.min_score, max_score: activity.max_score },
    })
    return (
      <form onSubmit={handleSubmit((d) => updateMut.mutate({ id: activity.id, d }))} className="flex items-end gap-2 mt-2">
        <FormField label="Min" error={errors.min_score?.message} className="w-20">
          <Input {...register('min_score')} type="number" min={0} max={10} />
        </FormField>
        <FormField label="Max" error={errors.max_score?.message} className="w-20">
          <Input {...register('max_score')} type="number" min={0} max={10} />
        </FormField>
        <Button type="submit" size="sm" disabled={updateMut.isPending}>
          <Check className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)}>
          <X className="h-4 w-4" />
        </Button>
      </form>
    )
  }

  const saveRubric = (id: number) => {
    setRubricError('')
    try {
      const parsed = JSON.parse(rubricText)
      updateMut.mutate({ id, d: { rubric_json: parsed } })
    } catch {
      setRubricError('JSON غير صالح')
    }
  }

  const activities = data ?? []
  const stations = [1, 2, 3]

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.activities')}</h1>

      {stations.map((station) => {
        const stationActivities = activities.filter((a) => a.station === station)
        return (
          <div key={station} className="space-y-2">
            <h2 className="text-lg font-semibold text-muted-foreground">
              {t('journey.station')} {station}
            </h2>
            <div className="rounded-lg border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.title')}</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.duration')}</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">Min / Max</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.rubric')}</th>
                  </tr>
                </thead>
                <tbody>
                  {stationActivities.map((act) => (
                    <tr key={act.id} className="border-t hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div>{act.title_ar}</div>
                        <div className="text-xs text-muted-foreground" dir="ltr">{act.title_en}</div>
                      </td>
                      <td className="px-4 py-3">{act.duration_minutes} دقيقة</td>
                      <td className="px-4 py-3">
                        {editingId === act.id ? (
                          <ScoreForm activity={act} />
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{act.min_score} – {act.max_score}</Badge>
                            <Button size="icon" variant="ghost" onClick={() => setEditingId(act.id)}>
                              <Pencil className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {editingRubricId === act.id ? (
                          <div className="space-y-1">
                            <textarea
                              className="w-full text-xs font-mono border rounded p-2 min-h-[120px] bg-background"
                              value={rubricText}
                              onChange={(e) => setRubricText(e.target.value)}
                              dir="ltr"
                            />
                            {rubricError && <p className="text-xs text-destructive">{rubricError}</p>}
                            <div className="flex gap-1">
                              <Button size="sm" onClick={() => saveRubric(act.id)} disabled={updateMut.isPending}>
                                <Check className="h-3 w-3" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditingRubricId(null)}>
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingRubricId(act.id)
                              setRubricText(JSON.stringify(act.rubric_json, null, 2))
                              setRubricError('')
                            }}
                          >
                            <Pencil className="h-3 w-3 me-1" /> {t('common.edit')}
                          </Button>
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
    </div>
  )
}
