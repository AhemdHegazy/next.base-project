import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getAllProjects } from './projectsGateway';
import type { Project } from '@/types/project';

vi.mock('@/integrations/laravel/client', () => ({
  laravelDelete: vi.fn(),
  laravelGet: vi.fn(),
  laravelGetPaginated: vi.fn(),
  laravelPatch: vi.fn(),
  laravelPost: vi.fn(),
  laravelPut: vi.fn(),
  laravelUpload: vi.fn(),
}));

function project(id: string, name: string, code: string): Project {
  return {
    id,
    code,
    year: '26',
    version: 1,
    name,
    client_id: null,
    service_id: null,
    project_kind_id: 'kind-1',
    country_id: null,
    project_manager_id: null,
    accountant_id: null,
    client: null,
    service: null,
    project_kind: null,
    country: null,
    description: null,
    estimated_hours_admin: null,
    estimated_hours_manager: null,
    contract_price_piasters: 0,
    margin_price_piasters: 0,
    address: null,
    contact_person_name: null,
    contact_person_email: null,
    contact_person_phone: null,
    image_path: null,
    image_url: null,
    project_status_id: 'status-1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

describe('projectsGateway.getAllProjects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the first page when the catalog fits in one request', async () => {
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [project('p1', 'Alpha', '26-ALPHA')],
      meta: { page: 1, per_page: 100, total: 1, last_page: 1 },
    });

    const rows = await getAllProjects({ sort: 'name', direction: 'asc' });

    expect(rows.map(p => p.id)).toEqual(['p1']);
    expect(laravelGetPaginated).toHaveBeenCalledTimes(1);
    expect(laravelGetPaginated).toHaveBeenCalledWith('/projects', {
      sort: 'name',
      direction: 'asc',
      page: 1,
      per_page: 100,
    });
  });

  it('pages through every page so projects past the first 100 are not dropped', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => project(`p1-${i}`, `Project ${i}`, `26-${i}`));
    const page2 = [project('old-project', 'Legacy Tower', '22-LEGACY')];

    vi.mocked(laravelGetPaginated)
      .mockResolvedValueOnce({
        data: page1,
        meta: { page: 1, per_page: 100, total: 101, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: page2,
        meta: { page: 2, per_page: 100, total: 101, last_page: 2 },
      });

    const rows = await getAllProjects();

    expect(rows).toHaveLength(101);
    expect(rows.at(-1)?.id).toBe('old-project');
    expect(laravelGetPaginated).toHaveBeenCalledTimes(2);
    expect(laravelGetPaginated).toHaveBeenNthCalledWith(2, '/projects', {
      page: 2,
      per_page: 100,
    });
  });
});
