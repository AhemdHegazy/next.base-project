import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { isModuleComingSoon } from '@/config/comingSoon';
import { useFeature, useFeatureFlags } from '@/hooks/useFeatureFlags';
import type { FeatureKey } from '@/types/featureFlags';

interface FeatureRouteProps {
  flag: FeatureKey;
  children: ReactNode;
}

/**
 * Route-level feature gate.
 *
 * Wrap a `<Route element={...}>` so that visiting a disabled module's
 * URL redirects to `/disabled-module?flag=<key>` instead of rendering
 * the page. The redirect target reads the query string and shows a
 * branded "this module is off" message.
 *
 * Loading state: while the bootstrap query is in flight we render a
 * full-screen spinner so we don't flash the wrong content.
 *
 * ```tsx
 * <Route
 *   path="/timesheets"
 *   element={
 *     <FeatureRoute flag="time_tracking">
 *       <TimesheetsPage />
 *     </FeatureRoute>
 *   }
 * />
 * ```
 */
export function FeatureRoute({ flag, children }: FeatureRouteProps) {
  const { isLoading, isError } = useFeatureFlags();
  const enabled = useFeature(flag);
  const location = useLocation();

  // Build-time "coming soon" kill switch (env). Resolves synchronously and
  // overrides the backend flag, so redirect before we even wait on the
  // flags fetch — a `soon=1` hint lets the target page adjust its copy.
  if (isModuleComingSoon(flag)) {
    return (
      <Navigate
        to={`/disabled-module?flag=${flag}&from=${encodeURIComponent(location.pathname)}&soon=1`}
        replace
      />
    );
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // If the bootstrap fetch errored, fail-closed: show the disabled
  // page rather than rendering content the backend may also be
  // refusing.
  if (isError || !enabled) {
    return (
      <Navigate
        to={`/disabled-module?flag=${flag}&from=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  return <>{children}</>;
}
