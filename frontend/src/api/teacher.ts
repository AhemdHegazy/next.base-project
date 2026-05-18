import client from './client'

export const teacherApi = {
  students: {
    list: (p?: Record<string, unknown>) => client.get('/teacher/students', { params: p }),
    show: (id: number) => client.get(`/teacher/students/${id}`),
    grades: (id: number) => client.get(`/teacher/students/${id}/grades`),
  },
  activities: {
    list: () => client.get('/teacher/activities'),
  },
  grades: {
    submit: (d: { student_id: number; activity_id: number; score: number; notes?: string }) =>
      client.post('/teacher/grades', d),
    update: (id: number, d: { score: number; notes?: string }) =>
      client.put(`/teacher/grades/${id}`, d),
  },
  reports: {
    list: () => client.get('/teacher/reports'),
  },
}
