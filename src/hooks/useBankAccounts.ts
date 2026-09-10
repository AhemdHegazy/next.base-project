import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bankAccountsGateway, type BankAccountPayload } from '@/services/bankAccountsGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'bank-accounts';

export function useBankAccounts(params: { search?: string; is_active?: boolean; currency_id?: string; per_page?: number; page?: number } = {}) {
  return useQuery({
    queryKey: [QUERY_KEY, params],
    queryFn: () => bankAccountsGateway.list(params),
  });
}

export function useActiveBankAccounts(enabled = true) {
  return useQuery({
    queryKey: [QUERY_KEY, 'active'],
    queryFn: () => bankAccountsGateway.list({ is_active: true, per_page: 100 }),
    staleTime: 60_000,
    enabled,
  });
}

export function useCreateBankAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: BankAccountPayload) => bankAccountsGateway.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Bank account created' });
    },
    onError: (e: Error) => toast({ title: 'Create failed', description: e.message, variant: 'destructive' }),
  });
}

export function useUpdateBankAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<BankAccountPayload> }) =>
      bankAccountsGateway.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Bank account updated' });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'destructive' }),
  });
}

export function useDeleteBankAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => bankAccountsGateway.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Bank account deleted' });
    },
    onError: (e: Error) => toast({ title: 'Delete failed', description: e.message, variant: 'destructive' }),
  });
}
