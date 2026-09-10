import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { currenciesGateway, type CurrencyPayload } from '@/services/currenciesGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'currencies';

export function useCurrencies(params: { search?: string; is_active?: boolean; per_page?: number; page?: number } = {}) {
  return useQuery({
    queryKey: [QUERY_KEY, params],
    queryFn: () => currenciesGateway.list(params),
  });
}

export function useActiveCurrencies(enabled = true) {
  return useQuery({
    queryKey: [QUERY_KEY, 'active'],
    queryFn: () => currenciesGateway.list({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useCreateCurrency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CurrencyPayload) => currenciesGateway.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Currency created' });
    },
    onError: (e: Error) => toast({ title: 'Create failed', description: e.message, variant: 'destructive' }),
  });
}

export function useUpdateCurrency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CurrencyPayload> }) =>
      currenciesGateway.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Currency updated' });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'destructive' }),
  });
}

export function useDeleteCurrency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => currenciesGateway.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Currency deleted' });
    },
    onError: (e: Error) => toast({ title: 'Delete failed', description: e.message, variant: 'destructive' }),
  });
}
