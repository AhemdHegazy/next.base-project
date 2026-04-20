import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createProjectKind,
  deleteProjectKind,
  getProjectKinds,
  reorderProjectKinds,
  updateProjectKind,
} from '@/services/projectKindsGateway';
import type {
  ProjectKindCreatePayload,
  ProjectKindListParams,
  ProjectKindUpdatePayload,
} from '@/types/projectKind';

const PROJECT_KINDS_KEY = ['project-kinds'] as const;

export function useProjectKindsList(params: ProjectKindListParams = {}) {
  return useQuery({
    queryKey: [...PROJECT_KINDS_KEY, 'list', params],
    queryFn: () => getProjectKinds(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/** Project form dropdown — every active kind in one call. */
export function useActiveProjectKindsOptions() {
  return useQuery({
    queryKey: [...PROJECT_KINDS_KEY, 'options'],
    queryFn: () => getProjectKinds({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateProjectKind() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProjectKindCreatePayload) => createProjectKind(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECT_KINDS_KEY });
    },
  });
}

export function useUpdateProjectKind() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ProjectKindUpdatePayload }) =>
      updateProjectKind(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECT_KINDS_KEY });
    },
  });
}

export function useDeleteProjectKind() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProjectKind(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECT_KINDS_KEY });
    },
  });
}

export function useReorderProjectKinds() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderProjectKinds(items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECT_KINDS_KEY });
    },
  });
}
