import { BookOpen, Compass, Flag, MapPinned, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { borderBottomLeftRadius } from 'html2canvas/dist/types/css/property-descriptors/border-radius';

export const GUEST_SITE_NAME = 'رحلة المعرفة بمهارات المستقبل';
export const GUEST_LOGO_SRC = '/branding/logo.png';

/** Brand skill-domain marks — same assets as the landing skills section. */
const SKILL_ORBS = [
  { src: '/branding/icons/mental-skills.png', label: 'ذهنية', pos: 'guest-orb--tl' },
  { src: '/branding/icons/digital-skills.png', label: 'رقمية', pos: 'guest-orb--tr' },
  { src: '/branding/icons/personal-skills.png', label: 'شخصية', pos: 'guest-orb--bl' },
  { src: '/branding/icons/social-skills.png', label: 'اجتماعية', pos: 'guest-orb--br' },
] as const;

/** Journey beats for video intro/outro — order is the story. */
const JOURNEY_BEATS = [
  { Icon: MapPinned, label: 'أبدأ' },
  { Icon: BookOpen, label: 'أتعلّم' },
  { Icon: Compass, label: 'أتقدّم' },
  { Icon: Flag, label: 'أصل' },
] as const;

export interface GuestPageViewProps {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  /** When true, fills a framed preview panel instead of the full viewport. */
  preview?: boolean;
  className?: string;
}

export function GuestPageView({
  title,
  description,
  imageUrl,
  preview = false,
  className,
}: GuestPageViewProps) {
  return (
    <div
      dir="rtl"
      className={cn(
        'guest-page relative flex flex-col overflow-hidden text-[#244450]',
        preview ? 'guest-page--preview h-full min-h-[480px] rounded-xl border' : 'min-h-screen',
        className,
      )}
    >
      {/* Cinematic backdrop for screen recording */}
      <div className="guest-page__photo pointer-events-none absolute inset-0" aria-hidden />
      <div className="guest-page__wash pointer-events-none absolute inset-0" aria-hidden />
      <div className="guest-page__glow pointer-events-none absolute inset-0" aria-hidden />
      <div className="guest-page__vignette pointer-events-none absolute inset-0" aria-hidden />
      <div className="guest-page__sheen pointer-events-none absolute inset-0" aria-hidden />

      {/* Large skill orbs — readable on camera */}
      <div className="guest-page__constellation pointer-events-none absolute inset-0" aria-hidden>
        {SKILL_ORBS.map((orb, i) => (
          <div
            key={orb.src}
            className={cn('guest-orb', orb.pos)}
            style={{ ['--orb-delay' as string]: `${i * 0.35}s` }}
          >
            <img src={orb.src} alt="" className="guest-orb__img" />
            <span className="guest-orb__label">{orb.label}</span>
          </div>
        ))}
      </div>

      {/* Centered title-card stage — one composition for video frames */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="guest-stage guest-rise w-full max-w-3xl">
          <header className="flex flex-col items-center gap-3 pb-5 border-b border-[#38a093]/15">
            <div className="guest-logo-rig" >
              <img
                src={GUEST_LOGO_SRC}
                alt={GUEST_SITE_NAME}
                
                className="h-[88px] sm:h-[112px] object-contain"
              />
            </div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-[#38a093] guest-sparkle" aria-hidden />
              <p className="text-base sm:text-lg font-bold tracking-tight text-[#244450]">
                {GUEST_SITE_NAME}
              </p>
              <Sparkles className="h-4 w-4 text-[#e86a4a] guest-sparkle guest-sparkle--late" aria-hidden />
            </div>
          </header>

          <main className="flex flex-col items-center gap-4 pt-6 pb-2 text-center px-2 sm:px-6">
            {title ? (
              <h1 className="guest-rise guest-rise--2 text-[1.85rem] sm:text-4xl md:text-[2.75rem] font-bold leading-relaxed text-[#244450] max-w-xl">
                {title}
              </h1>
            ) : null}

            {description ? (
              <p className="guest-rise guest-rise--3 text-base sm:text-lg leading-relaxed text-[#244450]/75 whitespace-pre-wrap max-w-lg">
                {description}
              </p>
            ) : null}

            {imageUrl ? (
              <div className="guest-rise guest-rise--4 guest-hero-frame mt-2 w-full max-w-md">
                <img
                  src={imageUrl}
                  alt={title ?? ''}
                  className="max-h-[min(38vh,340px)] w-full object-contain rounded-xl"
                />
              </div>
            ) : null}

            {/* Journey ribbon — always visible so the frame never feels empty on camera */}
            <ol className="guest-rise guest-rise--5 guest-beats mt-3" aria-label="مراحل الرحلة">
              {JOURNEY_BEATS.map(({ Icon, label }, i) => (
                <li key={label} className="guest-beat" style={{ animationDelay: `${0.45 + i * 0.1}s` }}>
                  {i > 0 ? <span className="guest-beat__rail" aria-hidden /> : null}
                  <span className="guest-beat__node">
                    <Icon className="h-5 w-5" strokeWidth={1.85} aria-hidden />
                  </span>
                  <span className="guest-beat__label">{label}</span>
                </li>
              ))}
            </ol>
          </main>
        </div>
      </div>
    </div>
  );
}
