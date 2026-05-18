import axios from 'axios'

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api',
  headers: { Accept: 'application/json' },
})

client.interceptors.request.use((config) => {
  const auth = JSON.parse(localStorage.getItem('auth') ?? '{}')
  const token = auth?.state?.token
  const locale = JSON.parse(localStorage.getItem('locale') ?? '{}')?.state?.locale ?? 'ar'

  if (token) config.headers.Authorization = `Bearer ${token}`
  config.headers['Accept-Language'] = locale

  return config
})

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('auth')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  },
)

export default client
