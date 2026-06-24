import { cn } from '@/lib/utils';

interface PriceBlockProps {
  originalPrice: number;
  discountedPrice: number;
  currency?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function PriceBlock({
  originalPrice,
  discountedPrice,
  currency = 'EGP',
  size = 'md',
  className,
}: PriceBlockProps) {
  const hasDiscount = discountedPrice < originalPrice;
  const discountPercent = hasDiscount
    ? Math.round(((originalPrice - discountedPrice) / originalPrice) * 100)
    : 0;

  const sizeClasses = {
    sm: { price: 'text-base', original: 'text-xs', badge: 'text-[10px] px-1.5 py-0.5' },
    md: { price: 'text-lg', original: 'text-sm', badge: 'text-xs px-2 py-0.5' },
    lg: { price: 'text-2xl', original: 'text-base', badge: 'text-sm px-2.5 py-1' },
  };

  return (
    <div className={cn('flex items-center gap-2 flex-wrap', className)}>
      <span className={cn('font-bold text-foreground', sizeClasses[size].price)}>
        {discountedPrice.toLocaleString()} {currency}
      </span>
      {hasDiscount && (
        <>
          <span className={cn('line-through text-muted-foreground', sizeClasses[size].original)}>
            {originalPrice.toLocaleString()}
          </span>
          <span
            className={cn(
              'bg-discount-light text-discount font-semibold rounded-full',
              sizeClasses[size].badge
            )}
          >
            -{discountPercent}%
          </span>
        </>
      )}
    </div>
  );
}
