import { useLocaleStore } from '@/stores/locale'

export default function LangToggle({ className = '' }: { className?: string }) {
  const { locale, setLocale } = useLocaleStore()

  return (
    <button
      onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
      className={`px-3 py-1 rounded-md border border-primary/30 text-sm font-medium hover:bg-primary/10 transition-colors ${className}`}
      aria-label="Toggle language"
    >
      {locale === 'ar' ? 'EN' : 'عربي'}
    </button>
  )
}
