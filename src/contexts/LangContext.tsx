import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import { translations, type Lang } from '@/lib/i18n'

interface LangContextType {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string) => string
  isRtl: boolean
}

const LangContext = createContext<LangContextType | undefined>(undefined)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return (localStorage.getItem('lang') as Lang) || 'ar'
    } catch {
      return 'ar'
    }
  })

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try { localStorage.setItem('lang', l) } catch { /* ignore */ }
  }, [])

  const t = useCallback((key: string): string => {
    return translations[lang][key] ?? translations['ar'][key] ?? key
  }, [lang])

  return (
    <LangContext.Provider value={{ lang, setLang, t, isRtl: lang === 'ar' }}>
      {children}
    </LangContext.Provider>
  )
}

export function useLang() {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang must be used within LangProvider')
  return ctx
}
