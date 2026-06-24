import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  projectPaymentsGateway,
  type ListPaymentsParams,
  type RecordPaymentPayload,
  type UpdatePaymentPayload,
} from '@/services/projectPaymentsGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'project-payments';

export function useProjectPayments(projectId: string | undefined, params?: ListPaymentsParams) {
  return useQuery({
    queryKey: [QUERY_KEY, projectId, params],
    queryFn: () => projectPaymentsGateway.list(projectId!, params),
    enabled: !!projectId,
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, data }: { projectId: string; data: RecordPaymentPayload }) =>
      projectPaymentsGateway.record(projectId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-invoices', variables.projectId] });
      toast({ title: 'Payment recorded successfully' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Failed to record payment',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useUpdatePayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectId,
      paymentId,
      data,
    }: {
      projectId: string;
      paymentId: string;
      data: UpdatePaymentPayload;
    }) => projectPaymentsGateway.update(projectId, paymentId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-invoices', variables.projectId] });
      toast({ title: 'Payment updated' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Update failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useMarkPaymentCollected() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, paymentId }: { projectId: string; paymentId: string }) =>
      projectPaymentsGateway.markCollected(projectId, paymentId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-invoices', variables.projectId] });
      toast({ title: 'Payment marked as collected' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Failed to mark as collected',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useDeletePayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, paymentId }: { projectId: string; paymentId: string }) =>
      projectPaymentsGateway.delete(projectId, paymentId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
      toast({ title: 'Payment deleted' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Delete failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateNextPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, data }: { projectId: string; data: { next_payment_date?: string | null; next_payment_value_piasters?: number | null } }) =>
      projectPaymentsGateway.updateNextPayment(projectId, data),
    onSuccess: (_, variables) => {
      // useProject() caches under ['projects', id] (plural) — invalidate that
      // exact key plus the list so the Next Payment panel refreshes instantly.
      queryClient.invalidateQueries({ queryKey: ['projects', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Next payment updated' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Update failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}
