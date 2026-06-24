import * as LucideIcons from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tag } from 'lucide-react'; // Default fallback icon

interface CategoryBadgeProps {
  name: string;
  icon?: string | null;
  color?: string;
  selected?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}

export function CategoryBadge({
  name,
  icon,
  color,
  selected = false,
  className,
  size = 'md',
  showIcon = true,
}: CategoryBadgeProps) {
  // Get icon component - use provided icon or fallback to Tag
  const IconComponent = (() => {
    if (icon && LucideIcons[icon as keyof typeof LucideIcons]) {
      return LucideIcons[icon as keyof typeof LucideIcons] as React.ComponentType<{ className?: string }>;
    }
    return Tag;
  })();

  const sizeClasses = {
    sm: 'text-xs px-2 py-1',
    md: 'text-sm px-3 py-1.5',
    lg: 'text-base px-4 py-2',
  };

  const iconSizeClasses = {
    sm: 'h-3 w-3',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium transition-colors',
        sizeClasses[size],
        selected
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-foreground',
        className
      )}
      style={color && !selected ? { borderColor: color, color } : undefined}
    >
      {showIcon && (
        <IconComponent className={cn(iconSizeClasses[size], 'shrink-0')} />
      )}
      <span>{name}</span>
    </span>
  );
}
