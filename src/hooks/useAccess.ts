import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getAccessCatalog, updateAccessGrants } from '@/services/accessGateway';
import type { AccessPermissionKey } from '@/types/access';

const ACCESS_QUERY_KEY = ['admin', 'access'] as const;

export function useAccessCatalog() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ACCESS_QUERY_KEY,
    queryFn: getAccessCatalog,
    enabled: !!user?.is_primary,
    staleTime: 30 * 1000,
  });
}

export function useUpdateAccessGrants() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      permission,
      userIds,
    }: {
      permission: AccessPermissionKey;
      userIds: string[];
    }) => updateAccessGrants(permission, userIds),
    onSuccess: data => {
      queryClient.setQueryData(ACCESS_QUERY_KEY, data);
    },
  });
}
