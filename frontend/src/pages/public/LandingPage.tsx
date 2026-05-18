import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { publicApi } from '@/api/public'
import LangToggle from '@/components/shared/LangToggle'
import { useLocaleStore } from '@/stores/locale'

interface Stats {
  students: number
  teachers: number
  schools: number
  areas: number
}

function useStats() {
  return useQuery({
    queryKey: ['public-stats'],
    queryFn: () => publicApi.stats().then((r) => r.data.data.stats as Stats),
    staleTime: 60_000,
  })
}

function Navbar() {
  const { t } = useTranslation()
  return (
    <nav className="fixed top-0 inset-x-0 z-50 bg-white/90 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/branding/logo.png" alt="BIS FutureSkill" className="h-10 object-contain" />
        </div>
        <div className="flex items-center gap-3">
          <LangToggle />
          <Link
            to="/login"
            className="bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            {t('landing.hero.login')}
          </Link>
        </div>
      </div>
    </nav>
  )
}

function HeroSection() {
  const { t } = useTranslation()
  return (
    <section
      className="relative min-h-screen flex items-center justify-center bg-cover bg-center"
      style={{ backgroundImage: 'url(/branding/bg3.jpg)' }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 to-black/40" />
      <div className="relative z-10 text-center text-white px-4 max-w-3xl mx-auto">
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold mb-6 leading-tight">
          {t('landing.hero.title')}
        </h1>
        <p className="text-lg sm:text-xl text-white/85 mb-10 leading-relaxed">
          {t('landing.hero.subtitle')}
        </p>
        <Link
          to="/login"
          className="inline-block bg-secondary text-secondary-foreground px-8 py-4 rounded-lg text-lg font-semibold hover:bg-secondary/90 transition-colors shadow-lg"
        >
          {t('landing.hero.cta')}
        </Link>
      </div>
    </section>
  )
}

function AboutSection() {
  const { t } = useTranslation()
  const { locale } = useLocaleStore()
  const isRtl = locale === 'ar'
  return (
    <section className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className={`grid md:grid-cols-2 gap-12 items-center ${isRtl ? '' : 'direction-ltr'}`}>
          <div>
            <h2 className="text-3xl font-bold text-foreground mb-6">{t('landing.about.title')}</h2>
            <p className="text-muted-foreground leading-relaxed text-lg">
              {t('landing.about.description')}
            </p>
          </div>
          <div className="rounded-2xl overflow-hidden shadow-xl">
            <img
              src="/images/journy-image.png"
              alt="Journey"
              className="w-full h-80 object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

const STATION_ICONS = [
  '/branding/icons/mental-skills.png',
  '/branding/icons/social-skills.png',
  '/branding/icons/digital-skills.png',
]

function JourneySection() {
  const { t } = useTranslation()
  const stations = [
    {
      key: 'station1',
      icon: STATION_ICONS[0],
      color: 'bg-blue-50 border-blue-200',
      badge: 'bg-primary text-primary-foreground',
    },
    {
      key: 'station2',
      icon: STATION_ICONS[1],
      color: 'bg-orange-50 border-orange-200',
      badge: 'bg-secondary text-secondary-foreground',
    },
    {
      key: 'station3',
      icon: STATION_ICONS[2],
      color: 'bg-green-50 border-green-200',
      badge: 'bg-green-600 text-white',
    },
  ]
  return (
    <section className="py-20 bg-muted/30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold text-center mb-12">{t('landing.journey.title')}</h2>
        <div className="grid sm:grid-cols-3 gap-8">
          {stations.map((s, i) => (
            <div
              key={s.key}
              className={`rounded-2xl border p-8 flex flex-col items-center text-center ${s.color} hover:shadow-lg transition-shadow`}
            >
              <span className={`${s.badge} text-xs font-bold px-3 py-1 rounded-full mb-4`}>
                {i + 1}
              </span>
              <img src={s.icon} alt="" className="h-16 w-16 object-contain mb-4" />
              <h3 className="text-lg font-bold mb-2">
                {t(`landing.journey.${s.key}.title`)}
              </h3>
              <p className="text-muted-foreground text-sm mb-3">
                {t(`landing.journey.${s.key}.desc`)}
              </p>
              <span className="text-xs font-medium text-primary">
                {t(`landing.journey.${s.key}.duration`)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function StatCard({ value, label }: { value: number | undefined; label: string }) {
  return (
    <div className="text-center">
      <div className="text-4xl font-bold text-primary mb-2">
        {value !== undefined ? value.toLocaleString('ar-SA') : '—'}
      </div>
      <div className="text-muted-foreground font-medium">{label}</div>
    </div>
  )
}

function StatsSection() {
  const { t } = useTranslation()
  const { data } = useStats()
  return (
    <section
      className="py-20 bg-cover bg-center relative"
      style={{ backgroundImage: 'url(/branding/bg4.jpg)' }}
    >
      <div className="absolute inset-0 bg-primary/85" />
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold text-center text-white mb-12">
          {t('landing.stats.title')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-white">
          <StatCard value={data?.students} label={t('landing.stats.students')} />
          <StatCard value={data?.teachers} label={t('landing.stats.teachers')} />
          <StatCard value={data?.schools} label={t('landing.stats.schools')} />
          <StatCard value={data?.areas} label={t('landing.stats.areas')} />
        </div>
      </div>
    </section>
  )
}

function HowItWorksSection() {
  const { t } = useTranslation()
  const steps = ['step1', 'step2', 'step3', 'step4']
  return (
    <section className="py-20 bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold text-center mb-12">{t('landing.howItWorks.title')}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map((step, i) => (
            <div key={step} className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold mb-4 shadow-md">
                {i + 1}
              </div>
              <h3 className="font-semibold mb-2">{t(`landing.howItWorks.${step}.title`)}</h3>
              <p className="text-muted-foreground text-sm">{t(`landing.howItWorks.${step}.desc`)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-border last:border-0">
      <button
        className="w-full py-4 flex items-center justify-between text-start font-medium hover:text-primary transition-colors"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span>{q}</span>
        <span className="text-xl leading-none ms-4">{open ? '−' : '+'}</span>
      </button>
      {open && <p className="pb-4 text-muted-foreground text-sm leading-relaxed">{a}</p>}
    </div>
  )
}

function FaqSection() {
  const { t } = useTranslation()
  const faqs = [1, 2, 3, 4, 5].map((n) => ({
    q: t(`landing.faq.q${n}`),
    a: t(`landing.faq.a${n}`),
  }))
  return (
    <section className="py-20 bg-muted/30">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold text-center mb-10">{t('landing.faq.title')}</h2>
        <div className="bg-white rounded-2xl shadow-sm p-6">
          {faqs.map((f, i) => (
            <FaqItem key={i} q={f.q} a={f.a} />
          ))}
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const { t } = useTranslation()
  return (
    <footer
      className="py-12 bg-cover bg-center relative"
      style={{ backgroundImage: 'url(/branding/bg5.jpg)' }}
    >
      <div className="absolute inset-0 bg-foreground/90" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6 text-white">
        <div className="flex items-center gap-3">
          <img src="/branding/logo-w.png" alt="BIS FutureSkill" className="h-10 object-contain" />
        </div>
        <p className="text-sm text-white/70">
          © 2026 {t('landing.footer.platform')} — {t('landing.footer.rights')}
        </p>
        <LangToggle className="border-white/30 text-white hover:bg-white/10" />
      </div>
    </footer>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main>
        <HeroSection />
        <AboutSection />
        <JourneySection />
        <StatsSection />
        <HowItWorksSection />
        <FaqSection />
      </main>
      <Footer />
    </div>
  )
}
