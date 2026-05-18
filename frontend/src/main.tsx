import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/theme/index.css'
import '@/i18n'
import App from './App.tsx'
import { useLocaleStore } from '@/stores/locale'

const { locale, dir } = useLocaleStore.getState()
document.documentElement.lang = locale
document.documentElement.dir = dir

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
