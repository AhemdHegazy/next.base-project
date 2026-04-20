import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createCountry,
  deleteCountry,
  getCountries,
  reorderCountries,
  updateCountry,
} from '@/services/countriesGateway';
import type {
  CountryCreatePayload,
  CountryListParams,
  CountryUpdatePayload,
} from '@/types/country';

const COUNTRIES_KEY = ['countries'] as const;

export function useCountriesList(params: CountryListParams = {}) {
  return useQuery({
    queryKey: [...COUNTRIES_KEY, 'list', params],
    queryFn: () => getCountries(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/** Project form dropdown — all active countries in one page. */
export function useActiveCountriesOptions() {
  return useQuery({
    queryKey: [...COUNTRIES_KEY, 'options'],
    queryFn: () => getCountries({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateCountry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CountryCreatePayload) => createCountry(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COUNTRIES_KEY });
    },
  });
}

export function useUpdateCountry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CountryUpdatePayload }) =>
      updateCountry(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COUNTRIES_KEY });
    },
  });
}

export function useDeleteCountry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCountry(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COUNTRIES_KEY });
    },
  });
}

export function useReorderCountries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderCountries(items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COUNTRIES_KEY });
    },
  });
}
