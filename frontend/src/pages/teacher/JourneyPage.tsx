import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Pencil, X, Check, Info } from 'lucide-react'
import { teacherApi } from '@/api/teacher'
import FormField from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'

const gradeSchema = z.object({
  score: z.number().min(0).max(10),
  notes: z.string().optional(),
})
type GradeValues = z.infer<typeof gradeSchema>

interface Student { id: number; name: string; email: string }
interface RubricEntry { label: string; description: string }
interface Activity {
  id: number
  title_ar: string
  station: number
  duration_minutes: number
  min_score: number
  max_score: number
  rubric_json: Record<string, RubricEntry>
}
interface Grade {
  id: number
  activity_id: number
  score: number
  notes?: string
}

function RubricPopover({ rubric }: { rubric: Record<string, RubricEntry> }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button size="icon" variant="ghost" type="button" onClick={() => setOpen(!open)}>
        <Info className="h-3 w-3" />
      </Button>
      {open && (
        <div className="absolute z-10 start-0 top-8 w-64 rounded-lg border bg-popover p-3 shadow-md text-sm">
          {Object.entries(rubric).map(([score, entry]) => (
            <div key={score} className="mb-2 last:mb-0">
              <span className="font-semibold">{score} — {entry.label}</span>
              <p className="text-xs text-muted-foreground mt-0.5">{entry.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function GradeRow({ activity, grade, studentId }: { activity: Activity; grade?: Grade; studentId: number }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)

  const invalidate = () => qc.invalidateQueries({ queryKey: ['teacher-student-grades', studentId] })

  const submitMut = useMutation({
    mutationFn: (d: GradeValues) =>
      grade
        ? teacherApi.grades.update(grade.id, d)
        : teacherApi.grades.submit({ student_id: studentId, activity_id: activity.id, ...d }),
    onSuccess: () => { toast.success(t('common.success')); setEditing(false); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  const { register, handleSubmit, formState: { errors } } = useForm<GradeValues>({
    resolver: zodResolver(gradeSchema),
    defaultValues: { score: grade?.score, notes: grade?.notes ?? '' },
  })

  const scoreColor = !grade ? '' : grade.score === 10 ? 'text-green-600' : grade.score === 9 ? 'text-yellow-600' : 'text-orange-600'

  return (
    <tr className="border-t hover:bg-muted/30 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          {activity.title_ar}
          <RubricPopover rubric={activity.rubric_json} />
        </div>
        <div className="text-xs text-muted-foreground">{activity.duration_minutes} دقيقة</div>
      </td>
      <td className="px-4 py-3">
        {editing ? (
          <form onSubmit={handleSubmit((d) => submitMut.mutate(d))} className="flex items-end gap-2">
            <FormField label="" error={errors.score?.message} className="w-20">
              <Input {...register('score', { valueAsNumber: true })} type="number" min={activity.min_score} max={activity.max_score} />
            </FormField>
            <FormField label="" className="flex-1">
              <Input {...register('notes')} placeholder={t('grades.notes')} />
            </FormField>
            <Button type="submit" size="sm" disabled={submitMut.isPending}>
              <Check className="h-4 w-4" />
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              <X className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            {grade ? (
              <>
                <Badge variant="outline" className={scoreColor}>{grade.score}</Badge>
                {grade.notes && <span className="text-xs text-muted-foreground">{grade.notes}</span>}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">{t('grades.notGraded')}</span>
            )}
            <Button size="icon" variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="h-3 w-3" />
            </Button>
          </div>
        )}
      </td>
    </tr>
  )
}

export default function TeacherJourneyPage() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedStudentId = searchParams.get('student') ? Number(searchParams.get('student')) : null

  const { data: studentsData } = useQuery({
    queryKey: ['teacher-students-all'],
    queryFn: () => teacherApi.students.list({ per_page: 500 }).then((r) => r.data.data as Student[]),
  })

  const { data: activitiesData } = useQuery({
    queryKey: ['teacher-activities'],
    queryFn: () => teacherApi.activities.list().then((r) => r.data.data as Activity[]),
  })

  const { data: gradesData } = useQuery({
    queryKey: ['teacher-student-grades', selectedStudentId],
    queryFn: () => teacherApi.students.grades(selectedStudentId!).then((r) => r.data.data as Grade[]),
    enabled: selectedStudentId !== null,
  })

  const students = studentsData ?? []
  const activities = activitiesData ?? []
  const grades = gradesData ?? []
  const stations = [1, 2, 3]

  const selectedStudent = students.find((s) => s.id === selectedStudentId)

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <h1 className="text-2xl font-bold">{t('nav.gradeEntry')}</h1>
      </div>

      <div className="max-w-xs">
        <Select
          value={selectedStudentId ? String(selectedStudentId) : ''}
          onValueChange={(v) => setSearchParams({ student: v })}
        >
          <SelectTrigger>
            <SelectValue placeholder={t('assignments.selectStudent')} />
          </SelectTrigger>
          <SelectContent>
            {students.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selectedStudent && (
        <p className="text-sm text-muted-foreground">{selectedStudent.name} — {selectedStudent.email}</p>
      )}

      {selectedStudentId && stations.map((station) => {
        const stationActivities = activities.filter((a) => a.station === station)
        return (
          <div key={station} className="space-y-2">
            <h2 className="text-lg font-semibold">{t('journey.station')} {station}</h2>
            <div className="rounded-lg border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('activities.title')}</th>
                    <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('grades.score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {stationActivities.map((act) => (
                    <GradeRow
                      key={act.id}
                      activity={act}
                      grade={grades.find((g) => g.activity_id === act.id)}
                      studentId={selectedStudentId}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      {!selectedStudentId && (
        <p className="py-12 text-center text-muted-foreground">{t('teacher.selectStudentToGrade')}</p>
      )}
    </div>
  )
}
