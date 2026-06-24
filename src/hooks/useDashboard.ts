/**
 * TanStack Query hooks for role-scoped dashboard data.
 */

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getProjectsOverEstimate } from '@/services/dashboardGateway';
import { useFeature } from '@/hooks/useFeatureFlags';

/**
 * Projects whose total logged hours exceed their estimate, scoped to the
 * caller's role server-side (admin = all, manager = managed). Only
 * enabled when both required modules are on and the user is an
 * admin/manager — engineers never hit the endpoint.
 */
export function useProjectsOverEstimate() {
  const { user } = useAuth();
  const projectsEnabled = useFeature('projects');
  const timeTrackingEnabled = useFeature('time_tracking');
  const canView = user?.role === 'admin' || user?.role === 'manager';

  return useQuery({
    queryKey: ['dashboard', 'projects-over-estimate'],
    queryFn: getProjectsOverEstimate,
    enabled: Boolean(user) && canView && projectsEnabled && timeTrackingEnabled,
    staleTime: 60 * 1000,
  });
}
