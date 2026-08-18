import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Award, Download } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The passport/badge summary emitted by the backend's PassportSummaryResource.
 * Every students list, user detail and the student home map onto this one shape.
 */
export interface PassportSummary {
  has_passport: boolean;
  has_badge: boolean;
  total_score?: number | null;
  badge_url?: string | null;
  pdf_url?: string | null;
  passport_uuid?: string | null;
  passport_url?: string | null;
}

/**
 * `/passport/:uuid` is a route of THIS SPA, so link at it relative to wherever the
 * SPA is served. The server's absolute `passport_url` is built from
 * `config('app.frontend_url')`, which silently falls back to `APP_URL` — the API
 * origin — whenever FRONTEND_URL is missing from the backend .env, and then every
 * chip points at a host with no such route (404). Prefer the uuid; fall back to the
 * server url only when a caller supplies no uuid.
 */
function resolvePassportHref(passport: PassportSummary): string | null {
  if (passport.passport_uuid) return `/passport/${passport.passport_uuid}`;
  return passport.passport_url ?? null;
}

/**
 * Renders a student's earned passport (+ badge) as chips. Returns null when the
 * student has no passport yet, so it is safe to drop into any row or panel.
 * The badge chip opens a dialog showing the earned badge image full size.
 * TooltipProvider is already mounted app-wide in App.tsx.
 */
export function PassportBadge({
  passport,
  size = 'sm',
  studentName,
  to,
}: {
  passport?: PassportSummary | null;
  size?: 'sm' | 'lg';
  /** Shown in the badge dialog and used for the downloaded file name. */
  studentName?: string | null;
  /**
   * An in-app route to send the chip to instead of the public `/passport/:uuid`
   * document, navigated in the same tab. The student's own dashboard passes
   * `/passport` so the chip opens their passport page; staff views, which are
   * looking at someone else's passport, omit this and keep the uuid link.
   */
  to?: string;
}) {
  const [badgeOpen, setBadgeOpen] = useState(false);

  if (!passport?.has_passport) return null;
  const lg = size === 'lg';
  const href = to ?? resolvePassportHref(passport);
  const slug = (studentName || 'الطالب').trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-') || 'الطالب';

  const chip = (tone: 'emerald' | 'amber') =>
    cn(
      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 whitespace-nowrap transition-colors',
      tone === 'emerald'
        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
        : 'bg-amber-50 text-amber-700 hover:bg-amber-100',
      lg && 'px-3 py-1 text-sm',
    );

  /**
   * `to` is a route of this SPA, so it navigates in place; the public passport
   * document opens in a new tab, keeping a staff list on screen behind it.
   */
  const passportLink = (className: string, children: ReactNode) =>
    to ? (
      <Link to={to} onClick={(e) => e.stopPropagation()} className={className}>
        {children}
      </Link>
    ) : (
      <a
        href={href ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={className}
      >
        {children}
      </a>
    );

  return (
    <div dir="rtl" className={cn('flex items-center gap-2', lg && 'gap-3')}>
      {/* Passport chip */}
      <Tooltip>
        <TooltipTrigger asChild>
          {href ? (
            passportLink(
              chip('emerald'),
              <>
                <BadgeCheck className={cn('h-3.5 w-3.5 shrink-0', lg && 'h-4 w-4')} />
                جواز المعرفة
              </>,
            )
          ) : (
            <span className={chip('emerald')}>
              <BadgeCheck className={cn('h-3.5 w-3.5 shrink-0', lg && 'h-4 w-4')} />
              جواز المعرفة
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent>
          جواز المعرفة المهاري
          {passport.total_score != null ? ` — ${passport.total_score} نقطة` : ''}
        </TooltipContent>
      </Tooltip>

      {/* Badge chip — opens the badge itself in a dialog */}
      {passport.has_badge && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setBadgeOpen(true); }}
                className={chip('amber')}
              >
                {passport.badge_url ? (
                  <img
                    src={passport.badge_url}
                    alt="شارة المؤثر"
                    className={cn('h-4 w-4 rounded-full object-contain shrink-0', lg && 'h-6 w-6')}
                  />
                ) : (
                  <Award className={cn('h-3.5 w-3.5 shrink-0', lg && 'h-4 w-4')} />
                )}
                شارة المؤثر
              </button>
            </TooltipTrigger>
            <TooltipContent>عرض شارة المعرفة بمهارات المستقبل</TooltipContent>
          </Tooltip>

          <Dialog open={badgeOpen} onOpenChange={setBadgeOpen}>
            <DialogContent dir="rtl" className="sm:max-w-md">
              <DialogHeader className="space-y-2 text-center sm:text-center">
                {/* Override DialogTitle's default leading-none — it clips Arabic. */}
                <DialogTitle className="text-center leading-relaxed tracking-normal">
                  شارة المؤثر
                </DialogTitle>
                <DialogDescription className="text-center leading-relaxed">
                  {studentName ? `${studentName} — ` : ''}
                  شارة المعرفة بمهارات المستقبل
                  {passport.total_score != null ? ` (${passport.total_score} نقطة)` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="flex items-center justify-center py-2">
                {passport.badge_url ? (
                  <img
                    src={passport.badge_url}
                    alt="شارة المعرفة بمهارات المستقبل"
                    className="h-56 w-56 max-w-full object-contain drop-shadow-lg"
                  />
                ) : (
                  <div className="flex h-56 w-56 flex-col items-center justify-center gap-2 rounded-full border border-dashed text-muted-foreground">
                    <Award className="h-10 w-10" />
                    <span className="text-sm">الشارة قيد التجهيز…</span>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:justify-center">
                {passport.badge_url && (
                  <Button asChild className="gap-2">
                    <a
                      href={passport.badge_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={`شارة-${slug}.png`}
                    >
                      <Download className="h-4 w-4" />
                      تحميل الشارة
                    </a>
                  </Button>
                )}
                {href && (
                  <Button asChild variant="secondary">
                    {passportLink('', 'عرض الجواز')}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setBadgeOpen(false)}>إغلاق</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
