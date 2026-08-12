import { cn } from '@/lib/utils';

export const GUEST_SITE_NAME = 'رحلة المعرفة بمهارات المستقبل';
export const GUEST_LOGO_SRC = '/branding/logo.png';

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
        'flex flex-col bg-gradient-to-b from-[#f7faf9] to-white text-[#244450]',
        preview ? 'h-full min-h-[420px] rounded-xl border overflow-hidden' : 'min-h-screen',
        className,
      )}
    >
      <header className="flex items-center justify-center gap-3 px-6 py-5 border-b border-[#38a093]/20">
        <img src={GUEST_LOGO_SRC} alt={GUEST_SITE_NAME} className="h-12 object-contain" />
        <span className="text-lg font-bold tracking-tight">{GUEST_SITE_NAME}</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-10 text-center max-w-2xl mx-auto w-full">
        {title ? (
          <h1 className="text-3xl sm:text-4xl font-bold leading-relaxed text-[#244450]">{title}</h1>
        ) : null}
        {description ? (
          <p className="text-base sm:text-lg leading-relaxed text-[#244450]/80 whitespace-pre-wrap">{description}</p>
        ) : null}
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title ?? ''}
            className="mt-2 max-h-[min(50vh,420px)] w-full max-w-lg object-contain rounded-lg"
          />
        ) : null}
      </main>
    </div>
  );
}
