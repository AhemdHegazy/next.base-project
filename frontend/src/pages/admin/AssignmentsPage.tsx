import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { UserMinus, UserPlus, ChevronDown, ChevronUp } from 'lucide-react'
import { adminApi } from '@/api/admin'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface Student { id: number; name: string; email: string }
interface Teacher {
  id: number
  name: string
  email: string
  students_count: number
  students: Student[]
}

export default function AssignmentsPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [expandedTeacher, setExpandedTeacher] = useState<number | null>(null)
  const [selectedStudent, setSelectedStudent] = useState<Record<number, string>>({})

  const { data: teachersData, isLoading } = useQuery({
    queryKey: ['admin-assignments'],
    queryFn: () => adminApi.assignments.list().then((r) => r.data.data as Teacher[]),
  })

  const { data: unassignedData } = useQuery({
    queryKey: ['admin-users-students-unassigned'],
    queryFn: () => adminApi.users.list({ role: 'student', unassigned: 1, per_page: 500 }).then((r) => r.data.data as Student[]),
  })

  const teachers = teachersData ?? []
  const unassigned = unassignedData ?? []

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-assignments'] })
    qc.invalidateQueries({ queryKey: ['admin-users-students-unassigned'] })
  }

  const assignMut = useMutation({
    mutationFn: ({ teacherId, studentId }: { teacherId: number; studentId: number }) =>
      adminApi.assignments.assign({ teacher_id: teacherId, student_id: studentId }),
    onSuccess: (_, vars) => {
      toast.success(t('common.success'))
      setSelectedStudent((prev) => ({ ...prev, [vars.teacherId]: '' }))
      invalidate()
    },
    onError: () => toast.error(t('common.error')),
  })

  const unassignMut = useMutation({
    mutationFn: (studentId: number) => adminApi.assignments.unassign(studentId),
    onSuccess: () => { toast.success(t('common.success')); invalidate() },
    onError: () => toast.error(t('common.error')),
  })

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t('common.loading')}</div>
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.assignments')}</h1>

      <div className="space-y-2">
        {teachers.length === 0 && (
          <p className="py-12 text-center text-muted-foreground">{t('common.noData')}</p>
        )}
        {teachers.map((teacher) => (
          <div key={teacher.id} className="rounded-lg border overflow-hidden">
            <div
              className="flex items-center justify-between px-4 py-3 bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => setExpandedTeacher(expandedTeacher === teacher.id ? null : teacher.id)}
            >
              <div className="flex items-center gap-3">
                <span className="font-medium">{teacher.name}</span>
                <span className="text-sm text-muted-foreground">{teacher.email}</span>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={teacher.students_count >= 100 ? 'destructive' : 'default'}>
                  {teacher.students_count} / 100
                </Badge>
                {expandedTeacher === teacher.id
                  ? <ChevronUp className="h-4 w-4" />
                  : <ChevronDown className="h-4 w-4" />}
              </div>
            </div>

            {expandedTeacher === teacher.id && (
              <div className="p-4 space-y-4">
                {/* Assign new student */}
                {teacher.students_count < 100 && unassigned.length > 0 && (
                  <div className="flex gap-2 items-center">
                    <Select
                      value={selectedStudent[teacher.id] ?? ''}
                      onValueChange={(v) => setSelectedStudent((prev) => ({ ...prev, [teacher.id]: v }))}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder={t('assignments.selectStudent')} />
                      </SelectTrigger>
                      <SelectContent>
                        {unassigned.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name} — {s.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      disabled={!selectedStudent[teacher.id] || assignMut.isPending}
                      onClick={() => assignMut.mutate({ teacherId: teacher.id, studentId: Number(selectedStudent[teacher.id]) })}
                    >
                      <UserPlus className="h-4 w-4 me-1" /> {t('common.add')}
                    </Button>
                  </div>
                )}

                {/* Assigned students */}
                {teacher.students.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('common.noData')}</p>
                ) : (
                  <div className="rounded border divide-y">
                    {teacher.students.map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span>{s.name}</span>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => unassignMut.mutate(s.id)}
                          disabled={unassignMut.isPending}
                        >
                          <UserMinus className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
