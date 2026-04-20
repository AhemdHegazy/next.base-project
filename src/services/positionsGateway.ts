import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  Position,
  PositionCreatePayload,
  PositionListParams,
  PositionListResponse,
  PositionUpdatePayload,
} from '@/types/position';

export async function getPositions(
  params: PositionListParams = {},
): Promise<PositionListResponse> {
  return laravelGetPaginated<Position>(
    '/positions',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getPosition(id: string): Promise<Position> {
  return await laravelGet<Position>(`/positions/${id}`);
}

export async function createPosition(
  payload: PositionCreatePayload,
): Promise<Position> {
  return await laravelPost<Position>('/positions', payload);
}

export async function updatePosition(
  id: string,
  payload: PositionUpdatePayload,
): Promise<Position> {
  return await laravelPut<Position>(`/positions/${id}`, payload);
}

export async function deletePosition(id: string): Promise<void> {
  await laravelDelete(`/positions/${id}`);
}

/** POST /api/v1/positions/reorder — bulk sort_order update. */
export async function reorderPositions(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/positions/reorder', { items });
}
