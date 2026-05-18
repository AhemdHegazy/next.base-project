import client from './client'

export const managerApi = {
  departments: {
    list: (p?: Record<string, unknown>) => client.get('/manager/departments', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/manager/departments', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/manager/departments/${id}`, d),
    remove: (id: number) => client.delete(`/manager/departments/${id}`),
  },
  schools: {
    list: (p?: Record<string, unknown>) => client.get('/manager/schools', { params: p }),
    create: (d: Record<string, unknown>) => client.post('/manager/schools', d),
    update: (id: number, d: Record<string, unknown>) => client.put(`/manager/schools/${id}`, d),
    remove: (id: number) => client.delete(`/manager/schools/${id}`),
  },
  teachers: {
    list: (p?: Record<string, unknown>) => client.get('/manager/teachers', { params: p }),
  },
  students: {
    list: (p?: Record<string, unknown>) => client.get('/manager/students', { params: p }),
  },
  reports: {
    overview: () => client.get('/manager/reports/overview'),
  },
}
