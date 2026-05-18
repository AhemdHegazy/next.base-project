import client from './client'

export const publicApi = {
  stats: () => client.get('/public/stats'),
}
