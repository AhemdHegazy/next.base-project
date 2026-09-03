/**
 * Public landing page for the Rigid ERP.
 *
 * Route: `/` (unauthenticated).
 *
 * Layout mirrors the reference design pattern the stakeholder shared:
 * sticky header with nav, hero slider, About, a 1-plus-2x2 services
 * section, Why Choose Us, and a footer. Login is unified into the
 * shared `/auth` screen for managers, accountants, and engineers;
 * only the dedicated Admin login is surfaced separately.
 *
 * All imagery is pulled from the Rigid brand asset kit in
 * `public/assets/brand/`. Because those live under `public/`, Vite
 * serves them at the root path (`/assets/brand/...`) — no imports
 * needed, no bundler hash.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Building2,
  Globe2,
  HardHat,
  LineChart,
  LogIn,
  Ruler,
  ShieldCheck,
  Users,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel';
import { cn } from '@/lib/utils';

// Brand asset paths — these live under `public/assets/brand/` and are
// served by Vite at the root. Changing which photo appears on which
// slide is just a matter of editing the URL here.
const BRAND = {
  logo: '/assets/brand/logos/logo-full-horizontal.png',
  logoLight: '/assets/brand/logos/logo-full-dark-bg.png',
  heroSkyline: '/assets/brand/backgrounds/skyline.jpg',
  heroCommercial: '/assets/brand/projects/commercial-admin-building.jpg',
  heroStepsPark: '/assets/brand/projects/steps-business-park.jpg',
  serviceBim: '/assets/brand/projects/bim-engineering.png',
} as const;

const HERO_SLIDES = [
  {
    id: 'hero-skyline',
    image: BRAND.heroSkyline,
    eyebrow: 'Rigid Engineering',
    title: 'Engineering excellence you can trust.',
    subtitle:
      'For over three decades we have delivered innovative, precise, and reliable solutions across every engineering discipline.',
  },
  {
    id: 'hero-commercial',
    image: BRAND.heroCommercial,
    eyebrow: 'Structural · Steel · Concrete',
    title: 'Designs built to outlast their surroundings.',
    subtitle:
      'From multi-story towers to industrial facilities, our designs balance elegance, economy, and structural integrity.',
  },
  {
    id: 'hero-steps',
    image: BRAND.heroStepsPark,
    eyebrow: 'Site Supervision',
    title: 'On-site expertise from foundation to handover.',
    subtitle:
      'Our resident engineers lead approvals, inspections, and quality control so the project you signed is the project you receive.',
  },
] as const;

const FEATURED_SERVICE = {
  icon: Ruler,
  title: 'Multidisciplinary Design',
  image: BRAND.serviceBim,
  description:
    "Our team has engineered projects ranging from simple multi-story buildings to complex multi-million-dollar developments. We deliver complete design packages — structural, MEP, and architectural — that are elegant, economical, and fit for purpose.",
  bullets: [
    'Structural · Concrete · Steel design',
    'MEP and architectural coordination',
    'Value engineering and constructability reviews',
    'BIM deliverables across every discipline',
  ],
} as const;

const GRID_SERVICES = [
  {
    icon: HardHat,
    title: 'Site Supervision',
    description:
      'Resident engineers oversee civil, architectural, and MEP execution — approving shop drawings, auditing materials, and verifying installation.',
  },
  {
    icon: ShieldCheck,
    title: 'Quality Assurance',
    description:
      'Independent QA/QC audits, testing coordination, and non-conformance tracking to keep every milestone compliant.',
  },
  {
    icon: Building2,
    title: 'Value Engineering',
    description:
      'Design-stage reviews that reduce construction cost without compromising structural integrity or client intent.',
  },
  {
    icon: LineChart,
    title: 'Project Management',
    description:
      'Schedule, cost, and scope control across the full project lifecycle, anchored in clear reporting cadences.',
  },
] as const;

const WHY_CHOOSE = [
  {
    icon: Award,
    title: 'Expertise',
    body:
      'Our team brings unrivalled academic credentials and hands-on experience, ensuring the highest level of technical proficiency.',
  },
  {
    icon: Users,
    title: 'Client-Centric',
    body:
      "Our clients' needs are at the forefront of everything we do — we tailor solutions that exceed expectations.",
  },
  {
    icon: Globe2,
    title: 'Global Perspective',
    body:
      'Active across multiple regions, we bring international best practices to every local project we touch.',
  },
  {
    icon: ShieldCheck,
    title: 'Reliability',
    body:
      'Our processes and governance mean the deadlines we quote are the deadlines we meet.',
  },
] as const;

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Services', href: '#services' },
  { label: 'Why Us', href: '#why' },
  { label: 'Contact', href: '#contact' },
];

export default function LandingPage() {
  // ---------- Preloader ----------
  // Shown on initial mount, fades out after 600ms. Gives a moment for
  // fonts + the hero image to arrive so the first frame isn't jarring.
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, []);

  // ---------- Hero carousel auto-advance ----------
  const [heroApi, setHeroApi] = useState<CarouselApi>();
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    if (!heroApi) return;

    const onSelect = () => setHeroIndex(heroApi.selectedScrollSnap());
    heroApi.on('select', onSelect);
    onSelect();

    const interval = setInterval(() => {
      heroApi.scrollNext();
    }, 5500);

    return () => {
      heroApi.off('select', onSelect);
      clearInterval(interval);
    };
  }, [heroApi]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Preloader visible={loading} />

      <SiteHeader />

      <main>
        <Hero api={heroApi} setApi={setHeroApi} activeIndex={heroIndex} />

        <AboutSection />

        <ServicesSection />

        <WhyChooseSection />

        <LoginCtaSection />
      </main>

      <SiteFooter />
    </div>
  );
}

// ----------------------------------------------------------------
// Preloader
// ----------------------------------------------------------------
function Preloader({ visible }: { visible: boolean }) {
  return (
    <div
      aria-hidden={!visible}
      className={cn(
        'fixed inset-0 z-[100] flex items-center justify-center bg-background transition-opacity duration-500',
        visible ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-muted border-t-primary" />
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Loading
        </p>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------
// Header
// ----------------------------------------------------------------
function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center">
          <img
            src={BRAND.logo}
            alt="Rigid Engineering Consultants"
            className="h-9 w-auto"
          />
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map(link => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/auth">Employee</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/admin/login">
              <LogIn className="mr-2 h-4 w-4" />
              Admin
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

// ----------------------------------------------------------------
// Hero carousel
// ----------------------------------------------------------------
function Hero({
  api,
  setApi,
  activeIndex,
}: {
  api: CarouselApi | undefined;
  setApi: (api: CarouselApi) => void;
  activeIndex: number;
}) {
  return (
    <section id="home" className="relative">
      <Carousel
        setApi={setApi}
        opts={{ loop: true }}
        className="w-full"
      >
        <CarouselContent>
          {HERO_SLIDES.map(slide => (
            <CarouselItem key={slide.id} className="relative">
              <div
                className="relative h-[70vh] min-h-[520px] w-full bg-cover bg-center"
                style={{ backgroundImage: `url(${slide.image})` }}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-primary/90 via-primary/60 to-primary/10" />
                <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
                  <div className="max-w-2xl text-primary-foreground">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] opacity-90">
                      {slide.eyebrow}
                    </p>
                    <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                      {slide.title}
                    </h1>
                    <p className="mt-5 max-w-xl text-base leading-relaxed opacity-90 sm:text-lg">
                      {slide.subtitle}
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                      <Button asChild size="lg" variant="secondary">
                        <Link to="/admin/login">
                          <LogIn className="mr-2 h-4 w-4" />
                          Admin Login
                        </Link>
                      </Button>
                      <Button
                        asChild
                        size="lg"
                        variant="outline"
                        className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                      >
                        <Link to="/auth">
                          <Users className="mr-2 h-4 w-4" />
                          Employee Login
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>

      {/* Slide indicators */}
      <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2">
        {HERO_SLIDES.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Go to slide ${idx + 1}`}
            onClick={() => api?.scrollTo(idx)}
            className={cn(
              'pointer-events-auto h-1.5 rounded-full transition-all',
              idx === activeIndex ? 'w-8 bg-white' : 'w-4 bg-white/50 hover:bg-white/75',
            )}
          />
        ))}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------
// About
// ----------------------------------------------------------------
function AboutSection() {
  return (
    <section id="about" className="border-b border-border/60 bg-background py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-16">
          <div className="lg:col-span-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              About Us
            </p>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Engineering excellence you can trust.
            </h2>
          </div>
          <div className="space-y-4 text-base leading-relaxed text-muted-foreground lg:col-span-7">
            <p>
              For over 30 years, our consultancy has delivered innovative, precise,
              and reliable solutions across diverse engineering sectors. Our
              expertise and commitment ensure exceptional results tailored to every
              client's vision.
            </p>
            <p>
              Our in-house teams cover structural, architectural, MEP, and project
              management disciplines — so a single point of contact owns the full
              lifecycle from concept to handover.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------
// Services — 1 featured + 2×2 grid
// ----------------------------------------------------------------
function ServicesSection() {
  const FeaturedIcon = FEATURED_SERVICE.icon;

  return (
    <section id="services" className="bg-muted/40 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Our Services
          </p>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            End-to-end engineering under one roof.
          </h2>
          <p className="mt-4 text-base text-muted-foreground">
            Design, supervise, and manage — every discipline handled by a single
            integrated team.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: featured service, full height */}
          <Card className="overflow-hidden border-border/60 shadow-sm">
            <div
              className="h-48 w-full bg-cover bg-center lg:h-56"
              style={{ backgroundImage: `url(${FEATURED_SERVICE.image})` }}
            />
            <CardContent className="p-6 lg:p-8">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FeaturedIcon className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight">
                  {FEATURED_SERVICE.title}
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {FEATURED_SERVICE.description}
              </p>
              <ul className="mt-5 space-y-2">
                {FEATURED_SERVICE.bullets.map(bullet => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2 text-sm text-foreground"
                  >
                    <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                    {bullet}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Right: 2×2 grid of smaller services */}
          <div className="grid gap-6 sm:grid-cols-2">
            {GRID_SERVICES.map(service => {
              const Icon = service.icon;
              return (
                <Card
                  key={service.title}
                  className="flex flex-col border-border/60 shadow-sm transition-shadow hover:shadow-md"
                >
                  <CardContent className="flex flex-1 flex-col p-6">
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mb-2 text-base font-semibold tracking-tight">
                      {service.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {service.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------
// Why choose us
// ----------------------------------------------------------------
function WhyChooseSection() {
  return (
    <section id="why" className="bg-background py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Why Choose Us
          </p>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Built on expertise, trust, and delivery.
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_CHOOSE.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-lg border border-border/60 bg-card p-6 transition-colors hover:border-primary/40"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mb-2 text-base font-semibold">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------
// Login CTA band
// ----------------------------------------------------------------
function LoginCtaSection() {
  return (
    <section id="contact" className="bg-primary py-16 text-primary-foreground">
      <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Ready to continue your work?
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base opacity-90">
          Sign in to access timesheets, projects, and reports. Choose the
          portal that matches your role.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
            <Link to="/admin/login">
              <LogIn className="mr-2 h-5 w-5" />
              Admin Login
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="w-full border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:w-auto"
          >
            <Link to="/auth">
              <Users className="mr-2 h-5 w-5" />
              Employee Login
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------
// Footer
// ----------------------------------------------------------------
function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-card py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
          <img
            src={BRAND.logo}
            alt="Rigid Engineering Consultants"
            className="h-8 w-auto"
          />

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {NAV_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Rigid. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
