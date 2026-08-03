import { BadgeCheck, Award } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
 * Renders a student's earned passport (+ badge) as chips. Returns null when the
 * student has no passport yet, so it is safe to drop into any row or panel.
 * TooltipProvider is already mounted app-wide in App.tsx.
 */
export function PassportBadge({
  passport,
  size = 'sm',
}: {
  passport?: PassportSummary | null;
  size?: 'sm' | 'lg';
}) {
  if (!passport?.has_passport) return null;
  const lg = size === 'lg';

  return (
    <div dir="rtl" className={cn('flex items-center gap-2', lg && 'gap-3')}>
      {/* Passport chip */}
      <Tooltip>
        <TooltipTrigger asChild>
          {passport.passport_url ? (
            <a
              href={passport.passport_url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 whitespace-nowrap',
                lg && 'px-3 py-1 text-sm',
              )}
            >
              <BadgeCheck className={cn('h-3.5 w-3.5 shrink-0', lg && 'h-4 w-4')} />
              جواز المعرفة
            </a>
          ) : (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 whitespace-nowrap',
                lg && 'px-3 py-1 text-sm',
              )}
            >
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

      {/* Badge chip / image */}
      {passport.has_badge && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 whitespace-nowrap',
                lg && 'px-3 py-1 text-sm',
              )}
            >
              {passport.badge_url ? (
                <img
                  src={passport.badge_url}
                  alt="بادج المؤثر"
                  className={cn('h-4 w-4 rounded-full object-contain shrink-0', lg && 'h-6 w-6')}
                />
              ) : (
                <Award className={cn('h-3.5 w-3.5 shrink-0', lg && 'h-4 w-4')} />
              )}
              بادج المؤثر
            </span>
          </TooltipTrigger>
          <TooltipContent>بادج المعرفة بمهارات المستقبل</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
