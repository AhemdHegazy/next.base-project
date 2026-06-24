import { useQuery } from '@tanstack/react-query';
import { projectFinanceGateway } from '@/services/projectFinanceGateway';

const QUERY_KEY = 'project-finance-summary';

export function useProjectFinanceSummary(projectId: string | undefined) {
  return useQuery({
    queryKey: [QUERY_KEY, projectId],
    queryFn: () => projectFinanceGateway.getSummary(projectId!),
    enabled: !!projectId,
  });
}
