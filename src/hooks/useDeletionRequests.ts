import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { deletionRequestsGateway, type ListDeletionRequestsParams } from '@/services/deletionRequestsGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'deletion-requests';

export function useDeletionRequests(params?: ListDeletionRequestsParams) {
  return useQuery({
    queryKey: [QUERY_KEY, params],
    queryFn: () => deletionRequestsGateway.list(params),
  });
}

export function usePendingDeletionRequestsCount() {
  return useQuery({
    queryKey: [QUERY_KEY, 'count'],
    queryFn: () => deletionRequestsGateway.getCount(),
  });
}

export function useApproveDeletionRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ requestId, reviewNote }: { requestId: string; reviewNote?: string }) =>
      deletionRequestsGateway.approve(requestId, reviewNote),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Deletion request approved' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Approval failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useRejectDeletionRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ requestId, reviewNote }: { requestId: string; reviewNote?: string }) =>
      deletionRequestsGateway.reject(requestId, reviewNote),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Deletion request rejected' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Rejection failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}
