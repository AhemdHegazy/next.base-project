import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { invoicesGateway, type ListInvoicesParams } from '@/services/invoicesGateway';
import type { InvoicePayload, SendInvoiceEmailPayload } from '@/types/invoice';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'project-invoices';

export function useProjectInvoices(projectId: string | undefined, params: ListInvoicesParams = {}) {
  return useQuery({
    queryKey: [QUERY_KEY, projectId, params],
    queryFn: () => invoicesGateway.list(projectId!, params),
    enabled: !!projectId,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, payload }: { projectId: string; payload: InvoicePayload }) =>
      invoicesGateway.create(projectId, payload),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      qc.invalidateQueries({ queryKey: ['project-payments', variables.projectId] });
      qc.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
      toast({ title: 'Invoice created' });
    },
    onError: (e: Error) => toast({ title: 'Create failed', description: e.message, variant: 'destructive' }),
  });
}

export function useUpdateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      invoiceId,
      payload,
    }: { projectId: string; invoiceId: string; payload: Partial<InvoicePayload> }) =>
      invoicesGateway.update(projectId, invoiceId, payload),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'Invoice updated' });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'destructive' }),
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, invoiceId }: { projectId: string; invoiceId: string }) =>
      invoicesGateway.delete(projectId, invoiceId),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'Invoice deleted' });
    },
    onError: (e: Error) => toast({ title: 'Delete failed', description: e.message, variant: 'destructive' }),
  });
}

function makeStatusMutation(
  fn: (projectId: string, invoiceId: string) => Promise<unknown>,
  successTitle: string,
) {
  return function useStatusMutation() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: ({ projectId, invoiceId }: { projectId: string; invoiceId: string }) =>
        fn(projectId, invoiceId),
      onSuccess: (_, variables) => {
        qc.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
        qc.invalidateQueries({ queryKey: ['project-payments', variables.projectId] });
        qc.invalidateQueries({ queryKey: ['project-finance-summary', variables.projectId] });
        toast({ title: successTitle });
      },
      onError: (e: Error) => toast({ title: 'Status update failed', description: e.message, variant: 'destructive' }),
    });
  };
}

export const useMarkInvoiceSent = makeStatusMutation(
  (p, i) => invoicesGateway.markSent(p, i),
  'Marked as sent',
);
export const useMarkInvoicePaid = makeStatusMutation(
  (p, i) => invoicesGateway.markPaid(p, i),
  'Marked as paid',
);
export const useMarkInvoiceCancelled = makeStatusMutation(
  (p, i) => invoicesGateway.markCancelled(p, i),
  'Invoice cancelled',
);

export function useSendInvoiceEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      invoiceId,
      payload,
    }: { projectId: string; invoiceId: string; payload: SendInvoiceEmailPayload }) =>
      invoicesGateway.email(projectId, invoiceId, payload),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'Invoice emailed' });
    },
    onError: (e: Error) => toast({ title: 'Email failed', description: e.message, variant: 'destructive' }),
  });
}
