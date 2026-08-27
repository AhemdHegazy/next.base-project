/**
 * TanStack Query hooks for the Project module.
 *
 * Mutations invalidate both the list query and the affected detail
 * key so the UI stays in sync after create / update / delete.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  changeProjectStatus,
  createProject,
  deleteProject,
  deleteProjectImage,
  getAllProjectOptions,
  getAllProjects,
  getProject,
  getProjectMembers,
  getProjectMetrics,
  getProjects,
  syncProjectMembers,
  toggleProjectStatus,
  updateProject,
  uploadProjectImage,
} from '@/services/projectsGateway';
import type {
  ProjectCreatePayload,
  ProjectListParams,
  ProjectUpdatePayload,
} from '@/types/project';

const PROJECTS_KEY = ['projects'] as const;
const projectKey = (id: string) => ['projects', id] as const;

/**
 * The list is role-scoped server-side (admins see everything, managers
 * only the projects they lead, engineers only what they're assigned).
 * `refetchOnMount: 'always'` means opening /admin/projects or
 * /manager/projects re-asks the API instead of painting whatever the
 * previous visit — possibly under a different account — left behind.
 * `placeholderData` still keeps the old page visible while the refetch
 * is in flight, so paging doesn't flash.
 */
export function useProjectsList(params: ProjectListParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...PROJECTS_KEY, 'list', params],
    queryFn: () => getProjects(params),
    staleTime: 0,
    refetchOnMount: 'always',
    placeholderData: previous => previous, // smooth pagination
    enabled,
  });
}

/**
 * Full project catalog for filter dropdowns. Pages through `/projects` at
 * the API max so older led projects are not dropped. Still role-scoped
 * server-side (managers only see projects they lead).
 */
export function useAllProjects(params: ProjectListParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...PROJECTS_KEY, 'all', params],
    queryFn: () => getAllProjects(params),
    staleTime: 60 * 1000,
    enabled,
  });
}

/** Unscoped project picker for New/Edit Task, filtered by client. */
export function useProjectOptions(clientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...PROJECTS_KEY, 'options', clientId],
    queryFn: () => getAllProjectOptions({ client_id: clientId }),
    staleTime: 60 * 1000,
    enabled: enabled && !!clientId,
  });
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: id ? projectKey(id) : ['projects', 'undefined'],
    queryFn: () => getProject(id!),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ProjectCreatePayload) => createProject(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ProjectUpdatePayload }) =>
      updateProject(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(variables.id) });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
  });
}

/**
 * Set a project's status to an explicit `project_statuses` row.
 * Invalidates the list + the affected project detail.
 */
export function useChangeProjectStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, projectStatusId }: { id: string; projectStatusId: string }) =>
      changeProjectStatus(id, projectStatusId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(variables.id) });
    },
  });
}

/** @deprecated Use {@link useChangeProjectStatus}. Flips active ↔ archived. */
export function useToggleProjectStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => toggleProjectStatus(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(id) });
    },
  });
}

export function useUploadProjectImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadProjectImage(id, file),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(variables.id) });
    },
  });
}

export function useDeleteProjectImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProjectImage(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(id) });
    },
  });
}

/**
 * Profitability rollup for the given project. Cached separately from
 * `useProject` so approval of a timesheet can invalidate just the
 * metrics without forcing the project detail page to refetch.
 */
export function useProjectMetrics(id: string | undefined) {
  return useQuery({
    queryKey: id ? [...PROJECTS_KEY, id, 'metrics'] : ['projects', 'undefined', 'metrics'],
    queryFn: () => getProjectMetrics(id!),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

/** Engineers assigned to the given project — powers the Team card. */
export function useProjectMembers(
  id: string | undefined,
  params: { page?: number; per_page?: number } = {},
) {
  return useQuery({
    queryKey: id ? [...PROJECTS_KEY, id, 'members', params] : ['projects', 'undefined', 'members'],
    queryFn: () => getProjectMembers(id!, params),
    enabled: !!id,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/**
 * Full-replace sync of a project's engineer roster.
 *
 * Invalidates: the projects list (rosters change row metadata), the
 * affected project's detail, the timesheet `my-projects` query (so
 * affected engineers' grids refresh on next focus), and the affected
 * employees' projects tabs.
 */
export function useSyncProjectMembers() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, employeeIds }: { id: string; employeeIds: string[] }) =>
      syncProjectMembers(id, employeeIds),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      queryClient.invalidateQueries({ queryKey: projectKey(variables.id) });
      queryClient.invalidateQueries({ queryKey: ['my-assigned-projects'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}
