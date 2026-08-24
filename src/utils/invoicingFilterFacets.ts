import type { Project } from '@/types/project';

export type InvoicingFacet = 'clients' | 'projects' | 'countries' | 'services' | 'sectors';

export interface InvoicingFacetSelection {
  clientIds: string[];
  projectIds: string[];
  countryIds: string[];
  serviceIds: string[];
  sectorIds: string[];
}

export interface InvoicingAllowedIds {
  clients: Set<string>;
  projects: Set<string>;
  countries: Set<string>;
  services: Set<string>;
  sectors: Set<string>;
}

export function projectServiceIds(
  project: Pick<Project, 'service_id' | 'service' | 'services'>,
): string[] {
  const ids = new Set<string>();
  for (const service of project.services ?? []) {
    ids.add(service.id);
  }
  if (project.service_id) {
    ids.add(project.service_id);
  }
  if (project.service?.id) {
    ids.add(project.service.id);
  }
  return [...ids];
}

export function projectClientId(project: Pick<Project, 'client_id' | 'client'>): string | null {
  return project.client_id ?? project.client?.id ?? null;
}

export function projectCountryId(project: Pick<Project, 'country_id' | 'country'>): string | null {
  return project.country_id ?? project.country?.id ?? null;
}

function skippedFacets(exclude?: InvoicingFacet | InvoicingFacet[]): Set<InvoicingFacet> {
  if (exclude == null) {
    return new Set();
  }
  return new Set(Array.isArray(exclude) ? exclude : [exclude]);
}

export function projectMatchesFacets(
  project: Project,
  selection: InvoicingFacetSelection,
  exclude?: InvoicingFacet | InvoicingFacet[],
): boolean {
  const skip = skippedFacets(exclude);

  if (!skip.has('clients') && selection.clientIds.length > 0) {
    const clientId = projectClientId(project);
    if (!clientId || !selection.clientIds.includes(clientId)) {
      return false;
    }
  }
  if (!skip.has('projects') && selection.projectIds.length > 0) {
    if (!selection.projectIds.includes(project.id)) {
      return false;
    }
  }
  if (!skip.has('countries') && selection.countryIds.length > 0) {
    const countryId = projectCountryId(project);
    if (!countryId || !selection.countryIds.includes(countryId)) {
      return false;
    }
  }
  if (!skip.has('services') && selection.serviceIds.length > 0) {
    const ids = projectServiceIds(project);
    if (!selection.serviceIds.some(id => ids.includes(id))) {
      return false;
    }
  }
  if (!skip.has('sectors') && selection.sectorIds.length > 0) {
    if (!selection.sectorIds.includes(project.project_kind_id)) {
      return false;
    }
  }
  return true;
}

export function matchingProjects(
  projects: Project[],
  selection: InvoicingFacetSelection,
  exclude?: InvoicingFacet | InvoicingFacet[],
): Project[] {
  return projects.filter(project => projectMatchesFacets(project, selection, exclude));
}

export function allowedFacetIds(
  projects: Project[],
  selection: InvoicingFacetSelection,
): InvoicingAllowedIds {
  const collect = (exclude: InvoicingFacet | InvoicingFacet[]): InvoicingAllowedIds => {
    const allowed: InvoicingAllowedIds = {
      clients: new Set(),
      projects: new Set(),
      countries: new Set(),
      services: new Set(),
      sectors: new Set(),
    };
    for (const project of matchingProjects(projects, selection, exclude)) {
      allowed.projects.add(project.id);
      const clientId = projectClientId(project);
      if (clientId) {
        allowed.clients.add(clientId);
      }
      const countryId = projectCountryId(project);
      if (countryId) {
        allowed.countries.add(countryId);
      }
      if (project.project_kind_id) {
        allowed.sectors.add(project.project_kind_id);
      }
      for (const serviceId of projectServiceIds(project)) {
        allowed.services.add(serviceId);
      }
    }
    return allowed;
  };

  return {
    // Clients are a parent of projects. A picked project must not shrink
    // the client option/tag set — that made selecting a project wipe the
    // other selected clients.
    clients: collect(['clients', 'projects']).clients,
    projects: collect('projects').projects,
    countries: collect('countries').countries,
    services: collect('services').services,
    sectors: collect('sectors').sectors,
  };
}

/** Keep the same array reference when nothing was dropped. */
export function keepAllowedIds(ids: string[], allowed: Set<string>): string[] {
  const next = ids.filter(id => allowed.has(id));
  return next.length === ids.length ? ids : next;
}

export function otherFacetsActive(
  selection: InvoicingFacetSelection,
  facet: InvoicingFacet,
): boolean {
  if (facet !== 'clients' && selection.clientIds.length > 0) return true;
  if (facet !== 'projects' && selection.projectIds.length > 0) return true;
  if (facet !== 'countries' && selection.countryIds.length > 0) return true;
  if (facet !== 'services' && selection.serviceIds.length > 0) return true;
  if (facet !== 'sectors' && selection.sectorIds.length > 0) return true;
  return false;
}
