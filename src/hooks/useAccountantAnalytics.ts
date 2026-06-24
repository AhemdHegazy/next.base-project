/**
 * TanStack Query hook for the accountant finance dashboard.
 *
 * One request feeds the entire dashboard. Enabled only for the accountant
 * role (admins may hit the endpoint server-side for testing, but the app
 * shell only mounts this dashboard for accountants). The `projects` module
 * is assumed on; payment/invoice sub-sections are gated in the UI via
 * `useFeature`.
 */

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/hooks/useFeatureFlags';
import { getAccountantAnalytics } from '@/services/accountantGateway';

export function useAccountantAnalytics() {
  const { user } = useAuth();
  const projectsEnabled = useFeature('projects');

  return useQuery({
    queryKey: ['accountant', 'analytics'],
    queryFn: getAccountantAnalytics,
    enabled: Boolean(user) && projectsEnabled,
    staleTime: 60 * 1000,
  });
}
