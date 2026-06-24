import { forwardRef, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PullToRefreshIndicatorProps {
  isRefreshing: boolean;
  pullDistance: number;
  threshold?: number;
}

export const PullToRefreshIndicator = ({
  isRefreshing,
  pullDistance,
  threshold = 80,
}: PullToRefreshIndicatorProps) => {
  const progress = Math.min(pullDistance / threshold, 1);
  const shouldShow = pullDistance > 10 || isRefreshing;
  
  if (!shouldShow) return null;

  return (
    <div 
      className="absolute left-0 right-0 flex justify-center pointer-events-none z-50"
      style={{ 
        top: 0,
        transform: `translateY(${Math.min(pullDistance, threshold * 1.2)}px)`,
        opacity: progress,
      }}
    >
      <div className={cn(
        "flex items-center justify-center w-10 h-10 rounded-full bg-background border border-border shadow-lg transition-transform",
        isRefreshing && "animate-pulse"
      )}>
        <Loader2 
          className={cn(
            "h-5 w-5 text-primary transition-transform",
            isRefreshing && "animate-spin"
          )}
          style={{
            transform: isRefreshing ? undefined : `rotate(${progress * 360}deg)`,
          }}
        />
      </div>
    </div>
  );
};

interface PullToRefreshContainerProps {
  children: ReactNode;
  className?: string;
  isRefreshing: boolean;
  pullDistance: number;
  threshold?: number;
}

export const PullToRefreshContainer = forwardRef<HTMLDivElement, PullToRefreshContainerProps>(
  ({ children, className, isRefreshing, pullDistance, threshold = 80 }, ref) => {
    return (
      <div 
        ref={ref}
        className={cn("relative h-full overflow-auto", className)}
      >
        <PullToRefreshIndicator 
          isRefreshing={isRefreshing}
          pullDistance={pullDistance}
          threshold={threshold}
        />
        <div 
          className="transition-transform duration-200 ease-out"
          style={{
            transform: pullDistance > 0 ? `translateY(${Math.min(pullDistance * 0.3, 30)}px)` : undefined,
          }}
        >
          {children}
        </div>
      </div>
    );
  }
);

PullToRefreshContainer.displayName = 'PullToRefreshContainer';
