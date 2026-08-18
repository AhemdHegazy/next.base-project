import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSound } from '@/contexts/SoundContext';
import { cn } from '@/lib/utils';

interface SoundMuteToggleProps {
  /** Show the action text beside the icon. Off inside the cramped popover headers. */
  withLabel?: boolean;
  className?: string;
}

/**
 * The one mute in the app. Notifications and chat share a single account-level
 * flag, so this control is rendered wherever sound is discussed — both popover
 * headers and both messages pages — and every instance moves together.
 *
 * The icon reports the current state, the label says what a click does, and the
 * pressed background is what makes "muted" readable at a glance in the icon-only
 * form, where a 14px glyph swap on its own is too quiet to notice.
 */
export function SoundMuteToggle({ withLabel = false, className }: SoundMuteToggleProps) {
  const { muted, toggle } = useSound();
  const action = muted ? 'تشغيل كل الأصوات' : 'كتم كل الأصوات';
  const Icon = muted ? VolumeX : Volume2;

  return (
    <Button
      type="button"
      variant="ghost"
      size={withLabel ? 'sm' : 'icon'}
      onClick={toggle}
      aria-pressed={muted}
      aria-label={action}
      title={action}
      className={cn(
        'text-muted-foreground hover:text-foreground',
        withLabel ? 'h-8 gap-1.5 text-xs' : 'h-7 w-7 rounded-md',
        muted && 'bg-muted text-foreground hover:bg-muted',
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {withLabel && action}
    </Button>
  );
}
