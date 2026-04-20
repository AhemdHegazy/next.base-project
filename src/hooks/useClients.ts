import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createClient,
  deleteClient,
  getClient,
  getClients,
  toggleClientStatus,
  updateClient,
} from '@/services/clientsGateway';
import type {
  ClientCreatePayload,
  ClientListParams,
  ClientUpdatePayload,
} from '@/types/client';

const CLIENTS_KEY = ['clients'] as const;
const clientKey = (id: string) => ['clients', id] as const;

export function useClientsList(params: ClientListParams = {}) {
  return useQuery({
    queryKey: [...CLIENTS_KEY, 'list', params],
    queryFn: () => getClients(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/**
 * Lightweight hook for the project form's client dropdown — grabs up
 * to 200 rows in one page sorted by name. The project form only
 * needs to populate a Select, not paginate.
 */
export function useActiveClientsOptions() {
  return useQuery({
    queryKey: [...CLIENTS_KEY, 'options'],
    queryFn: () => getClients({ status: 'active', per_page: 200, sort: 'name_en', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: id ? clientKey(id) : ['clients', 'undefined'],
    queryFn: () => getClient(id!),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ClientCreatePayload) => createClient(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLIENTS_KEY });
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ClientUpdatePayload }) =>
      updateClient(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: CLIENTS_KEY });
      queryClient.invalidateQueries({ queryKey: clientKey(variables.id) });
    },
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteClient(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLIENTS_KEY });
    },
  });
}

export function useToggleClientStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => toggleClientStatus(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: CLIENTS_KEY });
      queryClient.invalidateQueries({ queryKey: clientKey(id) });
    },
  });
}
