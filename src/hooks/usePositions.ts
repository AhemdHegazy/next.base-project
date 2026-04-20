import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPosition,
  deletePosition,
  getPositions,
  reorderPositions,
  updatePosition,
} from '@/services/positionsGateway';
import type {
  PositionCreatePayload,
  PositionListParams,
  PositionUpdatePayload,
} from '@/types/position';

const KEY = ['positions'] as const;

export function usePositionsList(params: PositionListParams = {}) {
  return useQuery({
    queryKey: [...KEY, 'list', params],
    queryFn: () => getPositions(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

export function useActivePositionsOptions() {
  return useQuery({
    queryKey: [...KEY, 'options'],
    queryFn: () => getPositions({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreatePosition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: PositionCreatePayload) => createPosition(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdatePosition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: PositionUpdatePayload }) =>
      updatePosition(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeletePosition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePosition(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReorderPositions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderPositions(items),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
