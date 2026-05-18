import client from './client'

export const studentApi = {
  journey: () => client.get('/student/journey'),
  grades: () => client.get('/student/grades'),
  teacher: () => client.get('/student/teacher'),
  progress: () => client.get('/student/progress'),
}
