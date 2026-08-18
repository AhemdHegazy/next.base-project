import { useEffect, useState } from 'react'
import * as LucideIcons from 'lucide-react'
import { ChevronDown, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { LangProvider, useLang } from '@/contexts/LangContext'
import { formatNumber } from '@/lib/format-ar';
import { laravelGet } from '@/integrations/laravel/client'
import { RoleAccessSection, scrollToAccessSection } from '@/components/landing/RoleAccessSection'

// ── Content data ────────────────────────────────────────────────────────────
/** Fallback icons when a category name matches the seeded domains. */
const CATEGORY_ICON_BY_NAME: Record<string, string> = {
  'المهارات الذهنية': '/branding/icons/mental-skills.png',
  'المهارات الرقمية': '/branding/icons/digital-skills.png',
  'المهارات الشخصية': '/branding/icons/personal-skills.png',
  'المهارات الاجتماعية': '/branding/icons/social-skills.png',
}

const CATEGORY_ICON_FALLBACKS = [
  '/branding/icons/mental-skills.png',
  '/branding/icons/digital-skills.png',
  '/branding/icons/personal-skills.png',
  '/branding/icons/social-skills.png',
]

function categoryIcon(nameAr: string, index: number): string {
  return CATEGORY_ICON_BY_NAME[nameAr] ?? CATEGORY_ICON_FALLBACKS[index % CATEGORY_ICON_FALLBACKS.length]
}

const METHODOLOGY_ITEMS = [
  {
    title: 'المهارات الذهنية',
    desc: '10 فقرات تقيس قدرة الطالب على التفكير النقدي والتحليلي والإبداعي، وحل المشكلات المعقدة، واتخاذ القرارات الرشيدة؛ بما يضمن التعامل مع مواقف جديدة بمرونة وابتكار.',
    icon: '💡',
  },
  {
    title: 'المهارات الرقمية',
    desc: '10 فقرات تقيس قدرة الطالب على التعامل مع التقنية، وإدارة المعلومات، وضمان الاستخدام الآمن والمسؤول للأدوات الرقمية، إلى جانب توظيفها في التعلم والإنتاجية.',
    icon: '💻',
  },
  {
    title: 'المهارات الشخصية',
    desc: '10 فقرات تقيس قدرة الطالب على إدارة الذات — المرونة، الانضباط، المبادرة، والقدرة على التعلم المستمر.',
    icon: '🌱',
  },
  {
    title: 'المهارات الاجتماعية',
    desc: '10 فقرات تغطي مهارات التواصل الفعّال، التعاون، العمل بروح الفريق، والقدرة على بناء علاقات إيجابية؛ بما يعزز المواطنة الفاعلة والمسؤولية المجتمعية.',
    icon: '🤝',
  },
]

/**
 * Footer social marks. The set is fixed because each platform needs its own
 * glyph — admins control the URL and visibility, not which platforms exist.
 */
const SOCIAL_PLATFORMS: { key: 'x' | 'instagram' | 'linkedin' | 'youtube'; label: string; icon: JSX.Element }[] = [
  {
    key: 'x',
    label: 'X (Twitter)',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    key: 'instagram',
    label: 'Instagram',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    ),
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    ),
  },
  {
    key: 'youtube',
    label: 'YouTube',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
]

const JOURNEY_STATIONS = [
  {
    key: 'journey.s1',
    icon: '/branding/icons/mental-skills.png',
    hoursKey: 'journey.s1.hours',
    color: 'border-t-[#38a093]',
    badge: 'bg-[#38a093]',
    glow: 'hover:shadow-[0_16px_48px_rgba(56,160,147,0.25)]',
  },
  {
    key: 'journey.s2',
    icon: '/branding/icons/digital-skills.png',
    hoursKey: 'journey.s2.hours',
    color: 'border-t-[#e86a4a]',
    badge: 'bg-[#e86a4a]',
    glow: 'hover:shadow-[0_16px_48px_rgba(232,106,74,0.25)]',
  },
  {
    key: 'journey.s3',
    icon: '/branding/icons/personal-skills.png',
    hoursKey: 'journey.s3.hours',
    color: 'border-t-[#f4a361]',
    badge: 'bg-[#f4a361]',
    glow: 'hover:shadow-[0_16px_48px_rgba(244,163,97,0.25)]',
  },
]

const SKILL_DIMENSIONS = [
  {
    key: 'skills.s1',
    icon: '/branding/icons/social-skills.png',
    gradient: 'from-[#38a093] to-[#244450]',
  },
  {
    key: 'skills.s2',
    icon: '/branding/icons/mental-skills.png',
    gradient: 'from-[#244450] to-[#526a74]',
  },
  {
    key: 'skills.s3',
    icon: '/branding/icons/personal-skills.png',
    gradient: 'from-[#526a74] to-[#38a093]',
  },
  {
    key: 'skills.s4',
    icon: '/branding/icons/digital-skills.png',
    gradient: 'from-[#e86a4a] to-[#f4a361]',
  },
]

const HOW_STEPS = [
  { step: '01', key: 'how.s1', icon: '🚀' },
  { step: '02', key: 'how.s2', icon: '🎯' },
  { step: '03', key: 'how.s3', icon: '📚' },
  { step: '04', key: 'how.s4', icon: '✨' },
]

const STATION_ACTIVITIES = [
  {
    station: 'المحطة الأولى',
    subtitle: 'الاكتشاف والحافزية',
    color: '#38a093',
    cols: 4,
    items: [
      { title: 'اللقاء التعريفي', desc: 'لقاء تعريفي بالمشروع يُقدم للطلاب الموهوبين من قِبل ميسري المبادرة بإشراف المنسقين.' },
      { title: 'مجالس السفراء', desc: 'لقاءات قبلية تقدمها سفراء المهارات للطلاب المنضمين للبرنامج حول أثر المعرفة بالمهارات على شخصياتهم وحياتهم الواقعية وممارساتهم العلمية بغرض رفع حافزيتهم نحو المعرفة بالمهارات والاندماج في رحلة البرنامج.' },
      { title: 'القياس المهاري القبلي', desc: 'قياس مهاري قبلي يقوم به الطالب بشكل ذاتي على المنصة بغرض تقييم مهارات المستقبل للطلاب.' },
      { title: 'مساحات التأمل', desc: 'قراءة تأملية من الطلاب لنتائج القياس المهاري بإشراف وتوجيه الميسرين للطلاب بعد تأديتهم القياس القبلي للمهارات حول كيفية استثمار نقاط القوة ومعالجة نقاط التحسين وعكس ذلك في الخطة المهارية للطالب.' },
    ],
  },
  {
    station: 'المحطة الثانية',
    subtitle: 'الفهم والاكتساب',
    color: '#e86a4a',
    cols: 3,
    items: [
      { title: 'القراءة الموجهة', desc: 'ممارسة تفاعلية داخل المنصة، يقوم بها الطالب بشكل ذاتي تمكنه من استكشاف المحتوى المعرفي لمهارات المستقبل، وتدوين الأسئلة والاستفسارات والرجوع بها لفريق الدعم المكون من سفراء المهارات والميسرين.' },
      { title: 'ورش التأهيل', desc: '4 ورش تأهيلية يقدمها الميسرون للطلاب بدعم سفراء المهارات حول مجالات المهارات الأربع.' },
      { title: 'الخطط المهارية المعتمدة', desc: 'خطة رقمية تنفذ من قبل الطلاب بشكل ذاتي يشرف عليها الميسر.' },
    ],
  },
  {
    station: 'المحطة الثالثة',
    subtitle: 'الانعكاس والتأثير',
    color: '#4a7ebf',
    cols: 3,
    items: [
      { title: 'مجتمعات التطبيق المهاري', desc: 'لقاءات رقمية تفاعلية تجمع الطلاب لتطبيق المهارات عملياً من خلال اختيار مشكلة ووضع الحلول لها تسهم في تحويل المعرفة النظرية إلى ممارسة ملموسة عبر التبادل المعرفي للمهارات، وتقديم التغذية الراجعة، وإنتاج حلول تعكس المهارات المكتسبة يشرف عليها الميسرون وسفراء المهارات.' },
      { title: 'منتجات المعرفة بالمهارات', desc: 'عدد 5 بودكاست مرشحة من قبل الإدارات التعليمية وفق معايير ترشيح معتمدة تحقق هدف البرنامج وتمكن من ممارسة المهارات أثناء تنفيذها.' },
      { title: 'القياس المهاري البعدي', desc: 'قياس مهاري بعدي يقوم به الطالب بشكل ذاتي على المنصة بغرض تقييم مهارات المستقبل للطلاب وملاحظة مستوى التقدم.' },
    ],
  },
]

function JourneyActivities() {
  const [active, setActive] = useState(0)
  const station = STATION_ACTIVITIES[active]

  return (
    <section className="py-20 px-4 bg-gray-50">
      <div className="max-w-7xl mx-auto">
        {/* Section header */}
        <div className="text-right mb-10">
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-widest mb-1">وصف أنشطة رحلة المستفيد</p>
          <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: station.color }}>
            {station.station} : {station.subtitle}
          </h2>
        </div>

        {/* Station tabs */}
        <div className="flex gap-3 mb-10 flex-wrap">
          {STATION_ACTIVITIES.map((s, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              className="px-5 py-2.5 rounded-full text-sm font-bold transition-all duration-300 border-2"
              style={
                active === i
                  ? { backgroundColor: s.color, borderColor: s.color, color: '#fff', boxShadow: `0 4px 16px ${s.color}50` }
                  : { backgroundColor: 'transparent', borderColor: s.color, color: s.color }
              }
            >
              {s.station}
            </button>
          ))}
        </div>

        {/* Activity cards grid */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${station.cols === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-5`}>
          {station.items.map((item, i) => (
            <div
              key={i}
              className="group bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 hover:-translate-y-2 transition-all duration-300"
              style={{ ['--accent' as string]: station.color }}
            >
              {/* Top accent stripe */}
              <div className="h-1.5 w-full" style={{ backgroundColor: station.color }} />
              <div className="p-5">
                {/* Number badge */}
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold mb-4"
                  style={{ backgroundColor: station.color }}
                >
                  {i + 1}
                </div>
                <h4
                  className="font-bold text-base mb-3 leading-snug"
                  style={{ color: station.color }}
                >
                  {item.title}
                </h4>
                <p className="text-sm text-gray-600 leading-relaxed">{item.desc}</p>
              </div>
              {/* Bottom glow on hover */}
              <div
                className="h-0.5 w-0 group-hover:w-full transition-all duration-500"
                style={{ backgroundColor: station.color }}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Site config hook ─────────────────────────────────────────────────────────
interface StatCard { key: string; label_ar: string; label_en: string | null; value: number; icon_key: string; color: string }
interface PartnerItem { id: number; name_ar: string; name_en: string | null; logo_url: string | null; url: string | null }
interface LandingSkill { id: number; name_ar: string; name_en: string | null }
interface LandingCategory {
  id: number
  name_ar: string
  name_en: string | null
  color: string | null
  order: number
  skills: LandingSkill[]
}
interface SiteConfig {
  stats: StatCard[]
  partners: PartnerItem[]
  categories: LandingCategory[]
  /** Hidden rows are stripped server-side, so any key present is meant to show. */
  contact: { email?: string; location?: { ar: string; en: string | null; url: string | null }; phone?: string; whatsapp?: string }
  social: Partial<Record<'x' | 'instagram' | 'linkedin' | 'youtube', string>>
}

const EMPTY_CONFIG: SiteConfig = { stats: [], partners: [], categories: [], contact: {}, social: {} }

function useSiteConfig() {
  const [config, setConfig] = useState<SiteConfig>(EMPTY_CONFIG)
  useEffect(() => {
    // Goes through the shared client: the API is on its own origin, so the
    // relative fetch this replaced never resolved in dev.
    laravelGet<SiteConfig>('/public/site-config')
      .then(d => setConfig({ ...EMPTY_CONFIG, ...d }))
      .catch(err => { console.error(err); setConfig(EMPTY_CONFIG) })
  }, [])
  return config
}

/** Stat icons are admin-selected by name, so resolve them from the lucide namespace. */
function StatIcon({ name, className }: { name: string; className?: string }) {
  const Resolved = (LucideIcons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name]
    ?? LucideIcons.ClipboardList
  return <Resolved className={className} />
}

// ── FAQ hook ─────────────────────────────────────────────────────────────────
interface ApiFaq {
  id: number
  question_ar: string
  question_en?: string | null
  answer_ar: string
  answer_en?: string | null
}
/**
 * Admin-managed FAQ, ordered server-side, and the only source for the accordion —
 * there is no bundled copy to fall back on, so an admin who deactivates every row
 * empties the section. Goes through the shared client: the API is on its own origin,
 * so the relative fetch this replaced resolved against the frontend host and only
 * ever got back index.html.
 *
 * Null while the request is in flight so the section stays hidden instead of
 * flashing empty; `[]` once it settles empty or failed.
 */
function useFaqs() {
  const [faqs, setFaqs] = useState<ApiFaq[] | null>(null)
  useEffect(() => {
    laravelGet<ApiFaq[]>('/public/faqs')
      .then(d => setFaqs(Array.isArray(d) ? d : []))
      .catch(err => { console.error(err); setFaqs([]) })
  }, [])
  return faqs
}

// ── Inner component (uses useLang) ───────────────────────────────────────────
function LandingContent() {
  const { t, lang, setLang, isRtl } = useLang()
  const { stats, partners, categories, contact, social } = useSiteConfig()
  const faqs = useFaqs()

  // English is optional per row, so an untranslated entry falls back to the Arabic copy
  // rather than collapsing to an empty accordion row.
  const faqItems = (faqs ?? []).map(f => ({
    key: `faq-${f.id}`,
    q: (lang === 'en' ? f.question_en : f.question_ar) || f.question_ar,
    a: (lang === 'en' ? f.answer_en : f.answer_ar) || f.answer_ar,
  }))
  const [partnerApi, setPartnerApi] = useState<CarouselApi>()
  const [activePartnerIdx, setActivePartnerIdx] = useState(0)

  useEffect(() => {
    if (!partnerApi) return
    const onSelect = () => setActivePartnerIdx(partnerApi.selectedScrollSnap())
    partnerApi.on('select', onSelect)
    const timer = setInterval(() => partnerApi.scrollNext(), 3000)
    return () => {
      partnerApi.off('select', onSelect)
      clearInterval(timer)
    }
  }, [partnerApi])

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`min-h-screen bg-background text-foreground scroll-smooth${isRtl ? ' font-arabic' : ''}`}>

      {/* ── NAVBAR ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <>
            <img src="/branding/logo.png" alt="Future Skills" className="h-10 object-contain dark:hidden" />
            <img src="/branding/logo-w.png" alt="Future Skills" className="h-10 object-contain hidden dark:block" />
          </>
          <div className="flex items-center gap-2">
            <button
              className="hidden text-sm text-muted-foreground hover:text-foreground px-3 py-1 rounded-md transition-colors"
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            >
              {t('nav.lang')}
            </button>
            <a
              href="/docs"
              className="rounded-md px-3 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              دليل الاستخدام
            </a>
            <ThemeToggle />
            <Button
              size="sm"
              className="bg-[#e86a4a] hover:bg-[#e86a4a]/90 text-white"
              onClick={scrollToAccessSection}
            >
              {t('nav.login')}
            </Button>
          </div>
        </div>
      </header>

      {/* ── HERO ───────────────────────────────────────────────────────── */}
      <section
        id="hero"
        className="relative min-h-[90vh] flex items-center justify-center overflow-hidden"
        style={{ backgroundImage: 'url(/images/bg-1.png)', backgroundSize: 'cover', backgroundPosition: 'center' }}
      >
        {/* Dark overlay for readability */}
        <div className="absolute inset-0 bg-[#244450]/70 pointer-events-none" />
        {/* Subtle grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '60px 60px' }}
        />

        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
          <span className="inline-block px-4 py-1.5 rounded-full bg-[#e86a4a]/20 text-[#f5c1a2] text-sm font-medium mb-6 border border-[#e86a4a]/30 animate-pulse">
            برنامج رحلة المعرفة بمهارات المستقبل ✦
          </span>
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold text-white mb-6 leading-tight">
            {t('hero.title')}
          </h1>
          <p className="text-lg sm:text-xl text-[#c4cfcf] mb-10 mmmax-w-2xl mx-auto leading-relaxed">
            {t('hero.subtitle')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Button
              size="lg"
              className="bg-[#e86a4a] hover:bg-[#e86a4a]/90 hover:scale-105 hover:shadow-[0_8px_30px_rgba(232,106,74,0.4)] text-white px-8 py-6 text-lg rounded-xl shadow-lg transition-all duration-300"
              onClick={scrollToAccessSection}
            >
              {t('hero.cta')}
            </Button>
            <a
              href="#about"
              className="text-[#c4cfcf] hover:text-white transition-colors flex items-center gap-2 group"
            >
              {t('hero.learn')}
              <ChevronDown className="h-4 w-4 group-hover:translate-y-1 transition-transform duration-300" />
            </a>
          </div>
        </div>
        {/* scroll indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <ChevronDown className="h-6 w-6 text-[#c4cfcf]" />
        </div>
      </section>

      <RoleAccessSection />

      {/* ── SKILL BANNER CARDS ─────────────────────────────────────────── */}
      {categories.length > 0 && (
        <section className="py-12 px-4 bg-muted/40">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {categories.map((cat, index) => (
                <div
                  key={cat.id}
                  className="group flex flex-col items-center text-center p-6 rounded-2xl bg-card border border-border hover:-translate-y-2 hover:border-[#38a093] hover:scale-[1.03] hover:shadow-[0_12px_40px_rgba(56,160,147,0.18)] transition-all duration-300 cursor-default"
                >
                  <div className="mb-3 transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-1">
                    <img
                      src={categoryIcon(cat.name_ar, index)}
                      alt={cat.name_ar}
                      className="h-14 w-14 object-contain"
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                    />
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-3 transition-colors duration-300 group-hover:text-[#38a093]">
                    {(lang === 'en' && cat.name_en) ? cat.name_en : cat.name_ar}
                  </h3>
                  {cat.skills.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {cat.skills.map(skill => (
                        <span
                          key={skill.id}
                          className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs text-muted-foreground group-hover:border-[#38a093]/40 group-hover:text-foreground transition-colors duration-300"
                        >
                          {(lang === 'en' && skill.name_en) ? skill.name_en : skill.name_ar}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── METHODOLOGY ────────────────────────────────────────────────── */}
      <section id="about" className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className={isRtl ? 'order-2' : 'order-1'}>
              <img src="/branding/banner.png" alt="منهجية بناء القياس" className="w-full rounded-2xl shadow-xl object-contain hover:scale-[1.01] transition-transform duration-500" />
            </div>
            <div className={isRtl ? 'order-1' : 'order-2'}>
              <span className="text-sm font-medium text-[#38a093] uppercase tracking-wider">القياس المهاري للطلاب</span>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2 mb-3 leading-snug">
                منهجية بناء القياس
              </h2>
              <p className="text-muted-foreground mb-8 leading-relaxed">
                تضمّن القياس <strong>40 عبارة</strong> تقيس مستوى امتلاك طلبة المرحلة الثانوية الموهوبين لمهارات المستقبل من خلال أربعة مجالات رئيسية.
              </p>
              <div className="space-y-5">
                {METHODOLOGY_ITEMS.map(item => (
                  <div key={item.title} className="group flex gap-4 p-3 rounded-xl hover:bg-[#38a093]/5 transition-colors duration-300">
                    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-[#38a093]/10 border border-[#38a093]/30 flex items-center justify-center text-lg group-hover:bg-[#38a093]/20 group-hover:scale-110 group-hover:border-[#38a093]/60 transition-all duration-300">
                      {item.icon}
                    </div>
                    <div>
                      <h4 className="font-bold text-foreground mb-1 group-hover:text-[#38a093] transition-colors duration-300">{item.title}</h4>
                      <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── JOURNEY STATIONS ───────────────────────────────────────────── */}
      <section className="py-20 px-4 bg-muted/40">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <span className="text-sm font-medium text-[#38a093] uppercase tracking-wider">{t('journey.title')}</span>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2">{t('journey.subtitle')}</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {JOURNEY_STATIONS.map((s, i) => (
              <Card
                key={s.key}
                className={`group border-t-4 ${s.color} hover:-translate-y-3 ${s.glow} transition-all duration-300 cursor-default`}
              >
                <CardContent className="pt-6 pb-8 px-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5">
                      <img
                        src={s.icon}
                        alt=""
                        className="h-12 w-12 object-contain"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                      />
                    </div>
                    <span className={`text-xs font-bold text-white px-3 py-1 rounded-full ${s.badge} transition-transform duration-300 group-hover:scale-105`}>
                      المحطة {i + 1}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-[#38a093] transition-colors duration-300">{t(`${s.key}.title`)}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-4">{t(`${s.key}.desc`)}</p>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#38a093]">
                    <span className="group-hover:animate-spin inline-block transition-all duration-300">⏱</span>
                    <span>{t(s.hoursKey)}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── JOURNEY ROAD INFOGRAPHIC ───────────────────────────────────── */}
      <section className="py-16 px-4 bg-white overflow-hidden">
        <div className="max-w-6xl mx-auto">

          {/* Banner header */}
            <div className="text-right mb-10">
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-widest mb-1">وصف أنشطة رحلة المستفيد</p>
          <h2 className="text-3xl sm:text-4xl font-bold text-primary" >
          رحلة المعرفة بمهارات المستقبل{' '}
          <span className="text-[#38a093]">(35 ساعة)</span>
          </h2>
        </div>
          {/* Desktop layout */}
          <div className="hidden md:block">
            {/* Pins row */}
            <div className="grid grid-cols-3 gap-6 mb-0 relative z-10">
              {[
                { label: 'المحطة الأولى', color: '#38a093' },
                { label: 'المحطة الثانية', color: '#e86a4a' },
                { label: 'المحطة الثالثة', color: '#244450' },
              ].map((s) => (
                <div key={s.label} className="flex flex-col items-center">
                  {/* Pin circle */}
                  <div
                    className="w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-sm text-center shadow-2xl border-4 border-white leading-tight"
                    style={{ backgroundColor: s.color }}
                  >
                    {s.label}
                  </div>
                  {/* Pin tip */}
                  <div
                    className="w-0 h-0"
                    style={{
                      borderLeft: '10px solid transparent',
                      borderRight: '10px solid transparent',
                      borderTop: `18px solid ${s.color}`,
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Cards row */}
            <div className="grid grid-cols-3 gap-6 mt-6">
              {[
                {
                  label: 'المحطة الأولى', title: 'الاكتشاف والحافزية', hours: '4 ساعات',
                  color: '#38a093', image: '/images/Picture1.png',
                  activities: ['اللقاء التعريفي', 'مجالس السفراء', 'قياس مهاري قبلي', 'مساحات التأمل'],
                },
                {
                  label: 'المحطة الثانية', title: 'الفهم والاكتساب', hours: '14 ساعة',
                  color: '#e86a4a', image: '/images/Picture2.png',
                  activities: ['القراءة الموجهة', 'ورش التأهيل التفاعلية', 'الخطط المهارية المعتمدة'],
                },
                {
                  label: 'المحطة الثالثة', title: 'الانعكاس والتأثير', hours: '17 ساعة',
                  color: '#244450', image: '/images/Picture3.png',
                  activities: ['مجتمعات التطبيق المهاري', 'منتجات المعرفة (5 بودكاست)', 'قياس مهاري بعدي'],
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="group rounded-2xl overflow-hidden shadow-md hover:-translate-y-2 transition-all duration-300 border border-gray-100"
                  style={{}}
                >
               
                  {/* Title bar */}
                  <div className="py-3 px-4 text-white text-center font-bold text-base" style={{ backgroundColor: s.color }}>
                    {s.title}
                  </div>
                  {/* Hours badge */}
                  <div className="py-2 px-4 text-white text-center text-sm font-semibold" style={{ backgroundColor: `${s.color}cc` }}>
                    {s.hours}
                  </div>
                  {/* Activities */}
                  <div className="bg-gray-50 p-4">
                    <ul className="space-y-2">
                      {s.activities.map(a => (
                        <li key={a} className="flex items-start gap-2 text-sm text-gray-700">
                          <span className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Mobile: stacked cards */}
          <div className="md:hidden space-y-6">
            {[
              {
                label: 'المحطة الأولى', title: 'الاكتشاف والحافزية', hours: '4 ساعات',
                color: '#38a093', image: '/images/Picture1.png',
                activities: ['اللقاء التعريفي', 'مجالس السفراء', 'قياس مهاري قبلي', 'مساحات التأمل'],
              },
              {
                label: 'المحطة الثانية', title: 'الفهم والاكتساب', hours: '14 ساعة',
                color: '#e86a4a', image: '/images/Picture2.png',
                activities: ['القراءة الموجهة', 'ورش التأهيل التفاعلية', 'الخطط المهارية المعتمدة'],
              },
              {
                label: 'المحطة الثالثة', title: 'الانعكاس والتأثير', hours: '17 ساعة',
                color: '#244450', image: '/images/Picture3.png',
                activities: ['مجتمعات التطبيق المهاري', 'منتجات المعرفة (5 بودكاست)', 'قياس مهاري بعدي'],
              },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl overflow-hidden shadow-md border border-gray-100">
                <div className="py-2 px-4 text-white text-center font-bold text-sm" style={{ backgroundColor: s.color }}>{s.label}</div>
                <img src={s.image} alt={s.title} className="w-full h-36 object-cover" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
                <div className="py-3 px-4 text-white text-center font-bold" style={{ backgroundColor: s.color }}>{s.title} · {s.hours}</div>
                <div className="bg-gray-50 p-4">
                  <ul className="space-y-2">
                    {s.activities.map(a => (
                      <li key={a} className="flex items-start gap-2 text-sm text-gray-700">
                        <span className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                        {a}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── STATION ACTIVITIES DETAIL ───────────────────────────────────── */}
      <JourneyActivities />

      {/* ── SKILLS CAROUSEL ────────────────────────────────────────────── */}
      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <span className="text-sm font-medium text-[#e86a4a] uppercase tracking-wider">{t('skills.title')}</span>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2">{t('skills.subtitle')}</h2>
          </div>
          <Carousel opts={{ align: 'start', direction: isRtl ? 'rtl' : 'ltr' }} className="w-full">
            <CarouselContent>
              {SKILL_DIMENSIONS.map(s => (
                <CarouselItem key={s.key} className="md:basis-1/2 lg:basis-1/4">
                  <div className={`group relative h-full rounded-2xl bg-gradient-to-br ${s.gradient} p-6 text-white flex flex-col gap-4 min-h-[260px] overflow-hidden hover:scale-[0.96] hover:shadow-2xl transition-all duration-300 cursor-default`}>
                    {/* Shine overlay on hover */}
                    <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                    {/* Top-right decorative circle */}
                    <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full bg-white/5 group-hover:bg-white/10 transition-colors duration-300 pointer-events-none" />

                    <div className="transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5 relative z-10">
                      <img
                        src={s.icon}
                        alt=""
                        className="h-14 w-14 object-contain opacity-90 group-hover:opacity-100 transition-opacity duration-300"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                      />
                    </div>
                    <div className="relative z-10">
                      <h3 className="text-lg font-bold mb-2">{t(`${s.key}.title`)}</h3>
                      <p className="text-white/80 text-sm leading-relaxed group-hover:text-white/95 transition-colors duration-300">{t(`${s.key}.desc`)}</p>
                    </div>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            {/* The arrows default to `-left-12`/`-right-12` — 48px *outside* the
                track. Inside a `max-w-7xl` container that only leaves room once the
                viewport exceeds 1280 + 96px, so below `2xl` they overhang the page
                edge; keep them inset until there is genuinely room beside the track. */}
            <CarouselPrevious className="hidden sm:flex left-1 2xl:-left-12" />
            <CarouselNext className="hidden sm:flex right-1 2xl:-right-12" />
          </Carousel>
        </div>
      </section>

      {/* ── STATS ──────────────────────────────────────────────────────── */}
      <section
        className="py-20 px-4 relative overflow-hidden bg-[#244450]"
      >
        {/* Background ambient orbs */}
        <div className="absolute top-0 left-1/4 w-64 h-64 rounded-full bg-[#38a093]/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-48 h-48 rounded-full bg-[#e86a4a]/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-white">{t('stats.title')}</h2>
            <p className="text-[#c4cfcf] mt-2">{t('stats.subtitle')}</p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map(item => (
              <div
                key={item.key}
                className="group text-center p-6 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 hover:bg-white/20 hover:scale-105 hover:shadow-[0_8px_32px_rgba(56,160,147,0.25)] hover:border-white/40 transition-all duration-300 cursor-default"
              >
                <div className="mb-3 flex justify-center transition-transform duration-300 group-hover:scale-110" style={{ color: item.color }}>
                  <StatIcon name={item.icon_key} className="w-10 h-10 stroke-[1.5]" />
                </div>
                <p className="text-4xl font-bold text-white mb-1">
                  {formatNumber(item.value)}
                </p>
                <p className="text-[#c4cfcf] text-sm group-hover:text-white/90 transition-colors duration-300">
                  {lang === 'en' && item.label_en ? item.label_en : item.label_ar}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ───────────────────────────────────────────────── */}
      <section className="py-20 px-4 bg-muted/40">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <span className="text-sm font-medium text-[#38a093] uppercase tracking-wider">{t('how.title')}</span>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2">{t('how.subtitle')}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {HOW_STEPS.map((step, idx) => (
              <div key={step.key} className="relative">
                {/* connector line */}
                {idx < HOW_STEPS.length - 1 && (
                  <div className={`hidden lg:block absolute top-8 ${isRtl ? 'left-0 -translate-x-1/2' : 'right-0 translate-x-1/2'} w-1/2 h-0.5 bg-[#38a093]/30`} />
                )}
                <Card className="group text-center hover:-translate-y-2 hover:shadow-xl hover:shadow-[#38a093]/10 hover:border-[#38a093]/40 transition-all duration-300 cursor-default">
                  <CardContent className="pt-8 pb-6 px-4">
                    <div className="w-14 h-14 rounded-full bg-[#38a093]/10 border-2 border-[#38a093] flex items-center justify-center mx-auto mb-4 text-2xl group-hover:bg-[#38a093]/25 group-hover:scale-110 group-hover:shadow-[0_4px_16px_rgba(56,160,147,0.35)] transition-all duration-300">
                      {step.icon}
                    </div>
                    <span className="text-xs font-bold text-[#38a093] tracking-widest">{step.step}</span>
                    <h3 className="text-base font-bold text-foreground mt-1 mb-2 group-hover:text-[#38a093] transition-colors duration-300">{t(`${step.key}.title`)}</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">{t(`${step.key}.desc`)}</p>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ────────────────────────────────────────────────────────── */}
      {faqItems.length > 0 && (
      <section className="py-20 px-4">
        <div className="mmax-w-3xl mx-auto">
          <div className="text-center mb-14">
            <span className="text-sm font-medium text-[#e86a4a] uppercase tracking-wider">{t('faq.title')}</span>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2">{t('faq.subtitle')}</h2>
          </div>
          <Accordion type="single" collapsible className="space-y-3">
            {faqItems.map((item, idx) => (
              <AccordionItem
                key={item.key}
                value={`item-${idx}`}
                className="border border-border rounded-xl px-4 overflow-hidden hover:border-[#38a093]/40 hover:shadow-sm transition-all duration-300"
              >
                <AccordionTrigger className="text-start font-semibold text-foreground hover:no-underline hover:text-[#38a093] py-4 transition-colors duration-200">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed pb-4">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
      )}

      {/* ── PARTNERS ───────────────────────────────────────────────────── */}
      {partners.length > 0 && (
        <section className="py-16 px-4 bg-muted/40">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground">شركاء النجاح</h2>
              <p className="text-muted-foreground mt-2">نفخر بشراكاتنا الاستراتيجية في دعم مسيرة التعليم</p>
            </div>
            <Carousel
              setApi={setPartnerApi}
              opts={{ align: 'center', loop: true, direction: isRtl ? 'rtl' : 'ltr' }}
              className="w-full"
            >
              <CarouselContent className="-ml-4">
                {partners.map((partner, i) => {
                  const isActive = i === activePartnerIdx
                  const name = lang === 'en' && partner.name_en ? partner.name_en : partner.name_ar
                  const logo = (
                    <img
                      src={partner.logo_url ?? ''}
                      alt={name}
                      className={`max-h-14 w-auto object-contain transition-all duration-500 ${
                        isActive
                          ? 'grayscale-0 opacity-100 scale-110'
                          : 'grayscale opacity-50 hover:grayscale-0 hover:opacity-90 hover:scale-105'
                      }`}
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                    />
                  )
                  return (
                    <CarouselItem key={partner.id} className="pl-4 basis-1/2 sm:basis-1/3 md:basis-1/4 lg:basis-1/5">
                      <div className={`flex items-center justify-center h-24 px-4 rounded-xl transition-all duration-500 ${isActive ? 'bg-white/60 dark:bg-white/10 shadow-[0_4px_20px_rgba(56,160,147,0.2)] scale-105' : ''}`}>
                        {partner.url
                          ? <a href={partner.url} target="_blank" rel="noreferrer" aria-label={name}>{logo}</a>
                          : logo}
                      </div>
                    </CarouselItem>
                  )
                })}
              </CarouselContent>
              {/* See the skills carousel above: inset until `2xl` leaves room outside. */}
              <CarouselPrevious className="hidden sm:flex left-1 2xl:-left-12" />
              <CarouselNext className="hidden sm:flex right-1 2xl:-right-12" />
            </Carousel>
          </div>
        </section>
      )}

      {/* ── FOOTER ─────────────────────────────────────────────────────── */}
      <footer className="bg-[#1a3340] text-[#c4cfcf]">
        {/* Main footer body */}
        <div className="max-w-7xl mx-auto px-4 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">

            {/* Brand column */}
            <div className="lg:col-span-2 flex flex-col gap-5">
              <img
                src="/branding/logo-w.png"
                alt="مهارات المستقبل"
                className="h-12 object-contain self-start hover:scale-105 transition-transform duration-300"
                onError={e => { (e.target as HTMLImageElement).src = '/branding/logo.png' }}
              />
              <p className="text-sm text-[#8fa8b0] leading-relaxed max-w-sm">
                برنامج رحلة المعرفة بمهارات المستقبل — مبادرة وطنية لاكتشاف وتطوير مهارات طلبة المرحلة الثانوية الموهوبين، بالشراكة مع وزارة التعليم .
              </p>
              {/* Social links — only platforms the admin enabled and filled in */}
              <div className="flex items-center gap-3 mt-1">
                {SOCIAL_PLATFORMS.filter(p => social[p.key]).map(s => (
                  <a
                    key={s.key}
                    href={social[s.key]}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={s.label}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#38a093] flex items-center justify-center text-[#c4cfcf] hover:text-white transition-all duration-300 hover:scale-110 hover:shadow-[0_4px_12px_rgba(56,160,147,0.4)]"
                  >
                    {s.icon}
                  </a>
                ))}
              </div>
            </div>

            {/* Quick Links */}
            <div className="flex flex-col gap-4">
              <h4 className="text-white font-bold text-base border-b border-[#38a093]/40 pb-2">روابط سريعة</h4>
              <nav className="flex flex-col gap-3 text-sm">
                {[
                  { label: 'الرئيسية', href: '#hero' },
                  { label: 'رحلة المؤثر', href: '#about' },
                  { label: 'منهجية القياس', href: '#about' },
                  { label: 'كيف تعمل الرحلة', href: '#' },
                  { label: 'الأسئلة الشائعة', href: '#' },
                  { label: 'دليل الاستخدام', href: '/docs' },
                ].map(link => (
                  <a
                    key={link.label}
                    href={link.href}
                    className="text-[#8fa8b0] hover:text-[#38a093] hover:translate-x-1 rtl:hover:-translate-x-1 transition-all duration-200 flex items-center gap-2 group"
                  >
                    <span className="w-1 h-1 rounded-full bg-[#38a093]/50 group-hover:bg-[#38a093] transition-colors duration-200" />
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>

            {/* Contact / Login */}
            <div className="flex flex-col gap-4">
              <h4 className="text-white font-bold text-base border-b border-[#e86a4a]/40 pb-2">تواصل معنا</h4>
              {/* Hidden rows are stripped server-side, so presence means visible */}
              <div className="flex flex-col gap-3 text-sm text-white">
                {contact.email && (
                  <a href={`mailto:${contact.email}`} className="flex items-center gap-2 hover:text-[#38a093] transition-colors duration-200">
                    <Mail size={15} className="text-[#38a093] shrink-0" />
                    <span dir="ltr">{contact.email}</span>
                  </a>
                )}
                {contact.phone && (
                  <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-2 hover:text-[#38a093] transition-colors duration-200">
                    <Phone size={15} className="text-[#38a093] shrink-0" />
                    <span dir="ltr">{contact.phone}</span>
                  </a>
                )}
                {contact.whatsapp && (
                  <a
                    href={`https://wa.me/${contact.whatsapp}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 hover:text-[#38a093] transition-colors duration-200"
                  >
                    <MessageCircle size={15} className="text-[#38a093] shrink-0" />
                    <span dir="ltr">{contact.whatsapp}</span>
                  </a>
                )}
                {contact.location && (() => {
                  const label = lang === 'en' && contact.location.en ? contact.location.en : contact.location.ar
                  // Without a map link there is nothing to open, so it stays plain text.
                  return contact.location.url ? (
                    <a
                      href={contact.location.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:text-[#38a093] transition-colors duration-200"
                    >
                      <MapPin size={15} className="text-[#38a093] shrink-0" />
                      <span>{label}</span>
                    </a>
                  ) : (
                    <div className="flex items-center gap-2">
                      <MapPin size={15} className="text-[#38a093] shrink-0" />
                      <span>{label}</span>
                    </div>
                  )
                })()}
              </div>
              <button
                onClick={scrollToAccessSection}
                className="mt-2 w-full text-sm text-center py-2.5 rounded-xl border border-[#38a093]/50 text-[#38a093] hover:bg-[#38a093] hover:text-white hover:border-[#38a093] transition-all duration-300"
              >
                تسجيل الدخول
              </button>
              <button
                onClick={scrollToAccessSection}
                className="w-full text-sm text-center py-2.5 rounded-xl bg-[#e86a4a] text-white hover:bg-[#e86a4a]/90 hover:shadow-[0_4px_16px_rgba(232,106,74,0.35)] transition-all duration-300"
              >
                ابدأ رحلتك الآن
              </button>
            </div>
          </div>
        </div>

        {/* Footer bottom bar */}
        <div className="border-t border-[#2c4a58] bg-[#152b36]">
          <div className="max-w-7xl mx-auto px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5a7a85]">
            <span>© {new Date().getFullYear()} مهارات المستقبل. {t('footer.rights')}</span>
            <div className="flex items-center gap-1">
              <span className="text-[#38a093]">◆</span>
              <span>بالشراكة مع وزارة التعليم </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ── Export wrapped with LangProvider ─────────────────────────────────────────
export default function LandingPage() {
  return (
    <LangProvider>
      <LandingContent />
    </LangProvider>
  )
}
