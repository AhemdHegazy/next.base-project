import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createService,
  deleteService,
  getServices,
  reorderServices,
  updateService,
} from '@/services/servicesGateway';
import type {
  ServiceCreatePayload,
  ServiceListParams,
  ServiceUpdatePayload,
} from '@/types/service';

const SERVICES_KEY = ['services'] as const;

export function useServicesList(params: ServiceListParams = {}) {
  return useQuery({
    queryKey: [...SERVICES_KEY, 'list', params],
    queryFn: () => getServices(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/** Project form dropdown — all active services in one page. */
export function useActiveServicesOptions() {
  return useQuery({
    queryKey: [...SERVICES_KEY, 'options'],
    queryFn: () => getServices({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ServiceCreatePayload) => createService(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}

export function useUpdateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ServiceUpdatePayload }) =>
      updateService(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteService(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}

export function useReorderServices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderServices(items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}
