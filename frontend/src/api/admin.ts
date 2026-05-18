import client from './client'

export const adminApi = {
  // Areas
  areas: {
    list: (p?: Record<string, unknown>) => client.get('/admin/areas', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/admin/areas', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/admin/areas/${id}`, d),
    remove: (id: number) => client.delete(`/admin/areas/${id}`),
  },
  // Departments
  departments: {
    list: (p?: Record<string, unknown>) => client.get('/admin/departments', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/admin/departments', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/admin/departments/${id}`, d),
    remove: (id: number) => client.delete(`/admin/departments/${id}`),
  },
  // Schools
  schools: {
    list: (p?: Record<string, unknown>) => client.get('/admin/schools', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/admin/schools', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/admin/schools/${id}`, d),
    remove: (id: number) => client.delete(`/admin/schools/${id}`),
  },
  // Users
  users: {
    list: (p?: Record<string, unknown>) => client.get('/admin/users', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/admin/users', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/admin/users/${id}`, d),
    remove: (id: number) => client.delete(`/admin/users/${id}`),
    activate: (id: number) => client.post(`/admin/users/${id}/activate`),
    deactivate: (id: number) => client.post(`/admin/users/${id}/deactivate`),
  },
  // Assignments
  assignments: {
    list: (p?: Record<string, unknown>) => client.get('/admin/assignments', { params: p }),
    assign: (d: { teacher_id: number; student_id: number }) => client.post('/admin/assignments', d),
    unassign: (studentId: number) => client.delete(`/admin/assignments/${studentId}`),
  },
  // Activities
  activities: {
    list: () => client.get('/admin/activities'),
    update: (id: number, d: Record<string, unknown>) => client.put(`/admin/activities/${id}`, d),
  },
  // Reports
  reports: {
    overview: () => client.get('/admin/reports/overview'),
    byArea: () => client.get('/admin/reports/by-area'),
    byTeacher: () => client.get('/admin/reports/by-teacher'),
  },
}
