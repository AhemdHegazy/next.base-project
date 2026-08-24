import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getAllServices } from './servicesGateway';
import type { Service } from '@/types/service';

vi.mock('@/integrations/laravel/client', () => ({
  laravelDelete: vi.fn(),
  laravelGet: vi.fn(),
  laravelGetPaginated: vi.fn(),
  laravelPost: vi.fn(),
  laravelPut: vi.fn(),
}));

function service(id: string, name_en: string): Service {
  return {
    id,
    name_en,
    name_ar: null,
    is_active: true,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

describe('servicesGateway.getAllServices', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the first page when the catalog fits in one request', async () => {
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [service('s1', 'Steel Design')],
      meta: { page: 1, per_page: 100, total: 1, last_page: 1 },
    });

    const rows = await getAllServices();

    expect(rows.map(s => s.id)).toEqual(['s1']);
    expect(laravelGetPaginated).toHaveBeenCalledTimes(1);
    expect(laravelGetPaginated).toHaveBeenCalledWith('/services', {
      page: 1,
      per_page: 100,
    });
  });

  it('pages through every page so services past the first 100 are not dropped', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => service(`p1-${i}`, `Service ${i}`));
    const page2 = [service('legacy', 'Geotech')];

    vi.mocked(laravelGetPaginated)
      .mockResolvedValueOnce({
        data: page1,
        meta: { page: 1, per_page: 100, total: 101, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: page2,
        meta: { page: 2, per_page: 100, total: 101, last_page: 2 },
      });

    const rows = await getAllServices();

    expect(rows).toHaveLength(101);
    expect(rows.at(-1)?.id).toBe('legacy');
    expect(laravelGetPaginated).toHaveBeenCalledTimes(2);
  });
});
