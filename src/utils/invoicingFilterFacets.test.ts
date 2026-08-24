import { describe, expect, it } from 'vitest';
import type { Project } from '@/types/project';
import {
  allowedFacetIds,
  keepAllowedIds,
  matchingProjects,
  otherFacetsActive,
  projectServiceIds,
} from './invoicingFilterFacets';

function project(overrides: Partial<Project> & Pick<Project, 'id' | 'client_id' | 'country_id' | 'project_kind_id'>): Project {
  return {
    code: overrides.id,
    year: '26',
    version: 1,
    name: overrides.name ?? overrides.id,
    service_id: null,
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
    project_status_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const p1 = project({
  id: 'p1',
  name: 'Alpha EG Steel S1',
  client_id: 'client-a',
  country_id: 'eg',
  project_kind_id: 'steel',
  service_id: 's1',
  services: [{ id: 's1', name_en: 'Design', name_ar: null }],
});
const p2 = project({
  id: 'p2',
  name: 'Alpha UAE Steel S2',
  client_id: 'client-a',
  country_id: 'uae',
  project_kind_id: 'steel',
  service_id: 's2',
  services: [{ id: 's2', name_en: 'Supervision', name_ar: null }],
});
const p3 = project({
  id: 'p3',
  name: 'Beta EG MEP S1',
  client_id: 'client-b',
  country_id: 'eg',
  project_kind_id: 'mep',
  service_id: 's1',
  services: [{ id: 's1', name_en: 'Design', name_ar: null }],
});

const catalog = [p1, p2, p3];
const empty = {
  clientIds: [] as string[],
  projectIds: [] as string[],
  countryIds: [] as string[],
  serviceIds: [] as string[],
  sectorIds: [] as string[],
};

describe('invoicingFilterFacets', () => {
  it('collects both pivot and legacy service ids', () => {
    expect(projectServiceIds(p1)).toEqual(['s1']);
    expect(projectServiceIds({
      service_id: 'legacy',
      service: { id: 'nested', name_en: 'X', name_ar: null },
      services: [{ id: 'pivot', name_en: 'Y', name_ar: null }],
    })).toEqual(['pivot', 'legacy', 'nested']);
  });

  it('selecting a client narrows projects, countries, services, and sectors', () => {
    const allowed = allowedFacetIds(catalog, { ...empty, clientIds: ['client-a'] });
    expect([...allowed.projects].sort()).toEqual(['p1', 'p2']);
    expect([...allowed.countries].sort()).toEqual(['eg', 'uae']);
    expect([...allowed.services].sort()).toEqual(['s1', 's2']);
    expect([...allowed.sectors]).toEqual(['steel']);
    expect([...allowed.clients].sort()).toEqual(['client-a', 'client-b']);
  });

  it('selecting a country narrows clients and projects', () => {
    const allowed = allowedFacetIds(catalog, { ...empty, countryIds: ['eg'] });
    expect([...allowed.clients].sort()).toEqual(['client-a', 'client-b']);
    expect([...allowed.projects].sort()).toEqual(['p1', 'p3']);
    expect([...allowed.services]).toEqual(['s1']);
    expect([...allowed.sectors].sort()).toEqual(['mep', 'steel']);
  });

  it('selecting a service keeps only related clients and projects', () => {
    const allowed = allowedFacetIds(catalog, { ...empty, serviceIds: ['s2'] });
    expect([...allowed.clients]).toEqual(['client-a']);
    expect([...allowed.projects]).toEqual(['p2']);
    expect([...allowed.countries]).toEqual(['uae']);
    expect([...allowed.sectors]).toEqual(['steel']);
  });

  it('selecting a sector keeps only related clients and projects', () => {
    const allowed = allowedFacetIds(catalog, { ...empty, sectorIds: ['mep'] });
    expect([...allowed.clients]).toEqual(['client-b']);
    expect([...allowed.projects]).toEqual(['p3']);
    expect([...allowed.countries]).toEqual(['eg']);
    expect([...allowed.services]).toEqual(['s1']);
  });

  it('intersects client + country down to a single project', () => {
    const rows = matchingProjects(catalog, {
      ...empty,
      clientIds: ['client-a'],
      countryIds: ['eg'],
    });
    expect(rows.map(p => p.id)).toEqual(['p1']);
  });

  it('keepAllowedIds drops ids that no longer match and preserves reference when unchanged', () => {
    const allowed = new Set(['p1', 'p2']);
    const same = ['p1', 'p2'];
    expect(keepAllowedIds(same, allowed)).toBe(same);
    expect(keepAllowedIds(['p1', 'p3'], allowed)).toEqual(['p1']);
  });

  it('otherFacetsActive is false for a facet when only that facet is selected', () => {
    expect(otherFacetsActive({ ...empty, clientIds: ['client-a'] }, 'clients')).toBe(false);
    expect(otherFacetsActive({ ...empty, clientIds: ['client-a'] }, 'projects')).toBe(true);
  });

  it('selecting a project does not shrink the client set', () => {
    const allowed = allowedFacetIds(catalog, {
      ...empty,
      clientIds: ['client-a', 'client-b'],
      projectIds: ['p1'],
    });
    expect([...allowed.clients].sort()).toEqual(['client-a', 'client-b']);
    expect([...allowed.projects].sort()).toEqual(['p1', 'p2', 'p3']);
  });
});
