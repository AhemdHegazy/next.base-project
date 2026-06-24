import { useQuery } from '@tanstack/react-query';
import {
  projectHoursGateway,
  type ProjectHoursParams,
} from '@/services/projectHoursGateway';

const QUERY_KEY = 'project-hours-breakdown';

export function useProjectHoursBreakdown(projectId: string | undefined, params?: ProjectHoursParams) {
  return useQuery({
    queryKey: [QUERY_KEY, projectId, params],
    queryFn: () => projectHoursGateway.getBreakdown(projectId!, params),
    enabled: !!projectId,
  });
}
