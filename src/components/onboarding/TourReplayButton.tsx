import { HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOnboarding } from './OnboardingProvider';

/**
 * Header button that replays the guided walkthrough. Rendered only for roles that
 * have a tour, and hidden while one is already running. Carries `data-tour="tour-replay"`
 * so the walkthrough's closing step can point back at it.
 */
export function TourReplayButton({ className }: { className?: string }) {
  const { startWalkthrough, active, hasTour } = useOnboarding();

  if (!hasTour) return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={startWalkthrough}
      disabled={active}
      data-tour="tour-replay"
      aria-label="إعادة الجولة التعريفية"
      title="الجولة التعريفية"
    >
      <HelpCircle className="h-5 w-5" />
    </Button>
  );
}
