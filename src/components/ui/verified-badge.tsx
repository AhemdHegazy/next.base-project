import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export function VerifiedBadge({ size = 'md', showLabel = false, className }: VerifiedBadgeProps) {
  const sizeClasses = {
    sm: 'h-3.5 w-3.5',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };

  return (
    <span className={cn('inline-flex items-center gap-1 text-verified', className)}>
      <BadgeCheck className={cn(sizeClasses[size], 'fill-verified text-verified-foreground')} />
      {showLabel && <span className="text-xs font-medium">Verified</span>}
    </span>
  );
}
