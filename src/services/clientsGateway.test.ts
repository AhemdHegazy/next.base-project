import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getAllClients } from './clientsGateway';
import type { Client } from '@/types/client';

vi.mock('@/integrations/laravel/client', () => ({
  laravelDelete: vi.fn(),
  laravelGet: vi.fn(),
  laravelGetPaginated: vi.fn(),
  laravelPost: vi.fn(),
  laravelPut: vi.fn(),
}));

function client(id: string, name_en: string): Client {
  return {
    id,
    name_en,
    name_ar: null,
    type: null,
    contact_person: null,
    phone: null,
    email: null,
    address: null,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

describe('clientsGateway.getAllClients', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the first page when the catalog fits in one request', async () => {
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [client('c1', 'Acme')],
      meta: { page: 1, per_page: 100, total: 1, last_page: 1 },
    });

    const rows = await getAllClients({ sort: 'name_en', direction: 'asc' });

    expect(rows.map(c => c.id)).toEqual(['c1']);
    expect(laravelGetPaginated).toHaveBeenCalledTimes(1);
    expect(laravelGetPaginated).toHaveBeenCalledWith('/clients', {
      sort: 'name_en',
      direction: 'asc',
      page: 1,
      per_page: 100,
    });
  });

  it('pages through every page so clients past the first 100 are not dropped', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => client(`p1-${i}`, `Client ${i}`));
    const page2 = [client('old-client', 'Zeta Legacy Client')];

    vi.mocked(laravelGetPaginated)
      .mockResolvedValueOnce({
        data: page1,
        meta: { page: 1, per_page: 100, total: 101, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: page2,
        meta: { page: 2, per_page: 100, total: 101, last_page: 2 },
      });

    const rows = await getAllClients();

    expect(rows).toHaveLength(101);
    expect(rows.at(-1)?.id).toBe('old-client');
    expect(laravelGetPaginated).toHaveBeenCalledTimes(2);
    expect(laravelGetPaginated).toHaveBeenNthCalledWith(2, '/clients', {
      page: 2,
      per_page: 100,
    });
  });
});
