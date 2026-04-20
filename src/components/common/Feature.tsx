import type { ReactNode } from 'react';
import { useFeature } from '@/hooks/useFeatureFlags';
import type { FeatureKey } from '@/types/featureFlags';

interface FeatureProps {
  flag: FeatureKey;
  children: ReactNode;
  /** What to render when the flag is off. Defaults to nothing. */
  fallback?: ReactNode;
}

/**
 * Inline feature gate.
 *
 * Wrap any UI region that should disappear when an admin turns off
 * the corresponding module flag. The check is reactive — toggling the
 * flag from the admin settings page will hide / reveal the wrapped
 * children on the next render after the cache invalidates.
 *
 * ```tsx
 * <Feature flag="time_tracking">
 *   <SidebarLink to="/timesheets" label="My Timesheets" />
 * </Feature>
 *
 * <Feature flag="payroll" fallback={<p>Payroll is disabled.</p>}>
 *   <PayrollWidget />
 * </Feature>
 * ```
 */
export function Feature({ flag, children, fallback = null }: FeatureProps) {
  const enabled = useFeature(flag);
  return <>{enabled ? children : fallback}</>;
}
