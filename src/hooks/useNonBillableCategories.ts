import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createNonBillableCategory,
  deleteNonBillableCategory,
  getNonBillableCategories,
  reorderNonBillableCategories,
  updateNonBillableCategory,
} from '@/services/nonBillableCategoriesGateway';
import type {
  NonBillableCategoryCreatePayload,
  NonBillableCategoryListParams,
  NonBillableCategoryUpdatePayload,
} from '@/types/nonBillableCategory';

const NB_KEY = ['non-billable-categories'] as const;

/** Paginated list for the admin CRUD page. */
export function useNonBillableCategoriesList(params: NonBillableCategoryListParams = {}) {
  return useQuery({
    queryKey: [...NB_KEY, 'list', params],
    queryFn: () => getNonBillableCategories(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/** All active categories for timesheet dropdowns. */
export function useActiveNonBillableCategories() {
  return useQuery({
    queryKey: [...NB_KEY, 'options'],
    queryFn: () => getNonBillableCategories({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateNonBillableCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NonBillableCategoryCreatePayload) => createNonBillableCategory(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: NB_KEY });
    },
  });
}

export function useUpdateNonBillableCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: NonBillableCategoryUpdatePayload }) =>
      updateNonBillableCategory(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: NB_KEY });
    },
  });
}

export function useDeleteNonBillableCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNonBillableCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: NB_KEY });
    },
  });
}

export function useReorderNonBillableCategories() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) =>
      reorderNonBillableCategories(items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: NB_KEY });
    },
  });
}
