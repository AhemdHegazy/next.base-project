import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import i18n from '@/i18n'

export type Locale = 'ar' | 'en'

interface LocaleState {
  locale: Locale
  dir: 'rtl' | 'ltr'
  setLocale: (locale: Locale) => void
}

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: 'ar',
      dir: 'rtl',
      setLocale: (locale) => {
        const dir = locale === 'ar' ? 'rtl' : 'ltr'
        document.documentElement.lang = locale
        document.documentElement.dir = dir
        i18n.changeLanguage(locale)
        set({ locale, dir })
      },
    }),
    { name: 'locale' },
  ),
)
